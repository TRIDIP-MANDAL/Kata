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
const myBookingsPath = "/api/bookings/me";

const cookieKey = process.env.COOKIE_KEY || "cookie_data";
const jwtSecret = process.env.JWT_SECRET || "any_harcoded_secretkey";

const cleanupEmails = new Set();
const cleanupNames = new Set();
const cleanupEventCodes = new Set();
const cleanupEventIds = new Set();

function createUser(overrides = {}) {
  const suffix = randomUUID().slice(0, 8);
  const user = {
    name: `MyBookings Test ${suffix}`,
    email: `my-bookings-${suffix}@example.test`,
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
    event_code: `MYB-${suffix}`,
    name: `My Bookings Event ${suffix}`,
    description: "An integration test event for viewing user bookings",
    category: "concert",
    venue: "Main Auditorium",
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    ticket_price: 50,
    total_seats: 200,
    seats_available: 200,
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

async function bookEvent(eventId, tickets, cookie) {
  const url = new URL(`/api/events/${eventId}/book`, apiBaseUrl);
  const response = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Cookie: cookie,
    },
    body: JSON.stringify({ tickets }),
  });

  const body = await parseJsonSafe(response);
  expect(response.status).to.equal(201);
  return body.data;
}

async function getMyBookings(query = "", cookie = null) {
  const url = new URL(`${myBookingsPath}${query}`, apiBaseUrl);
  const headers = {};
  if (cookie) {
    headers.Cookie = cookie;
  }

  const response = await fetch(url, {
    method: "GET",
    headers,
  });

  return { response, body: await parseJsonSafe(response) };
}

async function seedBookings({
  userId,
  eventId,
  count,
  pricePerTicket = 50,
  numTickets = 1,
  startBookedAt = new Date("2026-01-01T00:00:00.000Z"),
  stepMs = 1000,
}) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const maxRow = await client.query("SELECT COALESCE(MAX(id), 0)::text AS max_id FROM bookings");
    const startId = BigInt(maxRow.rows[0].max_id) + 1n;
    const unitPrice = Number(pricePerTicket).toFixed(2);
    const totalPrice = (numTickets * pricePerTicket).toFixed(2);

    const placeholders = [];
    const values = [];
    for (let i = 0; i < count; i += 1) {
      const base = i * 7;
      const id = String(startId + BigInt(i));
      const bookedAt = new Date(startBookedAt.getTime() + i * stepMs).toISOString();
      placeholders.push(
        `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, 'confirmed', $${base + 7}, NULL)`,
      );
      values.push(id, userId, eventId, numTickets, unitPrice, totalPrice, bookedAt);
    }

    const res = await client.query(
      `INSERT INTO bookings (
         id,
         user_id,
         event_id,
         num_tickets,
         price_per_ticket,
         total_price,
         status,
         booked_at,
         cancelled_at
       )
       VALUES ${placeholders.join(", ")}
       RETURNING id::text AS id,
                 user_id::text AS user_id,
                 event_id::text AS event_id,
                 num_tickets,
                 price_per_ticket::text AS price_per_ticket,
                 total_price::text AS total_price,
                 status::text AS status,
                 booked_at,
                 cancelled_at`,
      values,
    );

    await client.query("COMMIT");
    return res.rows;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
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

function expectBookingFields(booking) {
  expect(booking).to.be.an("object").and.not.be.null;
  expect(booking).to.include.all.keys(
    "id",
    "user_id",
    "event_id",
    "num_tickets",
    "price_per_ticket",
    "total_price",
    "status",
    "booked_at",
    "cancelled_at",
    "event_name",
    "starts_at",
    "venue",
  );
  expect(booking.id).to.be.a("string");
  expect(booking.user_id).to.be.a("string");
  expect(booking.event_id).to.be.a("string");
  expect(booking.num_tickets).to.be.a("number");
  expect(booking.price_per_ticket).to.be.a("string");
  expect(booking.total_price).to.be.a("string");
  expect(booking.status).to.be.oneOf(["confirmed", "cancelled"]);
  expect(booking.booked_at).to.be.a("string");
  expect(Number.isNaN(Date.parse(booking.booked_at))).to.equal(false);
  expect(booking.event_name).to.be.a("string");
  expect(booking.starts_at).to.be.a("string");
  expect(Number.isNaN(Date.parse(booking.starts_at))).to.equal(false);
  expect(booking.venue).to.be.a("string");
}

