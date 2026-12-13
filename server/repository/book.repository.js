import dbConnection from '../model/dbInstance.js';

const createBookingWithSeatDecrement = async ({ eventId, userId, numTickets }) => {
  const client = await dbConnection.connect();
  try {
    await client.query('BEGIN');

    const eventResult = await client.query(
      `SELECT id::text AS id,
              ticket_price::text AS ticket_price,
              seats_available,
              (starts_at <= CURRENT_TIMESTAMP) AS has_started
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [eventId],
    );

    if (eventResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return { created: false, reason: 'not_found' };
    }

    const event = eventResult.rows[0];

    if (event.has_started) {
      await client.query('ROLLBACK');
      return { created: false, reason: 'event_started' };
    }

    if (event.seats_available === 0) {
      await client.query('ROLLBACK');
      return { created: false, reason: 'sold_out' };
    }

    if (event.seats_available < numTickets) {
      await client.query('ROLLBACK');
      return {
        created: false,
        reason: 'insufficient_seats',
        seatsAvailable: event.seats_available,
      };
    }

    await client.query(
      `UPDATE events
       SET seats_available = seats_available - $1,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $2`,
      [numTickets, eventId],
    );

    const bookingResult = await client.query(
      `INSERT INTO bookings (
         id,
         user_id,
         event_id,
         num_tickets,
         price_per_ticket,
         total_price,
         status
       )
       VALUES (
         (SELECT COALESCE(MAX(id), 0) + 1 FROM bookings),
         $1,
         $2,
         $3::integer,
         $4::numeric(10, 2),
         ($3::integer * $4::numeric(10, 2)),
         'confirmed'
       )
       RETURNING id::text AS id,
                 user_id::text AS user_id,
                 event_id::text AS event_id,
                 num_tickets,
                 price_per_ticket::text AS price_per_ticket,
                 total_price::text AS total_price,
                 status::text AS status,
                 booked_at,
                 cancelled_at`,
      [userId, eventId, numTickets, event.ticket_price],
    );

    await client.query('COMMIT');
    return { created: true, booking: bookingResult.rows[0] };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

const findBookingsByUser = async ({ userId, limit, cursor = null }) => {
  const fetchLimit = limit + 1;

  if (cursor) {
    const result = await dbConnection.query(
      `SELECT bookings.id::text AS id,
              bookings.user_id::text AS user_id,
              bookings.event_id::text AS event_id,
              bookings.num_tickets,
              bookings.price_per_ticket::text AS price_per_ticket,
              bookings.total_price::text AS total_price,
              bookings.status::text AS status,
              bookings.booked_at,
              bookings.booked_at::text AS booked_at_cursor,
              bookings.cancelled_at,
              events.name AS event_name,
              events.starts_at AS starts_at,
              events.venue AS venue
       FROM bookings
       INNER JOIN events ON events.id = bookings.event_id
       WHERE bookings.user_id = $1
         AND (bookings.booked_at, bookings.id) < ($2::timestamp, $3::bigint)
       ORDER BY bookings.booked_at DESC, bookings.id DESC
       LIMIT $4`,
      [userId, cursor.bookedAt, cursor.id, fetchLimit],
    );
    return result.rows;
  }

  const result = await dbConnection.query(
    `SELECT bookings.id::text AS id,
            bookings.user_id::text AS user_id,
            bookings.event_id::text AS event_id,
            bookings.num_tickets,
            bookings.price_per_ticket::text AS price_per_ticket,
            bookings.total_price::text AS total_price,
            bookings.status::text AS status,
            bookings.booked_at,
            bookings.booked_at::text AS booked_at_cursor,
            bookings.cancelled_at,
            events.name AS event_name,
            events.starts_at AS starts_at,
            events.venue AS venue
     FROM bookings
     INNER JOIN events ON events.id = bookings.event_id
     WHERE bookings.user_id = $1
     ORDER BY bookings.booked_at DESC, bookings.id DESC
     LIMIT $2`,
    [userId, fetchLimit],
  );
  return result.rows;
};

const cancelBookingWithSeatIncrement = async ({ bookingId, userId }) => {
  const client = await dbConnection.connect();
  try {
    await client.query('BEGIN');

    const bookingResult = await client.query(
      `SELECT id::text AS id,
              user_id::text AS user_id,
              event_id::text AS event_id,
              num_tickets,
              status::text AS status
       FROM bookings
       WHERE id = $1
       FOR UPDATE`,
      [bookingId],
    );

    if (bookingResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return { cancelled: false, reason: 'not_found' };
    }

    const existingBooking = bookingResult.rows[0];

    if (String(existingBooking.user_id) !== String(userId)) {
      await client.query('ROLLBACK');
      return { cancelled: false, reason: 'forbidden' };
    }

    if (existingBooking.status === 'cancelled') {
      await client.query('ROLLBACK');
      return { cancelled: false, reason: 'already_cancelled' };
    }

    const eventResult = await client.query(
      `SELECT id::text AS id,
              (starts_at <= CURRENT_TIMESTAMP) AS has_started
       FROM events
       WHERE id = $1
       FOR UPDATE`,
      [existingBooking.event_id],
    );

    if (eventResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return { cancelled: false, reason: 'event_not_found' };
    }

    if (eventResult.rows[0].has_started) {
      await client.query('ROLLBACK');
      return { cancelled: false, reason: 'event_started' };
    }

    const updatedBookingResult = await client.query(
      `UPDATE bookings
       SET status = 'cancelled',
           cancelled_at = CURRENT_TIMESTAMP
       WHERE id = $1
       RETURNING id::text AS id,
                 user_id::text AS user_id,
                 event_id::text AS event_id,
                 num_tickets,
                 price_per_ticket::text AS price_per_ticket,
                 total_price::text AS total_price,
                 status::text AS status,
                 booked_at,
                 cancelled_at`,
      [bookingId],
    );

    await client.query(
      `UPDATE events
       SET seats_available = seats_available + $1,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $2`,
      [existingBooking.num_tickets, existingBooking.event_id],
    );

    await client.query('COMMIT');
    return { cancelled: true, booking: updatedBookingResult.rows[0] };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export {
  cancelBookingWithSeatIncrement,
  createBookingWithSeatDecrement,
  findBookingsByUser,
};
