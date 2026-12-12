import dbConnection from '../model/dbInstance.js';

const findEventByCode = async (eventCode) => {
  return dbConnection.query(
    'SELECT id, event_code FROM events WHERE event_code = $1',
    [eventCode],
  );
};

const findEventByCodeInsensitive = async (eventCode, excludeId = null) => {
  return dbConnection.query(
    `SELECT id::text AS id, event_code
     FROM events
     WHERE LOWER(event_code) = LOWER($1)
       AND ($2::bigint IS NULL OR id <> $2::bigint)`,
    [eventCode, excludeId],
  );
};

const findEventById = async (id) => {
  return dbConnection.query(
    `SELECT id::text AS id, event_code, name, description, category::text AS category,
            venue, starts_at, ends_at, ticket_price::text AS ticket_price,
            total_seats, seats_available, created_by::text AS created_by,
            created_at, updated_at
     FROM events
     WHERE id = $1`,
    [id],
  );
};

const updateEventById = async (id, fields) => {
  const entries = Object.entries(fields);
  const setClauses = entries.map(([column], index) => `${column} = $${index + 1}`);
  setClauses.push('updated_at = CURRENT_TIMESTAMP');

  const values = entries.map(([, value]) => value);
  values.push(id);

  return dbConnection.query(
    `UPDATE events
     SET ${setClauses.join(', ')}
     WHERE id = $${values.length}
     RETURNING id::text AS id, event_code, name, description, category::text AS category,
               venue, starts_at, ends_at, ticket_price::text AS ticket_price,
               total_seats, seats_available, created_by::text AS created_by,
               created_at, updated_at`,
    values,
  );
};

const createEvent = async (data) => {
  const {
    event_code,
    name,
    description,
    category,
    venue,
    starts_at,
    ends_at,
    ticket_price,
    total_seats,
    seats_available,
    created_by,
  } = data;

  return dbConnection.query(
    `INSERT INTO events (
      id,
      event_code,
      name,
      description,
      category,
      venue,
      starts_at,
      ends_at,
      ticket_price,
      total_seats,
      seats_available,
      created_by
    )
    VALUES (
      (SELECT COALESCE(MAX(id), 0) + 1 FROM events),
      $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11
    )
    RETURNING id::text AS id, event_code, name, description, category::text AS category,
              venue, starts_at, ends_at, ticket_price::text AS ticket_price,
              total_seats, seats_available, created_by::text AS created_by,
              created_at, updated_at`,
    [
      event_code,
      name,
      description,
      category,
      venue,
      starts_at,
      ends_at,
      ticket_price,
      total_seats,
      seats_available,
      created_by,
    ],
  );
};

const escapeLikePattern = (value) => value.replace(/[\\%_]/g, '\\$&');

const EVENT_PUBLIC_COLUMNS = `
  id::text AS id,
  event_code AS "eventCode",
  name,
  venue,
  category::text AS category,
  starts_at AS "startsAt",
  ticket_price::float8 AS "ticketPrice",
  seats_available AS "seatsAvailable"
`;

const findUpcomingEvents = async ({ limit, offset }) => {
  return dbConnection.query(
    `SELECT ${EVENT_PUBLIC_COLUMNS}
     FROM events
     WHERE starts_at > CURRENT_TIMESTAMP
     ORDER BY starts_at ASC, id ASC
     LIMIT $1 OFFSET $2`,
    [limit, offset],
  );
};

const searchUpcomingEvents = async ({
  name,
  venue,
  category,
  minPrice,
  maxPrice,
  startDate,
  endDate,
  limit,
  offset,
}) => {
  const conditions = ['starts_at > CURRENT_TIMESTAMP'];
  const values = [];

  const addCondition = (clauseBuilder, value) => {
    values.push(value);
    conditions.push(clauseBuilder(values.length));
  };

  if (name !== undefined) {
    addCondition((idx) => `name ILIKE $${idx} ESCAPE '\\'`, `%${escapeLikePattern(name)}%`);
  }
  if (venue !== undefined) {
    addCondition((idx) => `venue ILIKE $${idx} ESCAPE '\\'`, `%${escapeLikePattern(venue)}%`);
  }
  if (category !== undefined) {
    addCondition((idx) => `category::text = $${idx}`, category);
  }
  if (minPrice !== undefined) {
    addCondition((idx) => `ticket_price >= $${idx}`, minPrice);
  }
  if (maxPrice !== undefined) {
    addCondition((idx) => `ticket_price <= $${idx}`, maxPrice);
  }
  if (startDate !== undefined) {
    addCondition((idx) => `starts_at >= $${idx}`, startDate);
  }
  if (endDate !== undefined) {
    addCondition((idx) => `starts_at <= $${idx}`, endDate);
  }

  values.push(limit);
  const limitIdx = values.length;
  values.push(offset);
  const offsetIdx = values.length;

  return dbConnection.query(
    `SELECT ${EVENT_PUBLIC_COLUMNS}
     FROM events
     WHERE ${conditions.join(' AND ')}
     ORDER BY starts_at ASC, id ASC
     LIMIT $${limitIdx} OFFSET $${offsetIdx}`,
    values,
  );
};

const deleteEventById = async (id) => {
  const client = await dbConnection.connect();
  try {
    await client.query('BEGIN');

    const existing = await client.query(
      'SELECT id::text AS id FROM events WHERE id = $1 FOR UPDATE',
      [id],
    );
    if (existing.rows.length === 0) {
      await client.query('ROLLBACK');
      return { deleted: false, reason: 'not_found' };
    }

    const bookingsTableCheck = await client.query(
      "SELECT to_regclass('public.bookings') AS table_name",
    );
    if (bookingsTableCheck.rows[0]?.table_name) {
      const confirmedBookings = await client.query(
        "SELECT 1 FROM bookings WHERE event_id = $1 AND status = 'confirmed' LIMIT 1",
        [id],
      );
      if (confirmedBookings.rows.length > 0) {
        await client.query('ROLLBACK');
        return { deleted: false, reason: 'has_bookings' };
      }
    }

    const deleted = await client.query(
      'DELETE FROM events WHERE id = $1 RETURNING id::text AS id',
      [id],
    );
    await client.query('COMMIT');
    return { deleted: true, event: deleted.rows[0] };
  } catch (error) {
    await client.query('ROLLBACK');
    if (error.code === '23503') {
      return { deleted: false, reason: 'has_bookings' };
    }
    throw error;
  } finally {
    client.release();
  }
};

const addSeatsToEvent = async (id, seats) => {
  return dbConnection.query(
    `UPDATE events
     SET total_seats = total_seats + $1::integer,
         seats_available = seats_available + $1::integer,
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $2
     RETURNING id::text AS id, event_code, name, description, category::text AS category,
               venue, starts_at, ends_at, ticket_price::text AS ticket_price,
               total_seats, seats_available, created_by::text AS created_by,
               created_at, updated_at`,
    [seats, id],
  );
};

export {
  addSeatsToEvent,
  createEvent,
  deleteEventById,
  findEventByCode,
  findEventByCodeInsensitive,
  findEventById,
  findUpcomingEvents,
  searchUpcomingEvents,
  updateEventById,
};
