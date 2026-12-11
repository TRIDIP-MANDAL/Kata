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
const bookingsUrl = new URL("/api/bookings", apiBaseUrl);

const cookieKey = process.env.COOKIE_KEY || "cookie_data";
const jwtSecret = process.env.JWT_SECRET || "any_harcoded_secretkey";

const cleanupEmails = new Set();
const cleanupNames = new Set();
const cleanupEventCodes = new Set();
const cleanupEventIds = new Set();

function createUser(overrides = {}) {
  const suffix = randomUUID().slice(0, 8);
  const user = {
    name: `UpdateEvent Test ${suffix}`,
    email: `update-event-${suffix}@example.test`,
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
    event_code: `UPD-${suffix}`,
    name: `Updatable Event ${suffix}`,
    description: "An integration test event for updates",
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

async function updateEvent(id, payload, cookie = null) {
  const headers = { "Content-Type": "application/json" };
  if (cookie) {
    headers.Cookie = cookie;
  }

  const url = new URL(`/api/events/${id}`, apiBaseUrl);
  const response = await fetch(url, {
    method: "PUT",
    headers,
    body: JSON.stringify(payload),
  });

  return { response, body: await response.json() };
}

async function getEvents(cookie) {
  const response = await fetch(eventsUrl, {
    method: "GET",
    headers: { Cookie: cookie },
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
  expect(result.rows).to.have.lengthOf(1);
  return result.rows[0];
}

function expectResponseShape(body, success) {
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

describe("PUT /api/events/:id", function () {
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

  it("Case 1: returns 401 when no token, an expired token, or a wrong-secret token is provided", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const created = await createEvent(createEventPayload(), adminCookie);
    const before = await fetchEventRow(created.id);

    const noTokenRes = await updateEvent(created.id, { name: "No Auth Update" });
    expect(noTokenRes.response.status).to.equal(401);
    expectResponseShape(noTokenRes.body, false);

    const expiredToken = jwt.sign({ id: created.created_by, role: "admin" }, jwtSecret, {
      expiresIn: "-10s",
    });
    const expiredRes = await updateEvent(
      created.id,
      { name: "Expired Auth Update" },
      `${cookieKey}=${expiredToken}`,
    );
    expect(expiredRes.response.status).to.equal(401);
    expectResponseShape(expiredRes.body, false);

    const wrongSecretToken = jwt.sign(
      { id: created.created_by, role: "admin" },
      "wrong-secret-key",
      { expiresIn: "1h" },
    );
    const wrongSecretRes = await updateEvent(
      created.id,
      { name: "Wrong Secret Update" },
      `${cookieKey}=${wrongSecretToken}`,
    );
    expect(wrongSecretRes.response.status).to.equal(401);
    expectResponseShape(wrongSecretRes.body, false);

    const afterRow = await fetchEventRow(created.id);
    expectEventRowUnchanged(afterRow, before);
  });

  it("Case 2: returns 403 for a valid normal-user token and leaves the event unchanged", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });
    const created = await createEvent(createEventPayload(), adminCookie);
    const before = await fetchEventRow(created.id);

    const { response, body } = await updateEvent(
      created.id,
      {
        name: "Unauthorized Rename",
        venue: "Unauthorized Venue",
        ticket_price: 999,
      },
      userCookie,
    );

    expect(response.status).to.equal(403);
    expectResponseShape(body, false);

    const afterRow = await fetchEventRow(created.id);
    expectEventRowUnchanged(afterRow, before);
  });

  it("Case 3: allows admin to update name, venue, category, date and price, reflected in GET /api/events with newer updated_at", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });
    const created = await createEvent(createEventPayload(), adminCookie);
    const before = await fetchEventRow(created.id);

    // Ensure updated_at timestamp advances measurably from created_at.
    await new Promise((resolve) => setTimeout(resolve, 25));

    const newStartsAt = new Date(Date.now() + 72 * 60 * 60 * 1000).toISOString();
    const newEndsAt = new Date(Date.now() + 75 * 60 * 60 * 1000).toISOString();
    const updates = {
      name: "Updated Symphony Night",
      venue: "Grand Opera House",
      category: "theatre",
      starts_at: newStartsAt,
      ends_at: newEndsAt,
      ticket_price: 125.5,
    };

    const { response, body } = await updateEvent(created.id, updates, adminCookie);

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    expect(body.data).to.be.an("object");
    expect(body.data.name).to.equal(updates.name);
    expect(body.data.venue).to.equal(updates.venue);
    expect(body.data.category).to.equal(updates.category);
    expect(Number(body.data.ticket_price)).to.equal(updates.ticket_price);
    expect(new Date(body.data.starts_at).getTime()).to.equal(
      new Date(updates.starts_at).getTime(),
    );

    const afterRow = await fetchEventRow(created.id);
    expect(new Date(afterRow.updated_at).getTime()).to.be.greaterThan(
      new Date(before.updated_at).getTime(),
    );

    const listRes = await getEvents(userCookie);
    expect(listRes.response.status).to.equal(200);
    const listed = listRes.body.data.find((e) => e.id === created.id);
    expect(listed).to.exist;
    expect(listed.name).to.equal(updates.name);
    expect(listed.venue).to.equal(updates.venue);
    expect(listed.category).to.equal(updates.category);
    expect(Number(listed.ticketPrice)).to.equal(updates.ticket_price);
    expect(new Date(listed.startsAt).getTime()).to.equal(
      new Date(updates.starts_at).getTime(),
    );
  });

  it("Case 4: returns 404 when updating an event ID that does not exist", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });

    const { response, body } = await updateEvent(
      999999999,
      { name: "Nonexistent Event" },
      adminCookie,
    );

    expect(response.status).to.equal(404);
    expectResponseShape(body, false);
  });

  it("Case 5: returns 400 (not a 500 database error) for a non-numeric ID (/api/events/abc)", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });

    const { response, body } = await updateEvent(
      "abc",
      { name: "Invalid ID Update" },
      adminCookie,
    );

    expect(response.status).to.equal(400);
    expectResponseShape(body, false);
    expect(body.message.toLowerCase()).to.not.include("invalid input syntax");
  });

  it("Case 6: returns 409 when changing event_code to one used by another event (case-insensitive) and leaves all fields unchanged", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const suffix = randomUUID().slice(0, 6).toUpperCase();
    const firstCode = `EV101-${suffix}`;
    const secondCode = `EV202-${suffix}`;
    cleanupEventCodes.add(firstCode.toLowerCase());

    await createEvent(createEventPayload({ event_code: firstCode }), adminCookie);
    const secondEvent = await createEvent(
      createEventPayload({ event_code: secondCode }),
      adminCookie,
    );
    const beforeSecond = await fetchEventRow(secondEvent.id);

    const { response, body } = await updateEvent(
      secondEvent.id,
      {
        event_code: firstCode.toLowerCase(),
        name: "Should Not Be Applied",
      },
      adminCookie,
    );

    expect(response.status).to.equal(409);
    expectResponseShape(body, false);

    const afterSecond = await fetchEventRow(secondEvent.id);
    expectEventRowUnchanged(afterSecond, beforeSecond);
  });

  it("Case 7: returns 200 when sending the event's own event_code unchanged", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const created = await createEvent(createEventPayload(), adminCookie);

    const { response, body } = await updateEvent(
      created.id,
      {
        event_code: created.event_code,
        name: "Same Code Updated Name",
      },
      adminCookie,
    );

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    expect(body.data.event_code).to.equal(created.event_code);
    expect(body.data.name).to.equal("Same Code Updated Name");
  });

  it("Case 8: increases seats_available by 50 when total_seats increases from 100 to 150", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const created = await createEvent(
      createEventPayload({ total_seats: 100, seats_available: 100 }),
      adminCookie,
    );

    const { response, body } = await updateEvent(
      created.id,
      { total_seats: 150 },
      adminCookie,
    );

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    expect(body.data.total_seats).to.equal(150);
    expect(body.data.seats_available).to.equal(150);

    const saved = await fetchEventRow(created.id);
    expect(saved.total_seats).to.equal(150);
    expect(saved.seats_available).to.equal(150);
  });

  it("Case 9: decreases seats_available from 70 to 50 when total_seats decreases from 100 to 80 with 30 booked seats", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const created = await createEvent(
      createEventPayload({ total_seats: 100, seats_available: 70 }),
      adminCookie,
    );

    const { response, body } = await updateEvent(
      created.id,
      { total_seats: 80 },
      adminCookie,
    );

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    expect(body.data.total_seats).to.equal(80);
    expect(body.data.seats_available).to.equal(50);

    const saved = await fetchEventRow(created.id);
    expect(saved.total_seats).to.equal(80);
    expect(saved.seats_available).to.equal(50);
  });

  it("Case 10: rejects decreasing total_seats below booked count (20 when 30 are booked) with 400 or 409 and changes nothing", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const created = await createEvent(
      createEventPayload({ total_seats: 100, seats_available: 70 }),
      adminCookie,
    );
    const before = await fetchEventRow(created.id);

    const { response, body } = await updateEvent(
      created.id,
      { total_seats: 20, name: "Should Not Update" },
      adminCookie,
    );

    expect([400, 409]).to.include(response.status);
    expectResponseShape(body, false);

    const afterRow = await fetchEventRow(created.id);
    expectEventRowUnchanged(afterRow, before);
  });

  it("Case 12: returns 400 naming the problem for invalid field values and leaves the event unchanged", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const created = await createEvent(createEventPayload(), adminCookie);
    const before = await fetchEventRow(created.id);

    const invalidCases = [
      { payload: { ticket_price: -10 }, expectedKeywords: ["ticket_price", "price"] },
      { payload: { total_seats: 0 }, expectedKeywords: ["total_seats", "seats"] },
      { payload: { total_seats: 10.5 }, expectedKeywords: ["total_seats", "seats"] },
      { payload: { starts_at: "not-a-valid-date" }, expectedKeywords: ["starts_at", "date"] },
      { payload: { category: "unknown-category" }, expectedKeywords: ["category"] },
      { payload: { name: "   " }, expectedKeywords: ["name"] },
    ];

    for (const testCase of invalidCases) {
      const { response, body } = await updateEvent(
        created.id,
        testCase.payload,
        adminCookie,
      );
      expect(response.status).to.equal(400);
      expectResponseShape(body, false);
      const lowerMsg = body.message.toLowerCase();
      const mentionsProblem = testCase.expectedKeywords.some((kw) =>
        lowerMsg.includes(kw),
      );
      expect(mentionsProblem, `Expected "${body.message}" to mention problem`).to.be.true;
    }

    const afterRow = await fetchEventRow(created.id);
    expectEventRowUnchanged(afterRow, before);
  });

  it("Case 13: ignores extra fields (seats_available, id, created_by) and never writes them", async function () {
    const { userId: adminId, cookie: adminCookie } = await registerAndLoginUser({
      asAdmin: true,
    });
    const { userId: otherUserId } = await registerAndLoginUser({ asAdmin: false });
    const created = await createEvent(
      createEventPayload({ total_seats: 100, seats_available: 100 }),
      adminCookie,
    );

    const { response, body } = await updateEvent(
      created.id,
      {
        name: "Updated Name Only",
        seats_available: 999,
        id: "999999",
        created_by: otherUserId,
      },
      adminCookie,
    );

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);

    const saved = await fetchEventRow(created.id);
    expect(saved.id).to.equal(created.id);
    expect(saved.name).to.equal("Updated Name Only");
    expect(saved.seats_available).to.equal(100);
    expect(saved.created_by).to.equal(adminId);
  });

  it("Case 14: handles SQL injection and script tags in name, venue, or event_code safely without harming tables", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const created = await createEvent(createEventPayload(), adminCookie);

    const injectionPayload = {
      name: "'; DROP TABLE events; -- <script>alert('xss')</script>",
      venue: "Arena <img src=x onerror=alert(1)>' OR '1'='1",
      event_code: `INJ-${randomUUID().slice(0, 6)}'; DELETE FROM users; --`,
    };
    cleanupEventCodes.add(injectionPayload.event_code);

    const { response, body } = await updateEvent(
      created.id,
      injectionPayload,
      adminCookie,
    );

    expect([200, 400]).to.include(response.status);
    expectResponseShape(body, response.status === 200);

    if (response.status === 200) {
      const saved = await fetchEventRow(created.id);
      expect(saved.name).to.equal(injectionPayload.name);
      expect(saved.venue).to.equal(injectionPayload.venue);
      expect(saved.event_code).to.equal(injectionPayload.event_code);
    }

    const eventsCheck = await pool.query("SELECT COUNT(*)::int AS count FROM events");
    const usersCheck = await pool.query("SELECT COUNT(*)::int AS count FROM users");
    expect(eventsCheck.rows[0].count).to.be.greaterThan(0);
    expect(usersCheck.rows[0].count).to.be.greaterThan(0);
  });
});
