import "dotenv/config";
import { randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import { after, afterEach, describe, it } from "mocha";
import { expect } from "chai";
import pool from "../../../model/dbInstance.js";

const apiBaseUrl = process.env.API_BASE_URL || "http://localhost:5000";
const registerUrl = new URL("/api/auth/register", apiBaseUrl);
const loginUrl = new URL("/api/auth/login", apiBaseUrl);
const eventsUrl = new URL("/api/events", apiBaseUrl);

const cookieKey = process.env.COOKIE_KEY || "cookie_data";
const jwtSecret = process.env.JWT_SECRET || "any_harcoded_secretkey";

const cleanupEmails = new Set();
const cleanupNames = new Set();
const cleanupEventCodes = new Set();
const cleanupEventIds = new Set();

function createUser(overrides = {}) {
  const suffix = randomUUID().slice(0, 8);
  const user = {
    name: `CancelBooking Test ${suffix}`,
    email: `cancel-booking-${suffix}@example.test`,
    password: `Test-${suffix}`,
    role: "user",
    ...overrides,
  };

  cleanupEmails.add(user.email);
  cleanupNames.add(user.name);
  return user;
}

function createEventPayload(overrides = {}) {
  const suffix = randomUUID().slice(0, 8).toUpperCase();
  const startsAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
  const endsAt = new Date(startsAt.getTime() + 3 * 60 * 60 * 1000);

  const payload = {
    event_code: `CNL-${suffix}`,
    name: `Cancellable Event ${suffix}`,
    description: "An integration test event for booking cancellation",
    category: "concert",
    venue: "Main Auditorium",
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    ticket_price: 50,
    total_seats: 10,
    seats_available: 10,
    ...overrides,
  };

  if (typeof payload.event_code === "string" && payload.event_code.length > 0) {
    cleanupEventCodes.add(payload.event_code);
  }
  return payload;
}

async function parseJsonSafe(response) {
  const text = await response.text();
  if (!text) {
    return null;
  }
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

async function registerAndLoginUser({ asAdmin = false } = {}) {
  const user = createUser();
  const registerRes = await fetch(registerUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(user),
  });
  expect(registerRes.status).to.equal(201);

  if (asAdmin) {
    await pool.query("UPDATE users SET role = 'admin' WHERE email = $1", [user.email]);
  }

  const userRow = await pool.query("SELECT id::text AS id FROM users WHERE email = $1", [
    user.email,
  ]);
  expect(userRow.rows).to.have.lengthOf(1);

  const loginRes = await fetch(loginUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: user.email, password: user.password }),
  });
  expect(loginRes.status).to.equal(200);

  const setCookie = loginRes.headers.get("set-cookie");
  expect(setCookie).to.be.a("string").and.not.be.empty;

  return {
    userId: userRow.rows[0].id,
    cookie: setCookie.split(";")[0],
  };
}

async function createEvent(payload, cookie) {
  const response = await fetch(eventsUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
    },
    body: JSON.stringify(payload),
  });

  const body = await response.json();
  expect(response.status).to.equal(201);
  if (body?.data?.id) {
    cleanupEventIds.add(String(body.data.id));
  }
  return body.data;
}

async function insertEventDirectly(createdBy, overrides = {}) {
  const payload = createEventPayload(overrides);
  const id = String(BigInt(Date.now()) * 1000n + BigInt(Math.floor(Math.random() * 1000)));
  const result = await pool.query(
    `INSERT INTO events (
      id, event_code, name, description, category, venue,
      starts_at, ends_at, ticket_price, total_seats, seats_available, created_by
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12)
    RETURNING id::text AS id, event_code, name, description, category::text AS category,
              venue, starts_at, ends_at, ticket_price::text AS ticket_price,
              total_seats, seats_available, created_by::text AS created_by`,
    [
      id,
      payload.event_code,
      payload.name,
      payload.description,
      payload.category,
      payload.venue,
      payload.starts_at,
      payload.ends_at,
      payload.ticket_price,
      payload.total_seats,
      payload.seats_available,
      createdBy,
    ],
  );
  const row = result.rows[0];
  cleanupEventIds.add(String(row.id));
  return row;
}

async function bookEvent(eventId, payload, cookie) {
  const url = new URL(`/api/events/${eventId}/book`, apiBaseUrl);
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
    },
    body: JSON.stringify(payload),
  });

  const body = await parseJsonSafe(response);
  expect(response.status).to.equal(201);
  return body.data;
}

