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

function createUser(overrides = {}) {
  const suffix = randomUUID().slice(0, 8);
  const user = {
    name: `GetEvents Test ${suffix}`,
    email: `get-events-${suffix}@example.test`,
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
    event_code: `EVT-${suffix}`,
    name: `Upcoming Event ${suffix}`,
    description: "An integration test event",
    category: "concert",
    venue: "Main Auditorium",
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    ticket_price: 49.99,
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
  return body.data;
}

async function getEvents(query = "", cookie = null) {
  const url = query ? new URL(`/api/events${query}`, apiBaseUrl) : eventsUrl;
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

function expectResponseShape(body, success) {
  expect(body).to.include.keys("success", "message");
  expect(body.success).to.equal(success);
  expect(body.message).to.be.a("string");
  if (!success) {
    expect(body.message).not.to.be.empty;
  }
}

describe("GET /api/events", function () {
  this.timeout(10000);

  afterEach(async function () {
    const eventCodes = [...cleanupEventCodes];
    const emails = [...cleanupEmails];
    const names = [...cleanupNames];
    cleanupEventCodes.clear();
    cleanupEmails.clear();
    cleanupNames.clear();

    if (eventCodes.length > 0 || emails.length > 0) {
      await pool.query(
        `DELETE FROM events
         WHERE event_code = ANY($1::varchar[])
            OR created_by IN (SELECT id FROM users WHERE email = ANY($2::varchar[]))`,
        [eventCodes, emails],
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

  it("returns 200 and an array of events with expected public fields for a logged-in user", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const payload = createEventPayload();
    const created = await createEvent(payload, adminCookie);

    const { response, body } = await getEvents("", userCookie);

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    expect(body.data).to.be.an("array");

    const found = body.data.find((e) => e.eventCode === payload.event_code);
    expect(found).to.exist;
    expect(found).to.include.all.keys(
      "id",
      "eventCode",
      "name",
      "venue",
      "category",
      "startsAt",
      "ticketPrice",
      "seatsAvailable",
    );
    expect(found.id).to.equal(created.id);
    expect(found.name).to.equal(payload.name);
    expect(found.venue).to.equal(payload.venue);
    expect(found.category).to.equal(payload.category);
    expect(Number(found.ticketPrice)).to.equal(payload.ticket_price);
    expect(found.seatsAvailable).to.equal(payload.seats_available);
    expect(new Date(found.startsAt).getTime()).to.equal(
      new Date(payload.starts_at).getTime(),
    );
  });

  it("returns 401 when no token is provided", async function () {
    const { response, body } = await getEvents();

    expect(response.status).to.equal(401);
    expectResponseShape(body, false);
  });

  it("returns 401 for an expired token or a token signed with the wrong secret", async function () {
    const expiredToken = jwt.sign({ id: "1", role: "user" }, jwtSecret, {
      expiresIn: "-10s",
    });
    const expiredRes = await getEvents("", `${cookieKey}=${expiredToken}`);
    expect(expiredRes.response.status).to.equal(401);
    expectResponseShape(expiredRes.body, false);

    const wrongSecretToken = jwt.sign({ id: "1", role: "user" }, "wrong-secret-key", {
      expiresIn: "1h",
    });
    const wrongSecretRes = await getEvents("", `${cookieKey}=${wrongSecretToken}`);
    expect(wrongSecretRes.response.status).to.equal(401);
    expectResponseShape(wrongSecretRes.body, false);
  });

  it("excludes events whose starts_at is in the past (including 1 second ago)", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const oneSecondAgo = new Date(Date.now() - 1000);
    const pastEvent = createEventPayload({
      starts_at: oneSecondAgo.toISOString(),
      ends_at: new Date(oneSecondAgo.getTime() + 2 * 60 * 60 * 1000).toISOString(),
    });
    await createEvent(pastEvent, adminCookie);

    const { response, body } = await getEvents("", userCookie);

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    const found = body.data.find((e) => e.eventCode === pastEvent.event_code);
    expect(found).to.be.undefined;
  });

  it("includes an event starting 1 minute from now", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const oneMinuteFromNow = new Date(Date.now() + 60 * 1000);
    const upcomingEvent = createEventPayload({
      starts_at: oneMinuteFromNow.toISOString(),
      ends_at: new Date(oneMinuteFromNow.getTime() + 2 * 60 * 60 * 1000).toISOString(),
    });
    await createEvent(upcomingEvent, adminCookie);

    const { response, body } = await getEvents("", userCookie);

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    const found = body.data.find((e) => e.eventCode === upcomingEvent.event_code);
    expect(found).to.exist;
  });

  it("returns upcoming events sorted by startsAt ascending (soonest first)", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const now = Date.now();
    const day3 = createEventPayload({
      starts_at: new Date(now + 3 * 24 * 60 * 60 * 1000).toISOString(),
      ends_at: new Date(now + 3 * 24 * 60 * 60 * 1000 + 3600000).toISOString(),
    });
    const day1 = createEventPayload({
      starts_at: new Date(now + 1 * 24 * 60 * 60 * 1000).toISOString(),
      ends_at: new Date(now + 1 * 24 * 60 * 60 * 1000 + 3600000).toISOString(),
    });
    const day2 = createEventPayload({
      starts_at: new Date(now + 2 * 24 * 60 * 60 * 1000).toISOString(),
      ends_at: new Date(now + 2 * 24 * 60 * 60 * 1000 + 3600000).toISOString(),
    });

    await createEvent(day3, adminCookie);
    await createEvent(day1, adminCookie);
    await createEvent(day2, adminCookie);

    const { response, body } = await getEvents("", userCookie);

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);

    const createdCodes = new Set([day1.event_code, day2.event_code, day3.event_code]);
    const matching = body.data.filter((e) => createdCodes.has(e.eventCode));
    expect(matching.map((e) => e.eventCode)).to.deep.equal([
      day1.event_code,
      day2.event_code,
      day3.event_code,
    ]);
  });

  it("still lists an upcoming event with seats_available = 0 so the frontend can show Sold out", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const soldOutEvent = createEventPayload({
      total_seats: 50,
      seats_available: 0,
    });
    await createEvent(soldOutEvent, adminCookie);

    const { response, body } = await getEvents("", userCookie);

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    const found = body.data.find((e) => e.eventCode === soldOutEvent.event_code);
    expect(found).to.exist;
    expect(found.seatsAvailable).to.equal(0);
  });

  it("returns 200 with an empty array when there are no events or only past events", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const emptyRes = await getEvents("", userCookie);
    expect(emptyRes.response.status).to.equal(200);
    expectResponseShape(emptyRes.body, true);
    expect(emptyRes.body.data).to.deep.equal([]);

    const pastTime = new Date(Date.now() - 24 * 60 * 60 * 1000);
    const pastEvent = createEventPayload({
      starts_at: pastTime.toISOString(),
      ends_at: new Date(pastTime.getTime() + 3600000).toISOString(),
    });
    await createEvent(pastEvent, adminCookie);

    const pastOnlyRes = await getEvents("", userCookie);
    expect(pastOnlyRes.response.status).to.equal(200);
    expectResponseShape(pastOnlyRes.body, true);
    expect(pastOnlyRes.body.data).to.deep.equal([]);
  });

  it("supports pagination (?page=2&limit=5) with no overlap and returns [] for out-of-range page", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const baseTime = Date.now() + 24 * 60 * 60 * 1000;
    for (let i = 0; i < 7; i += 1) {
      const startsAt = new Date(baseTime + i * 60 * 60 * 1000);
      await createEvent(
        createEventPayload({
          starts_at: startsAt.toISOString(),
          ends_at: new Date(startsAt.getTime() + 3600000).toISOString(),
        }),
        adminCookie,
      );
    }

    const page1Res = await getEvents("?page=1&limit=5", userCookie);
    expect(page1Res.response.status).to.equal(200);
    expectResponseShape(page1Res.body, true);
    expect(page1Res.body.data).to.have.lengthOf(5);

    const page2Res = await getEvents("?page=2&limit=5", userCookie);
    expect(page2Res.response.status).to.equal(200);
    expectResponseShape(page2Res.body, true);
    expect(page2Res.body.data).to.have.lengthOf(2);

    const page1Ids = new Set(page1Res.body.data.map((e) => e.id));
    for (const event of page2Res.body.data) {
      expect(page1Ids.has(event.id)).to.equal(false);
    }

    const outOfRangeRes = await getEvents("?page=99&limit=5", userCookie);
    expect(outOfRangeRes.response.status).to.equal(200);
    expectResponseShape(outOfRangeRes.body, true);
    expect(outOfRangeRes.body.data).to.deep.equal([]);
  });

  it("returns no internal fields in the event objects", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const payload = createEventPayload();
    await createEvent(payload, adminCookie);

    const { response, body } = await getEvents("", userCookie);
    expect(response.status).to.equal(200);
    expect(body.data).to.be.an("array").and.not.be.empty;

    for (const event of body.data) {
      expect(event).to.not.have.any.keys(
        "created_by",
        "createdBy",
        "created_at",
        "createdAt",
        "updated_at",
        "updatedAt",
        "event_code",
        "starts_at",
        "ends_at",
        "ticket_price",
        "total_seats",
        "seats_available",
      );
    }
  });
});