describe("GET /api/bookings/me", function () {
  this.timeout(15000);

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

  it("Case 1: returns 401 when no token, an expired token, or a wrong-secret token is provided", async function () {
    const noTokenRes = await getMyBookings();
    expect(noTokenRes.response.status).to.equal(401);
    expectResponseShape(noTokenRes.body, false);

    const expiredToken = jwt.sign({ id: "1", role: "user" }, jwtSecret, {
      expiresIn: "-10s",
    });
    const expiredRes = await getMyBookings("", `${cookieKey}=${expiredToken}`);
    expect(expiredRes.response.status).to.equal(401);
    expectResponseShape(expiredRes.body, false);

    const wrongSecretToken = jwt.sign({ id: "1", role: "user" }, "wrong-secret-key", {
      expiresIn: "1h",
    });
    const wrongSecretRes = await getMyBookings("", `${cookieKey}=${wrongSecretToken}`);
    expect(wrongSecretRes.response.status).to.equal(401);
    expectResponseShape(wrongSecretRes.body, false);
  });

  it("Case 2: returns only the logged-in user's own bookings", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { userId: userAId, cookie: userACookie } = await registerAndLoginUser();
    const { userId: userBId, cookie: userBCookie } = await registerAndLoginUser();

    const event = await createEvent(createEventPayload(), adminCookie);

    const userABooking = await bookEvent(event.id, 2, userACookie);
    const userBBooking = await bookEvent(event.id, 3, userBCookie);

    const resA = await getMyBookings("", userACookie);
    expect(resA.response.status).to.equal(200);
    expectResponseShape(resA.body, true);
    expect(resA.body.data).to.be.an("array").with.lengthOf(1);
    expect(resA.body.data[0].id).to.equal(userABooking.id);
    expect(resA.body.data[0].user_id).to.equal(userAId);
    expect(resA.body.data[0].id).to.not.equal(userBBooking.id);

    const resB = await getMyBookings("", userBCookie);
    expect(resB.response.status).to.equal(200);
    expectResponseShape(resB.body, true);
    expect(resB.body.data).to.be.an("array").with.lengthOf(1);
    expect(resB.body.data[0].id).to.equal(userBBooking.id);
    expect(resB.body.data[0].user_id).to.equal(userBId);
    expect(resB.body.data[0].id).to.not.equal(userABooking.id);
  });

  it("Case 3: returns the first page with default limit 20, newest first, correct fields, hasMore, and nextCursor", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { userId, cookie: userCookie } = await registerAndLoginUser();
    const event = await createEvent(createEventPayload({ ticket_price: 49.5 }), adminCookie);

    const seeded = await seedBookings({
      userId,
      eventId: event.id,
      count: 25,
      pricePerTicket: 49.5,
      numTickets: 2,
      startBookedAt: new Date("2026-01-01T10:00:00.000Z"),
      stepMs: 60 * 1000,
    });

    const expectedNewestFirst = [...seeded].reverse();

    const { response, body } = await getMyBookings("", userCookie);
    expect(response.status).to.equal(200);
    expectResponseShape(body, true);

    expect(body.data).to.be.an("array").with.lengthOf(20);
    expect(body.pagination).to.be.an("object").and.not.be.null;
    expect(body.pagination.hasMore).to.equal(true);
    expect(body.pagination.nextCursor).to.be.a("string").and.not.be.empty;

    const returnedIds = body.data.map((b) => b.id);
    expect(returnedIds).to.deep.equal(expectedNewestFirst.slice(0, 20).map((b) => b.id));

    for (const booking of body.data) {
      expectBookingFields(booking);
      expect(booking.user_id).to.equal(userId);
      expect(booking.event_id).to.equal(event.id);
      expect(booking.num_tickets).to.equal(2);
      expect(Number(booking.price_per_ticket)).to.equal(49.5);
      expect(Number(booking.total_price)).to.equal(99);
      expect(booking.status).to.equal("confirmed");
      expect(booking.cancelled_at).to.equal(null);
      expect(booking.event_name).to.equal(event.name);
      expect(booking.venue).to.equal(event.venue);
      expect(new Date(booking.starts_at).getTime()).to.equal(
        new Date(event.starts_at).getTime(),
      );
    }

    for (let i = 1; i < body.data.length; i += 1) {
      const prevTime = new Date(body.data[i - 1].booked_at).getTime();
      const currTime = new Date(body.data[i].booked_at).getTime();
      expect(prevTime).to.be.at.least(currTime);
    }
  });

  it("Case 4: follows the cursor to the end with no duplicates or gaps, including equal timestamps", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { userId, cookie: userCookie } = await registerAndLoginUser();
    const event = await createEvent(createEventPayload(), adminCookie);

    const sameTimestamp = new Date("2026-02-01T12:00:00.000Z");
    const seeded = await seedBookings({
      userId,
      eventId: event.id,
      count: 12,
      startBookedAt: sameTimestamp,
      stepMs: 0,
    });

    const expectedIds = [...seeded]
      .sort((a, b) => (BigInt(b.id) > BigInt(a.id) ? 1 : -1))
      .map((b) => b.id);

    const collectedIds = [];
    let cursor = null;
    let pageCount = 0;

    while (true) {
      const query = cursor
        ? `?limit=5&cursor=${encodeURIComponent(cursor)}`
        : "?limit=5";
      const { response, body } = await getMyBookings(query, userCookie);

      expect(response.status).to.equal(200);
      expectResponseShape(body, true);
      expect(body.data).to.be.an("array");
      expect(body.pagination).to.be.an("object").and.not.be.null;

      console.log("body ", body);
      collectedIds.push(...body.data.map((b) => b.id));
      pageCount += 1;

            console.log("collectedIds ", collectedIds)
            console.log("body.pagination.hasMore ", body.pagination.hasMore)

      if (!body.pagination.hasMore) {
        expect(body.pagination.nextCursor).to.equal(null);
        break;
      }

      expect(body.pagination.nextCursor).to.be.a("string").and.not.be.empty;
      cursor = body.pagination.nextCursor;
      expect(pageCount).to.be.below(10);
    }

    expect(pageCount).to.equal(3);
    expect(new Set(collectedIds).size).to.equal(12);
    expect(collectedIds).to.deep.equal(expectedIds);
  });

  it("Case 5: keeps cursor pagination stable with no duplicates or gaps when a new booking arrives mid-scroll", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { userId, cookie: userCookie } = await registerAndLoginUser();
    const event = await createEvent(createEventPayload(), adminCookie);

    const initialSeeded = await seedBookings({
      userId,
      eventId: event.id,
      count: 10,
      startBookedAt: new Date(Date.now() - 60 * 60 * 1000),
      stepMs: 60 * 1000,
    });
    const expectedOriginalIds = [...initialSeeded].reverse().map((b) => b.id);

    const firstPage = await getMyBookings("?limit=4", userCookie);
    expect(firstPage.response.status).to.equal(200);
    expectResponseShape(firstPage.body, true);
    expect(firstPage.body.data).to.have.lengthOf(4);
    expect(firstPage.body.pagination.hasMore).to.equal(true);
    expect(firstPage.body.pagination.nextCursor).to.be.a("string").and.not.be.empty;

    const newBooking = await bookEvent(event.id, 1, userCookie);

    const collectedIds = firstPage.body.data.map((b) => b.id);
    let cursor = firstPage.body.pagination.nextCursor;

    while (cursor !== null) {
      const nextPage = await getMyBookings(
        `?limit=4&cursor=${encodeURIComponent(cursor)}`,
        userCookie,
      );
      expect(nextPage.response.status).to.equal(200);
      expectResponseShape(nextPage.body, true);
      collectedIds.push(...nextPage.body.data.map((b) => b.id));

      if (!nextPage.body.pagination.hasMore) {
        expect(nextPage.body.pagination.nextCursor).to.equal(null);
        cursor = null;
      } else {
        expect(nextPage.body.pagination.nextCursor).to.be.a("string").and.not.be.empty;
        cursor = nextPage.body.pagination.nextCursor;
      }
    }

    expect(collectedIds).to.not.include(newBooking.id);
    expect(new Set(collectedIds).size).to.equal(10);
    expect(collectedIds).to.deep.equal(expectedOriginalIds);
  });

  it("Case 6: returns an empty list with hasMore false and nextCursor null when the user has no bookings", async function () {
    const { cookie: userCookie } = await registerAndLoginUser();

    const { response, body } = await getMyBookings("", userCookie);
    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    expect(body.data).to.deep.equal([]);
    expect(body.pagination).to.deep.equal({
      hasMore: false,
      nextCursor: null,
    });
  });

  it("Case 7: returns 400 for invalid limit or invalid cursor parameters", async function () {
    const { cookie: userCookie } = await registerAndLoginUser();

    const invalidQueries = [
      "?limit=0",
      "?limit=-5",
      "?limit=2.5",
      "?limit=abc",
      "?limit=",
      "?cursor=",
      "?cursor=not-a-valid-cursor",
      "?cursor=!!!",
      "?cursor=eyJiYWQiOiJjdXJzb3IifQ==",
    ];

    for (const query of invalidQueries) {
      const { response, body } = await getMyBookings(query, userCookie);
      expect(response.status, `expected 400 for query "${query}"`).to.equal(400);
      expectResponseShape(body, false);
    }
  });

  it("Case 8: clamps extreme limit values to the maximum cap of 100", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { userId, cookie: userCookie } = await registerAndLoginUser();
    const event = await createEvent(createEventPayload(), adminCookie);

    await seedBookings({
      userId,
      eventId: event.id,
      count: 105,
      startBookedAt: new Date("2026-01-01T00:00:00.000Z"),
      stepMs: 1000,
    });

    const { response, body } = await getMyBookings("?limit=1000", userCookie);
    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    expect(body.data).to.be.an("array").with.lengthOf(100);
    expect(body.pagination.hasMore).to.equal(true);
    expect(body.pagination.nextCursor).to.be.a("string").and.not.be.empty;
  });
});
