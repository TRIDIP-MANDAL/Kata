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
const cleanupTriggers = [];

function createUser(overrides = {}) {
  const suffix = randomUUID().slice(0, 8);
  const user = {
    name: `CreateBooking Test ${suffix}`,
    email: `create-booking-${suffix}@example.test`,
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
    event_code: `BKG-${suffix}`,
    name: `Bookable Event ${suffix}`,
    description: "An integration test event for booking",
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

async function bookEvent(eventId, payload, cookie = null, { rawBody = undefined } = {}) {
  const headers = {};
  if (cookie) {
    headers.Cookie = cookie;
  }

  let body;
  if (rawBody !== undefined) {
    headers["Content-Type"] = "application/json";
    body = rawBody;
  } else if (payload !== undefined) {
    headers["Content-Type"] = "application/json";
    body = JSON.stringify(payload);
  }

  const url = new URL(`/api/events/${eventId}/book`, apiBaseUrl);
  const response = await fetch(url, {
    method: "POST",
    headers,
    body,
  });

  return { response, body: await parseJsonSafe(response) };
}

async function fetchEventRow(id) {
  const result = await pool.query(
    `SELECT id::text AS id, event_code, name, description, category::text AS category,
            venue, starts_at, ends_at, ticket_price::text AS ticket_price,
            total_seats, seats_available, created_by::text AS created_by,
            created_at, updated_at
     FROM events
     WHERE id = $1`,
    [id],
  );
  return result.rows;
}

async function fetchBookingsForEvent(eventId) {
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
     WHERE event_id = $1
     ORDER BY booked_at ASC`,
    [eventId],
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

describe("POST /api/events/:id/book", function () {
  this.timeout(10000);

  afterEach(async function () {
    while (cleanupTriggers.length > 0) {
      const { triggerName, fnName } = cleanupTriggers.pop();
      await pool.query(`DROP TRIGGER IF EXISTS ${triggerName} ON bookings`);
      await pool.query(`DROP FUNCTION IF EXISTS ${fnName}()`);
    }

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

  it("Case 1: returns 401 when no token, an expired token, or a wrong-secret token is provided and leaves seats unchanged", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { userId } = await registerAndLoginUser({ asAdmin: false });
    const event = await createEvent(createEventPayload({ seats_available: 10 }), adminCookie);

    const noTokenRes = await bookEvent(event.id, { tickets: 2 });
    expect(noTokenRes.response.status).to.equal(401);
    expectResponseShape(noTokenRes.body, false);

    const expiredToken = jwt.sign({ id: userId, role: "user" }, jwtSecret, {
      expiresIn: "-10s",
    });
    const expiredRes = await bookEvent(event.id, { tickets: 2 }, `${cookieKey}=${expiredToken}`);
    expect(expiredRes.response.status).to.equal(401);
    expectResponseShape(expiredRes.body, false);

    const wrongSecretToken = jwt.sign(
      { id: userId, role: "user" },
      "wrong-secret-key",
      { expiresIn: "1h" },
    );
    const wrongSecretRes = await bookEvent(
      event.id,
      { tickets: 2 },
      `${cookieKey}=${wrongSecretToken}`,
    );
    expect(wrongSecretRes.response.status).to.equal(401);
    expectResponseShape(wrongSecretRes.body, false);

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.seats_available).to.equal(10);
    expect(await fetchBookingsForEvent(event.id)).to.have.lengthOf(0);
  });

  it("Case 2: allows a logged-in user to book 2 tickets, drops seats_available by 2, and persists the booking record", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { userId, cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });
    const event = await createEvent(
      createEventPayload({ ticket_price: 75.5, total_seats: 10, seats_available: 10 }),
      adminCookie,
    );

    const { response, body } = await bookEvent(event.id, { tickets: 2 }, userCookie);
    expect(response.status).to.equal(201);
    expectResponseShape(body, true);

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.seats_available).to.equal(8);

    const bookings = await fetchBookingsForEvent(event.id);
    expect(bookings).to.have.lengthOf(1);
    const booking = bookings[0];
    expect(booking.user_id).to.equal(String(userId));
    expect(booking.event_id).to.equal(String(event.id));
    expect(booking.num_tickets).to.equal(2);
    expect(Number(booking.price_per_ticket)).to.equal(75.5);
    expect(Number(booking.total_price)).to.equal(151);
    expect(booking.status).to.equal("confirmed");
    expect(booking.booked_at).to.be.an.instanceOf(Date);
    expect(booking.cancelled_at).to.be.null;
  });

  it("Case 3: allows an admin to book tickets with the same behavior as a normal user", async function () {
    const { userId: adminId, cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const event = await createEvent(
      createEventPayload({ ticket_price: 40, total_seats: 6, seats_available: 6 }),
      adminCookie,
    );

    const { response, body } = await bookEvent(event.id, { tickets: 2 }, adminCookie);
    expect(response.status).to.equal(201);
    expectResponseShape(body, true);

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.seats_available).to.equal(4);

    const bookings = await fetchBookingsForEvent(event.id);
    expect(bookings).to.have.lengthOf(1);
    expect(bookings[0].user_id).to.equal(String(adminId));
    expect(bookings[0].num_tickets).to.equal(2);
    expect(Number(bookings[0].price_per_ticket)).to.equal(40);
    expect(Number(bookings[0].total_price)).to.equal(80);
    expect(bookings[0].status).to.equal("confirmed");
  });

  it("Case 4: returns 400 when ticket count is 0, negative, or not a whole number and leaves seats unchanged", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });
    const event = await createEvent(createEventPayload({ seats_available: 10 }), adminCookie);

    for (const invalidTickets of [0, -1, 1.5]) {
      const { response, body } = await bookEvent(
        event.id,
        { tickets: invalidTickets },
        userCookie,
      );
      expect(response.status).to.equal(400);
      expectResponseShape(body, false);
    }

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.seats_available).to.equal(10);
    expect(await fetchBookingsForEvent(event.id)).to.have.lengthOf(0);
  });

  it("Case 5: returns 400 when ticket count is a string, null, array, missing, or body is empty", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });
    const event = await createEvent(createEventPayload({ seats_available: 10 }), adminCookie);

    const invalidPayloads = [
      { tickets: "2" },
      { tickets: null },
      { tickets: [2] },
      {},
    ];

    for (const payload of invalidPayloads) {
      const { response, body } = await bookEvent(event.id, payload, userCookie);
      expect(response.status).to.equal(400);
      expectResponseShape(body, false);
    }

    const emptyBodyRes = await bookEvent(event.id, undefined, userCookie, { rawBody: "" });
    expect(emptyBodyRes.response.status).to.equal(400);
    expectResponseShape(emptyBodyRes.body, false);

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.seats_available).to.equal(10);
    expect(await fetchBookingsForEvent(event.id)).to.have.lengthOf(0);
  });

  it("Case 6: returns 400 or 409 when requested tickets exceed seats available and leaves seats unchanged", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });
    const event = await createEvent(
      createEventPayload({ total_seats: 10, seats_available: 3 }),
      adminCookie,
    );

    const { response, body } = await bookEvent(event.id, { tickets: 5 }, userCookie);
    expect([400, 409]).to.include(response.status);
    expectResponseShape(body, false);

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.seats_available).to.equal(3);
    expect(await fetchBookingsForEvent(event.id)).to.have.lengthOf(0);
  });

  it("Case 7: returns 201 when requested tickets exactly equal seats available and sets seats_available to 0", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });
    const event = await createEvent(
      createEventPayload({ total_seats: 5, seats_available: 3 }),
      adminCookie,
    );

    const { response, body } = await bookEvent(event.id, { tickets: 3 }, userCookie);
    expect(response.status).to.equal(201);
    expectResponseShape(body, true);

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.seats_available).to.equal(0);

    const bookings = await fetchBookingsForEvent(event.id);
    expect(bookings).to.have.lengthOf(1);
    expect(bookings[0].num_tickets).to.equal(3);
  });

  it("Case 8: returns 400 or 409 when booking a sold-out event and keeps seats_available at 0", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });
    const event = await createEvent(
      createEventPayload({ total_seats: 5, seats_available: 0 }),
      adminCookie,
    );

    const { response, body } = await bookEvent(event.id, { tickets: 1 }, userCookie);
    expect([400, 409]).to.include(response.status);
    expectResponseShape(body, false);

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.seats_available).to.equal(0);
    expect(await fetchBookingsForEvent(event.id)).to.have.lengthOf(0);
  });

  it("Case 9: returns 400 or 409 when booking an event that has already started or ended", async function () {
    const { userId: adminId } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const startedOneSecAgo = await insertEventDirectly(adminId, {
      starts_at: new Date(Date.now() - 1000).toISOString(),
      ends_at: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      total_seats: 10,
      seats_available: 10,
    });

    const alreadyEnded = await insertEventDirectly(adminId, {
      starts_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
      ends_at: new Date(Date.now() - 60 * 60 * 1000).toISOString(),
      total_seats: 10,
      seats_available: 10,
    });

    for (const pastEvent of [startedOneSecAgo, alreadyEnded]) {
      const { response, body } = await bookEvent(pastEvent.id, { tickets: 1 }, userCookie);
      expect([400, 409]).to.include(response.status);
      expectResponseShape(body, false);

      const [afterEvent] = await fetchEventRow(pastEvent.id);
      expect(afterEvent.seats_available).to.equal(10);
      expect(await fetchBookingsForEvent(pastEvent.id)).to.have.lengthOf(0);
    }
  });

  it("Case 10: returns 404 for a non-existent event ID and 400 for invalid IDs (abc, -1)", async function () {
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const missingRes = await bookEvent("999999999999999", { tickets: 1 }, userCookie);
    expect(missingRes.response.status).to.equal(404);
    expectResponseShape(missingRes.body, false);

    for (const badId of ["abc", "-1"]) {
      const badRes = await bookEvent(badId, { tickets: 1 }, userCookie);
      expect(badRes.response.status).to.equal(400);
      expectResponseShape(badRes.body, false);
    }
  });

  it("Case 11: preserves original price on existing bookings when event price changes and rolls back seat decrement if booking insert fails", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });
    const event = await createEvent(
      createEventPayload({ ticket_price: 50, total_seats: 10, seats_available: 10 }),
      adminCookie,
    );

    const firstBooking = await bookEvent(event.id, { tickets: 2 }, userCookie);
    expect(firstBooking.response.status).to.equal(201);

    await pool.query("UPDATE events SET ticket_price = 120 WHERE id = $1", [event.id]);

    const bookingsAfterPriceChange = await fetchBookingsForEvent(event.id);
    expect(bookingsAfterPriceChange).to.have.lengthOf(1);
    expect(Number(bookingsAfterPriceChange[0].price_per_ticket)).to.equal(50);
    expect(Number(bookingsAfterPriceChange[0].total_price)).to.equal(100);

    const [beforeFailEvent] = await fetchEventRow(event.id);
    expect(beforeFailEvent.seats_available).to.equal(8);

    const suffix = randomUUID().slice(0, 8).replaceAll("-", "");
    const fnName = `fail_booking_insert_${suffix}`;
    const triggerName = `trg_fail_booking_insert_${suffix}`;
    await pool.query(`
      CREATE FUNCTION ${fnName}() RETURNS trigger AS $$
      BEGIN
        IF NEW.event_id = ${event.id} THEN
          RAISE EXCEPTION 'Simulated booking insert failure';
        END IF;
        RETURN NEW;
      END;
      $$ LANGUAGE plpgsql;
    `);
    await pool.query(`
      CREATE TRIGGER ${triggerName}
      BEFORE INSERT ON bookings
      FOR EACH ROW EXECUTE FUNCTION ${fnName}();
    `);
    cleanupTriggers.push({ triggerName, fnName });

    const failedBooking = await bookEvent(event.id, { tickets: 3 }, userCookie);
    expect(failedBooking.response.status).to.be.at.least(500);

    const [afterFailEvent] = await fetchEventRow(event.id);
    expect(afterFailEvent.seats_available).to.equal(8);

    const bookingsAfterFail = await fetchBookingsForEvent(event.id);
    expect(bookingsAfterFail).to.have.lengthOf(1);
  });

  it("Case 12: ignores extra fields in the body (userId, totalPrice, status, seats_available)", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { userId, cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });
    const { userId: otherUserId } = await registerAndLoginUser({ asAdmin: false });
    const event = await createEvent(
      createEventPayload({ ticket_price: 60, total_seats: 10, seats_available: 10 }),
      adminCookie,
    );

    const { response, body } = await bookEvent(
      event.id,
      {
        tickets: 2,
        userId: otherUserId,
        totalPrice: 0,
        status: "cancelled",
        seats_available: 999,
      },
      userCookie,
    );
    expect(response.status).to.equal(201);
    expectResponseShape(body, true);

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.seats_available).to.equal(8);

    const bookings = await fetchBookingsForEvent(event.id);
    expect(bookings).to.have.lengthOf(1);
    expect(bookings[0].user_id).to.equal(String(userId));
    expect(bookings[0].user_id).to.not.equal(String(otherUserId));
    expect(Number(bookings[0].price_per_ticket)).to.equal(60);
    expect(Number(bookings[0].total_price)).to.equal(120);
    expect(bookings[0].status).to.equal("confirmed");
    expect(bookings[0].cancelled_at).to.be.null;
  });
});
