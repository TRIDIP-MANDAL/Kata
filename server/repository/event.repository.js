import dbConnection from '../model/dbInstance.js';

const findEventByCode = async (eventCode) => {
  return dbConnection.query(
    'SELECT id, event_code FROM events WHERE event_code = $1',
    [eventCode],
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

const findUpcomingEvents = async ({ limit, offset }) => {
  return dbConnection.query(
    `SELECT id::text AS id,
            event_code AS "eventCode",
            name,
            venue,
            category::text AS category,
            starts_at AS "startsAt",
            ticket_price::float8 AS "ticketPrice",
            seats_available AS "seatsAvailable"
     FROM events
     WHERE starts_at > CURRENT_TIMESTAMP
     ORDER BY starts_at ASC, id ASC
     LIMIT $1 OFFSET $2`,
    [limit, offset],
  );
};

export { createEvent, findEventByCode, findUpcomingEvents };
