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
    name: `AddSeats Test ${suffix}`,
    email: `add-seats-${suffix}@example.test`,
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
    event_code: `SEAT-${suffix}`,
    name: `Seat Addition Event ${suffix}`,
    description: "An integration test event for adding seats",
    category: "concert",
    venue: "Main Auditorium",
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    ticket_price: 50,
    total_seats: 100,
    seats_available: 100,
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

async function addSeats(eventId, payload, cookie = null, { rawBody = undefined } = {}) {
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

  const url = new URL(`/api/events/${eventId}/add-seats`, apiBaseUrl);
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

function expectResponseShape(body, success) {
  expect(body).to.be.an("object").and.not.be.null;
  expect(body).to.include.keys("success", "message");
  expect(body.success).to.equal(success);
  expect(body.message).to.be.a("string");
  if (!success) {
    expect(body.message).not.to.be.empty;
  }
}

describe("POST /api/events/:id/add-seats", function () {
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

  it("Case 1: returns 401 when no token, an expired token, or a wrong-secret token is provided and leaves seat counts unchanged", async function () {
    const { userId: adminId, cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const event = await createEvent(
      createEventPayload({ total_seats: 100, seats_available: 40 }),
      adminCookie,
    );

    const noTokenRes = await addSeats(event.id, { seats: 50 });
    expect(noTokenRes.response.status).to.equal(401);
    expectResponseShape(noTokenRes.body, false);

    const expiredToken = jwt.sign({ id: adminId, role: "admin" }, jwtSecret, {
      expiresIn: "-10s",
    });
    const expiredRes = await addSeats(event.id, { seats: 50 }, `${cookieKey}=${expiredToken}`);
    expect(expiredRes.response.status).to.equal(401);
    expectResponseShape(expiredRes.body, false);

    const wrongSecretToken = jwt.sign(
      { id: adminId, role: "admin" },
      "wrong-secret-key",
      { expiresIn: "1h" },
    );
    const wrongSecretRes = await addSeats(
      event.id,
      { seats: 50 },
      `${cookieKey}=${wrongSecretToken}`,
    );
    expect(wrongSecretRes.response.status).to.equal(401);
    expectResponseShape(wrongSecretRes.body, false);

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.total_seats).to.equal(100);
    expect(afterEvent.seats_available).to.equal(40);
  });

  it("Case 2: returns 403 when a normal user tries to add seats and leaves seat counts unchanged", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });
    const event = await createEvent(
      createEventPayload({ total_seats: 100, seats_available: 40 }),
      adminCookie,
    );

    const { response, body } = await addSeats(event.id, { seats: 50 }, userCookie);
    expect(response.status).to.equal(403);
    expectResponseShape(body, false);

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.total_seats).to.equal(100);
    expect(afterEvent.seats_available).to.equal(40);
  });

  it("Case 3: allows an admin to add seats and updates both total_seats and seats_available correctly", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const event = await createEvent(
      createEventPayload({ total_seats: 100, seats_available: 40 }),
      adminCookie,
    );

    const { response, body } = await addSeats(event.id, { seats: 50 }, adminCookie);
    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    expect(body.data).to.be.an("object").and.not.be.null;
    expect(body.data.total_seats).to.equal(150);
    expect(body.data.seats_available).to.equal(90);

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.total_seats).to.equal(150);
    expect(afterEvent.seats_available).to.equal(90);
  });

  it("Case 4: returns 400 when seats is zero, negative, decimal, string, null, missing, or body is empty", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const event = await createEvent(
      createEventPayload({ total_seats: 100, seats_available: 40 }),
      adminCookie,
    );

    const invalidPayloads = [
      { seats: 0 },
      { seats: -10 },
      { seats: 12.5 },
      { seats: "50" },
      { seats: null },
      {},
    ];

    for (const payload of invalidPayloads) {
      const { response, body } = await addSeats(event.id, payload, adminCookie);
      expect(response.status).to.equal(400);
      expectResponseShape(body, false);
    }

    const emptyBodyRes = await addSeats(event.id, undefined, adminCookie, { rawBody: "" });
    expect(emptyBodyRes.response.status).to.equal(400);
    expectResponseShape(emptyBodyRes.body, false);

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.total_seats).to.equal(100);
    expect(afterEvent.seats_available).to.equal(40);
  });

  it("Case 5: returns 404 for a non-existent event ID and 400 for invalid ID formats", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });

    const missingRes = await addSeats("999999999999999", { seats: 50 }, adminCookie);
    expect(missingRes.response.status).to.equal(404);
    expectResponseShape(missingRes.body, false);

    for (const badId of ["abc", "-1"]) {
      const badRes = await addSeats(badId, { seats: 50 }, adminCookie);
      expect(badRes.response.status).to.equal(400);
      expectResponseShape(badRes.body, false);
    }
  });

  it("Case 6: allows an admin to add seats to a sold-out event and updates both totals", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const event = await createEvent(
      createEventPayload({ total_seats: 50, seats_available: 0 }),
      adminCookie,
    );

    const { response, body } = await addSeats(event.id, { seats: 25 }, adminCookie);
    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    expect(body.data).to.be.an("object").and.not.be.null;
    expect(body.data.total_seats).to.equal(75);
    expect(body.data.seats_available).to.equal(25);

    const [afterEvent] = await fetchEventRow(event.id);
    expect(afterEvent.total_seats).to.equal(75);
    expect(afterEvent.seats_available).to.equal(25);
  });
});
