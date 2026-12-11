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
const searchEventsUrl = new URL("/api/events/search", apiBaseUrl);

const cookieKey = process.env.COOKIE_KEY || "cookie_data";
const jwtSecret = process.env.JWT_SECRET || "any_harcoded_secretkey";

const cleanupEmails = new Set();
const cleanupNames = new Set();
const cleanupEventCodes = new Set();
const cleanupEventIds = new Set();

function createUser(overrides = {}) {
  const suffix = randomUUID().slice(0, 8);
  const user = {
    name: `DeleteEvent Test ${suffix}`,
    email: `delete-event-${suffix}@example.test`,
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
    event_code: `DEL-${suffix}`,
    name: `Deletable Event ${suffix}`,
    description: "An integration test event for deletion",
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

async function deleteEvent(id, cookie = null) {
  const headers = {};
  if (cookie) {
    headers.Cookie = cookie;
  }

  const url = new URL(`/api/events/${id}`, apiBaseUrl);
  const response = await fetch(url, {
    method: "DELETE",
    headers,
  });

  return { response, body: await parseJsonSafe(response) };
}

async function getEvents(cookie) {
  const response = await fetch(eventsUrl, {
    method: "GET",
    headers: { Cookie: cookie },
  });

  return { response, body: await response.json() };
}

async function searchEvents(params = {}, cookie = null) {
  const url = new URL(searchEventsUrl);
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== null) {
      url.searchParams.set(key, String(value));
    }
  }

  const headers = {};
  if (cookie) {
    headers.Cookie = cookie;
  }

  const response = await fetch(url, {
    method: "GET",
    headers,
  });

  return { response, body: await response.json() };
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

function expectEventRowUnchanged(actual, expected) {
  expect(actual.event_code).to.equal(expected.event_code);
  expect(actual.name).to.equal(expected.name);
  expect(actual.description).to.equal(expected.description);
  expect(actual.category).to.equal(expected.category);
  expect(actual.venue).to.equal(expected.venue);
  expect(new Date(actual.starts_at).getTime()).to.equal(
    new Date(expected.starts_at).getTime(),
  );
  expect(actual.ticket_price).to.equal(expected.ticket_price);
  expect(actual.total_seats).to.equal(expected.total_seats);
  expect(actual.seats_available).to.equal(expected.seats_available);
  expect(actual.created_by).to.equal(expected.created_by);
}

describe("DELETE /api/events/:id", function () {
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

  it("Case 1: returns 401 when no token, an expired token, or a wrong-secret token is provided and leaves the event intact", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const created = await createEvent(createEventPayload(), adminCookie);
    const [before] = await fetchEventRow(created.id);
    expect(before).to.exist;

    const noTokenRes = await deleteEvent(created.id);
    expect(noTokenRes.response.status).to.equal(401);
    expectResponseShape(noTokenRes.body, false);

    const expiredToken = jwt.sign({ id: created.created_by, role: "admin" }, jwtSecret, {
      expiresIn: "-10s",
    });
    const expiredRes = await deleteEvent(created.id, `${cookieKey}=${expiredToken}`);
    expect(expiredRes.response.status).to.equal(401);
    expectResponseShape(expiredRes.body, false);

    const wrongSecretToken = jwt.sign(
      { id: created.created_by, role: "admin" },
      "wrong-secret-key",
      { expiresIn: "1h" },
    );
    const wrongSecretRes = await deleteEvent(created.id, `${cookieKey}=${wrongSecretToken}`);
    expect(wrongSecretRes.response.status).to.equal(401);
    expectResponseShape(wrongSecretRes.body, false);

    const afterRows = await fetchEventRow(created.id);
    expect(afterRows).to.have.lengthOf(1);
    expectEventRowUnchanged(afterRows[0], before);
  });

  it("Case 2: returns 403 for a valid normal-user token and leaves the event intact", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });
    const created = await createEvent(createEventPayload(), adminCookie);
    const [before] = await fetchEventRow(created.id);
    expect(before).to.exist;

    const { response, body } = await deleteEvent(created.id, userCookie);

    expect(response.status).to.equal(403);
    expectResponseShape(body, false);

    const afterRows = await fetchEventRow(created.id);
    expect(afterRows).to.have.lengthOf(1);
    expectEventRowUnchanged(afterRows[0], before);
  });

  it("Case 3: allows admin to delete an existing event with no bookings and removes it from GET /api/events and /search", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });
    const created = await createEvent(createEventPayload(), adminCookie);

    const { response, body } = await deleteEvent(created.id, adminCookie);

    expect([200, 204]).to.include(response.status);
    if (response.status === 200) {
      expectResponseShape(body, true);
    }

    const afterRows = await fetchEventRow(created.id);
    expect(afterRows).to.have.lengthOf(0);

    const listRes = await getEvents(userCookie);
    expect(listRes.response.status).to.equal(200);
    expect(listRes.body.data.some((e) => String(e.id) === String(created.id))).to.be.false;

    const searchRes = await searchEvents({ name: created.name }, userCookie);
    expect(searchRes.response.status).to.equal(200);
    expect(searchRes.body.data.some((e) => String(e.id) === String(created.id))).to.be.false;
  });

  it("Case 4: returns 404 for a non-existent event or deleting the same event twice, and 400 (never 500) for a non-numeric ID", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });

    const missingRes = await deleteEvent(999999999, adminCookie);
    expect(missingRes.response.status).to.equal(404);
    expectResponseShape(missingRes.body, false);

    const created = await createEvent(createEventPayload(), adminCookie);
    const firstDeleteRes = await deleteEvent(created.id, adminCookie);
    expect([200, 204]).to.include(firstDeleteRes.response.status);

    const secondDeleteRes = await deleteEvent(created.id, adminCookie);
    expect(secondDeleteRes.response.status).to.equal(404);
    expectResponseShape(secondDeleteRes.body, false);

    const invalidIdRes = await deleteEvent("abc", adminCookie);
    expect(invalidIdRes.response.status).to.equal(400);
    expectResponseShape(invalidIdRes.body, false);
    expect(invalidIdRes.body.message.toLowerCase()).to.not.include("invalid input syntax");
  });

  it("Case 7: returns 400 or 404 (never 500 or DB error) for invalid IDs and deletes no event", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const created = await createEvent(createEventPayload(), adminCookie);
    const [before] = await fetchEventRow(created.id);
    expect(before).to.exist;

    const beforeCountRes = await pool.query("SELECT COUNT(*)::int AS count FROM events");
    const beforeCount = beforeCountRes.rows[0].count;

    const invalidIds = [
      "abc",
      "-1",
      "0",
      "99999999999999999999",
      encodeURIComponent("1; DROP TABLE events"),
    ];

    for (const invalidId of invalidIds) {
      const { response, body } = await deleteEvent(invalidId, adminCookie);
      expect(response.status).to.not.equal(500);
      expect([400, 404]).to.include(response.status);
      expectResponseShape(body, false);

      const lowerMsg = body.message.toLowerCase();
      expect(lowerMsg).to.not.include("invalid input syntax");
      expect(lowerMsg).to.not.include("out of range");
      expect(lowerMsg).to.not.include("syntax error");
    }

    const afterCountRes = await pool.query("SELECT COUNT(*)::int AS count FROM events");
    expect(afterCountRes.rows[0].count).to.equal(beforeCount);

    const afterRows = await fetchEventRow(created.id);
    expect(afterRows).to.have.lengthOf(1);
    expectEventRowUnchanged(afterRows[0], before);
  });

  it("Case 8: deletes only the targeted event when several exist, drops count by 1, and updates GET /api/events and /search immediately", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });
    const batchTag = randomUUID().slice(0, 8).toUpperCase();

    const eventA = await createEvent(
      createEventPayload({ name: `MultiDelete-${batchTag} Alpha` }),
      adminCookie,
    );
    const eventB = await createEvent(
      createEventPayload({ name: `MultiDelete-${batchTag} Beta` }),
      adminCookie,
    );
    const eventC = await createEvent(
      createEventPayload({ name: `MultiDelete-${batchTag} Gamma` }),
      adminCookie,
    );

    const [beforeA] = await fetchEventRow(eventA.id);
    const [beforeC] = await fetchEventRow(eventC.id);
    const beforeCountRes = await pool.query("SELECT COUNT(*)::int AS count FROM events");
    const beforeCount = beforeCountRes.rows[0].count;

    const { response, body } = await deleteEvent(eventB.id, adminCookie);
    expect([200, 204]).to.include(response.status);
    if (response.status === 200) {
      expectResponseShape(body, true);
    }

    const afterCountRes = await pool.query("SELECT COUNT(*)::int AS count FROM events");
    expect(afterCountRes.rows[0].count).to.equal(beforeCount - 1);

    expect(await fetchEventRow(eventB.id)).to.have.lengthOf(0);

    const afterA = await fetchEventRow(eventA.id);
    expect(afterA).to.have.lengthOf(1);
    expectEventRowUnchanged(afterA[0], beforeA);

    const afterC = await fetchEventRow(eventC.id);
    expect(afterC).to.have.lengthOf(1);
    expectEventRowUnchanged(afterC[0], beforeC);

    const listRes = await getEvents(userCookie);
    expect(listRes.response.status).to.equal(200);
    const listedIds = listRes.body.data.map((e) => String(e.id));
    expect(listedIds).to.include(String(eventA.id));
    expect(listedIds).to.not.include(String(eventB.id));
    expect(listedIds).to.include(String(eventC.id));

    const searchRes = await searchEvents({ name: `MultiDelete-${batchTag}` }, userCookie);
    expect(searchRes.response.status).to.equal(200);
    const searchedIds = searchRes.body.data.map((e) => String(e.id));
    expect(searchedIds).to.include(String(eventA.id));
    expect(searchedIds).to.not.include(String(eventB.id));
    expect(searchedIds).to.include(String(eventC.id));
  });

});