async function insertBookingDirectly({
  userId,
  eventId,
  numTickets = 2,
  pricePerTicket = 50,
  status = "confirmed",
  cancelledAt = null,
}) {
  const result = await pool.query(
    `INSERT INTO bookings (
       id, user_id, event_id, num_tickets, price_per_ticket, total_price, status, cancelled_at
     )
     VALUES (
       (SELECT COALESCE(MAX(id), 0) + 1 FROM bookings),
       $1, $2, $3::integer, $4::numeric(10, 2), ($3::integer * $4::numeric(10, 2)), $5, $6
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
    [userId, eventId, numTickets, pricePerTicket, status, cancelledAt],
  );
  return result.rows[0];
}

async function cancelBooking(bookingId, cookie = null) {
  const headers = {};
  if (cookie) {
    headers.Cookie = cookie;
  }

  const url = new URL(`/api/bookings/${bookingId}/cancel`, apiBaseUrl);
  const response = await fetch(url, {
    method: "POST",
    headers,
  });

  return { response, body: await parseJsonSafe(response) };
}

async function fetchEventRow(id) {
  const result = await pool.query(
    `SELECT id::text AS id, event_code, total_seats, seats_available,
            starts_at, ends_at, created_at, updated_at
     FROM events
     WHERE id = $1`,
    [id],
  );
  return result.rows;
}

async function fetchBookingRow(id) {
  const result = await pool.query(
    `SELECT id::text AS id,
            user_id::text AS user_id,
            event_id::text AS event_id,
            num_tickets,
            price_per_ticket::text AS price_per_ticket,
            total_price::text AS total_price,
            status::text AS status,
            booked_at,
            cancelled_at
     FROM bookings
     WHERE id = $1`,
    [id],
  );
  return result.rows;
}

function expectResponseShape(body, success) {
  expect(body).to.be.an("object").and.not.be.null;
  expect(body).to.include.keys("success", "message");
  expect(body.success).to.equal(success);
  expect(body.message).to.be.a("string");
  if (!success) {
    expect(body.message).not.to.be.empty;
  }
}

describe("POST /api/bookings/:id/cancel", function () {
  this.timeout(10000);

  afterEach(async function () {
    const eventIds = [...cleanupEventIds];
    const eventCodes = [...cleanupEventCodes];
    const emails = [...cleanupEmails];
    const names = [...cleanupNames];
    cleanupEventIds.clear();
    cleanupEventCodes.clear();
    cleanupEmails.clear();
    cleanupNames.clear();

    const bookingsTableCheck = await pool.query(
      "SELECT to_regclass('public.bookings') AS table_name",
    );
    if (bookingsTableCheck.rows[0]?.table_name && (eventIds.length > 0 || emails.length > 0)) {
      await pool.query(
        `DELETE FROM bookings
         WHERE event_id = ANY($1::bigint[])
            OR user_id IN (SELECT id FROM users WHERE email = ANY($2::varchar[]))`,
        [eventIds, emails],
      );
    }

    if (eventIds.length > 0 || eventCodes.length > 0 || emails.length > 0) {
      await pool.query(
        `DELETE FROM events
         WHERE id = ANY($1::bigint[])
            OR event_code = ANY($2::varchar[])
            OR created_by IN (SELECT id FROM users WHERE email = ANY($3::varchar[]))`,
        [eventIds, eventCodes, emails],
      );
    }

    if (emails.length > 0 || names.length > 0) {
      await pool.query(
        "DELETE FROM users WHERE email = ANY($1::varchar[]) OR name = ANY($2::varchar[])",
        [emails, names],
      );
    }
  });

  after(async function () {
    await pool.end();
  });

  it("Case 1: returns 401 when no token, an expired token, or a wrong-secret token is provided and leaves booking and seats unchanged", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { userId, cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });
    const event = await createEvent(
      createEventPayload({ total_seats: 10, seats_available: 10 }),
      adminCookie,
    );
    const booking = await bookEvent(event.id, { tickets: 3 }, userCookie);

    const noTokenRes = await cancelBooking(booking.id);
    expect(noTokenRes.response.status).to.equal(401);
    expectResponseShape(noTokenRes.body, false);

    const expiredToken = jwt.sign({ id: userId, role: "user" }, jwtSecret, {
      expiresIn: "-10s",
    });
    const expiredRes = await cancelBooking(booking.id, `${cookieKey}=${expiredToken}`);
    expect(expiredRes.response.status).to.equal(401);
    expectResponseShape(expiredRes.body, false);

    const wrongSecretToken = jwt.sign(
      { id: userId, role: "user" },
      "wrong-secret-key",
      { expiresIn: "1h" },
    );
    const wrongSecretRes = await cancelBooking(booking.id, `${cookieKey}=${wrongSecretToken}`);
    expect(wrongSecretRes.response.status).to.equal(401);
    expectResponseShape(wrongSecretRes.body, false);

    const [afterBooking] = await fetchBookingRow(booking.id);
    expect(afterBooking.status).to.equal("confirmed");
    expect(afterBooking.cancelled_at).to.be.null;

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.seats_available).to.equal(7);
  });

  it("Case 2: rejects a different user (including an admin) trying to cancel someone else's booking and leaves booking and seats unchanged", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: ownerCookie } = await registerAndLoginUser({ asAdmin: false });
    const { cookie: otherUserCookie } = await registerAndLoginUser({ asAdmin: false });
    const event = await createEvent(
      createEventPayload({ total_seats: 10, seats_available: 10 }),
      adminCookie,
    );
    const booking = await bookEvent(event.id, { tickets: 2 }, ownerCookie);

    const otherUserRes = await cancelBooking(booking.id, otherUserCookie);
    expect([403, 404]).to.include(otherUserRes.response.status);
    expectResponseShape(otherUserRes.body, false);

    const adminRes = await cancelBooking(booking.id, adminCookie);
    expect([403, 404]).to.include(adminRes.response.status);
    expectResponseShape(adminRes.body, false);

    const [afterBooking] = await fetchBookingRow(booking.id);
    expect(afterBooking.status).to.equal("confirmed");
    expect(afterBooking.cancelled_at).to.be.null;

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.seats_available).to.equal(8);
  });

  it("Case 3: allows the owner to cancel a confirmed booking for a future event, sets cancelled_at, and restores seats_available", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { userId, cookie: ownerCookie } = await registerAndLoginUser({ asAdmin: false });
    const event = await createEvent(
      createEventPayload({ total_seats: 10, seats_available: 10 }),
      adminCookie,
    );
    const booking = await bookEvent(event.id, { tickets: 3 }, ownerCookie);

    const [beforeEvent] = await fetchEventRow(event.id);
    expect(beforeEvent.seats_available).to.equal(7);

    const { response, body } = await cancelBooking(booking.id, ownerCookie);
    expect(response.status).to.equal(200);
    expectResponseShape(body, true);

    const [afterBooking] = await fetchBookingRow(booking.id);
    expect(afterBooking.user_id).to.equal(String(userId));
    expect(afterBooking.status).to.equal("cancelled");
    expect(afterBooking.cancelled_at).to.be.an.instanceOf(Date);

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.seats_available).to.equal(10);

    if (body.data) {
      expect(body.data.status).to.equal("cancelled");
      expect(body.data.cancelled_at).to.not.be.null;
    }
  });

  it("Case 4: allows an admin to cancel their own booking and restores seats_available", async function () {
    const { userId: adminId, cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const event = await createEvent(
      createEventPayload({ total_seats: 8, seats_available: 8 }),
      adminCookie,
    );
    const booking = await bookEvent(event.id, { tickets: 2 }, adminCookie);

    const { response, body } = await cancelBooking(booking.id, adminCookie);
    expect(response.status).to.equal(200);
    expectResponseShape(body, true);

    const [afterBooking] = await fetchBookingRow(booking.id);
    expect(afterBooking.user_id).to.equal(String(adminId));
    expect(afterBooking.status).to.equal("cancelled");
    expect(afterBooking.cancelled_at).to.be.an.instanceOf(Date);

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.seats_available).to.equal(8);
  });

  it("Case 5: rejects cancelling an already cancelled booking with 400 or 409 and never returns seats twice", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: ownerCookie } = await registerAndLoginUser({ asAdmin: false });
    const event = await createEvent(
      createEventPayload({ total_seats: 10, seats_available: 10 }),
      adminCookie,
    );
    const booking = await bookEvent(event.id, { tickets: 4 }, ownerCookie);

    const firstCancel = await cancelBooking(booking.id, ownerCookie);
    expect(firstCancel.response.status).to.equal(200);
    expectResponseShape(firstCancel.body, true);

    const [afterFirstCancel] = await fetchBookingRow(booking.id);
    const firstCancelledAt = afterFirstCancel.cancelled_at;
    expect(afterFirstCancel.status).to.equal("cancelled");
    expect(firstCancelledAt).to.be.an.instanceOf(Date);

    const secondCancel = await cancelBooking(booking.id, ownerCookie);
    expect([400, 409]).to.include(secondCancel.response.status);
    expectResponseShape(secondCancel.body, false);

    const [afterSecondCancel] = await fetchBookingRow(booking.id);
    expect(afterSecondCancel.status).to.equal("cancelled");
    expect(afterSecondCancel.cancelled_at.getTime()).to.equal(firstCancelledAt.getTime());

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.seats_available).to.equal(10);
  });

  it("Case 6: rejects cancelling a booking for an event that has already started or ended with 400 or 409", async function () {
    const { userId: adminId } = await registerAndLoginUser({ asAdmin: true });
    const { userId: ownerId, cookie: ownerCookie } = await registerAndLoginUser({ asAdmin: false });

    const startedEvent = await insertEventDirectly(adminId, {
      starts_at: new Date(Date.now() - 60 * 1000).toISOString(),
      ends_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      total_seats: 10,
      seats_available: 7,
    });
    const startedBooking = await insertBookingDirectly({
      userId: ownerId,
      eventId: startedEvent.id,
      numTickets: 3,
    });

    const endedEvent = await insertEventDirectly(adminId, {
      starts_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
      ends_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
      total_seats: 10,
      seats_available: 8,
    });
    const endedBooking = await insertBookingDirectly({
      userId: ownerId,
      eventId: endedEvent.id,
      numTickets: 2,
    });

    for (const { booking, event, expectedSeats } of [
      { booking: startedBooking, event: startedEvent, expectedSeats: 7 },
      { booking: endedBooking, event: endedEvent, expectedSeats: 8 },
    ]) {
      const { response, body } = await cancelBooking(booking.id, ownerCookie);
      expect([400, 409]).to.include(response.status);
      expectResponseShape(body, false);

      const [afterBooking] = await fetchBookingRow(booking.id);
      expect(afterBooking.status).to.equal("confirmed");
      expect(afterBooking.cancelled_at).to.be.null;

      const [afterEvent] = await fetchEventRow(event.id);
      expect(afterEvent.seats_available).to.equal(expectedSeats);
    }
  });

  it("Case 7: returns 404 for a non-existent booking ID and 400 for invalid booking IDs (abc, -1)", async function () {
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const missingRes = await cancelBooking("999999999999999", userCookie);
    expect(missingRes.response.status).to.equal(404);
    expectResponseShape(missingRes.body, false);

    for (const badId of ["abc", "-1"]) {
      const badRes = await cancelBooking(badId, userCookie);
      expect(badRes.response.status).to.equal(400);
      expectResponseShape(badRes.body, false);
    }
  });

  it("Case 8: allows exactly one success when two simultaneous cancel requests target the same booking and restores seats only once", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: ownerCookie } = await registerAndLoginUser({ asAdmin: false });
    const event = await createEvent(
      createEventPayload({ total_seats: 10, seats_available: 10 }),
      adminCookie,
    );
    const booking = await bookEvent(event.id, { tickets: 3 }, ownerCookie);

    const [resA, resB] = await Promise.all([
      cancelBooking(booking.id, ownerCookie),
      cancelBooking(booking.id, ownerCookie),
    ]);

    const statuses = [resA.response.status, resB.response.status];
    const successes = statuses.filter((status) => status === 200);
    const failures = statuses.filter((status) => status === 400 || status === 409);

    expect(successes).to.have.lengthOf(1);
    expect(failures).to.have.lengthOf(1);

    expectResponseShape(resA.body, resA.response.status === 200);
    expectResponseShape(resB.body, resB.response.status === 200);

    const [afterBooking] = await fetchBookingRow(booking.id);
    expect(afterBooking.status).to.equal("cancelled");
    expect(afterBooking.cancelled_at).to.be.an.instanceOf(Date);

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.seats_available).to.equal(10);
  });
});
