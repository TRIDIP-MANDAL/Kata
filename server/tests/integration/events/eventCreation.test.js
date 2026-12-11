import "dotenv/config";
import { randomUUID } from "node:crypto";
import { after, afterEach, describe, it } from "mocha";
import { expect } from "chai";
import pool from "../../../model/dbInstance.js";

const apiBaseUrl = process.env.API_BASE_URL || "http://localhost:5000";
const registerUrl = new URL("/api/auth/register", apiBaseUrl);
const loginUrl = new URL("/api/auth/login", apiBaseUrl);
const createEventUrl = new URL("/api/events", apiBaseUrl);

const cleanupEmails = new Set();
const cleanupNames = new Set();
const cleanupEventCodes = new Set();

function createUser(overrides = {}) {
  const suffix = randomUUID().slice(0, 8);
  const user = {
    name: `Event Test ${suffix}`,
    email: `event-user-${suffix}@example.test`,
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
  const payload = {
    event_code: `EVT-${suffix}`,
    name: `Integration Event ${suffix}`,
    description: "An integration test event",
    category: "concert",
    venue: "Main Auditorium",
    starts_at: "2027-06-15T18:00:00.000Z",
    ends_at: "2027-06-15T21:00:00.000Z",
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

async function registerAndLoginUser({ asAdmin = true } = {}) {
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

async function createEvent(payload, cookie = null) {
  const headers = { "Content-Type": "application/json" };
  if (cookie) {
    headers.Cookie = cookie;
  }

  const response = await fetch(createEventUrl, {
    method: "POST",
    headers,
    body: JSON.stringify(payload),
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

async function expectNoPersistedEvent(eventCode) {
  const result = await pool.query("SELECT id FROM events WHERE event_code = $1", [
    eventCode,
  ]);
  expect(result.rows).to.have.lengthOf(0);
}

describe("POST /api/events", function () {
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

  it("creates an event when all valid fields are provided", async function () {
    const { userId, cookie } = await registerAndLoginUser();
    const event = createEventPayload();

    const { response, body } = await createEvent(event, cookie);

    expect(response.status).to.equal(201);
    expectResponseShape(body, true);

    const result = await pool.query(
      `SELECT id::text AS id, event_code, name, description, category::text AS category,
              venue, starts_at, ends_at, ticket_price::text AS ticket_price,
              total_seats, seats_available, created_by::text AS created_by,
              created_at, updated_at
       FROM events
       WHERE event_code = $1`,
      [event.event_code],
    );

    expect(result.rows).to.have.lengthOf(1);
    const saved = result.rows[0];
    expect(saved.id).to.match(/^\d+$/);
    expect(saved).to.include({
      event_code: event.event_code,
      name: event.name,
      description: event.description,
      category: event.category,
      venue: event.venue,
      ticket_price: "49.99",
      total_seats: event.total_seats,
      seats_available: event.seats_available,
      created_by: userId,
    });
    expect(saved.starts_at).to.be.instanceOf(Date);
    expect(saved.ends_at).to.be.instanceOf(Date);
    expect(saved.created_at).to.be.instanceOf(Date);
    expect(saved.updated_at).to.be.instanceOf(Date);
  });

  it("creates an event when optional fields are omitted and defaults category to 'other'", async function () {
    const { cookie } = await registerAndLoginUser();
    const event = createEventPayload();
    delete event.description;
    delete event.ends_at;
    delete event.category;

    const { response, body } = await createEvent(event, cookie);

    expect(response.status).to.equal(201);
    expectResponseShape(body, true);

    const result = await pool.query(
      "SELECT description, ends_at, category::text AS category FROM events WHERE event_code = $1",
      [event.event_code],
    );
    expect(result.rows).to.have.lengthOf(1);
    expect(result.rows[0]).to.deep.equal({
      description: null,
      ends_at: null,
      category: "other",
    });
  });

  it("allows valid boundary values: zero ticket_price, zero seats_available, and seats_available equal to total_seats", async function () {
    const { cookie } = await registerAndLoginUser();
    const freeSoldOutEvent = createEventPayload({
      ticket_price: 0,
      total_seats: 50,
      seats_available: 0,
    });

    const { response, body } = await createEvent(freeSoldOutEvent, cookie);

    expect(response.status).to.equal(201);
    expectResponseShape(body, true);

    const result = await pool.query(
      "SELECT ticket_price::text AS ticket_price, total_seats, seats_available FROM events WHERE event_code = $1",
      [freeSoldOutEvent.event_code],
    );
    expect(result.rows).to.deep.equal([
      { ticket_price: "0.00", total_seats: 50, seats_available: 0 },
    ]);
  });

  it("rejects event creation when seats_available exceeds total_seats", async function () {
    const { cookie } = await registerAndLoginUser();
    const event = createEventPayload({
      total_seats: 50,
      seats_available: 51,
    });

    const { response, body } = await createEvent(event, cookie);

    expect(response.status).to.equal(400);
    expectResponseShape(body, false);
    await expectNoPersistedEvent(event.event_code);
  });

  it("rejects a category outside the event_category enum", async function () {
    const { cookie } = await registerAndLoginUser();
    const event = createEventPayload({ category: "workshop" });

    const { response, body } = await createEvent(event, cookie);

    expect(response.status).to.equal(400);
    expectResponseShape(body, false);
    await expectNoPersistedEvent(event.event_code);
  });

  it("rejects event creation without authentication", async function () {
    const event = createEventPayload();

    const { response, body } = await createEvent(event);

    expect(response.status).to.equal(401);
    expectResponseShape(body, false);
    await expectNoPersistedEvent(event.event_code);
  });

  it("rejects event creation with an invalid auth cookie", async function () {
    const event = createEventPayload();

    const { response, body } = await createEvent(event, "token=invalid.jwt.cookie");

    expect(response.status).to.equal(401);
    expectResponseShape(body, false);
    await expectNoPersistedEvent(event.event_code);
  });

  it("rejects a duplicate event_code without creating a second event", async function () {
    const { cookie } = await registerAndLoginUser();
    const firstEvent = createEventPayload();
    const firstResponse = await createEvent(firstEvent, cookie);
    expect(firstResponse.response.status).to.equal(201);

    const duplicateEvent = createEventPayload({
      event_code: firstEvent.event_code,
      name: `${firstEvent.name} Duplicate`,
    });

    const { response, body } = await createEvent(duplicateEvent, cookie);

    expect(response.status).to.equal(409);
    expectResponseShape(body, false);

    const result = await pool.query("SELECT name FROM events WHERE event_code = $1", [
      firstEvent.event_code,
    ]);
    expect(result.rows).to.deep.equal([{ name: firstEvent.name }]);
  });

  for (const field of [
    "event_code",
    "name",
    "venue",
    "starts_at",
    "ticket_price",
    "total_seats",
    "seats_available",
  ]) {
    it(`rejects event creation when required field '${field}' is missing`, async function () {
      const { cookie } = await registerAndLoginUser();
      const event = createEventPayload();
      const requestBody = { ...event };
      delete requestBody[field];

      const { response, body } = await createEvent(requestBody, cookie);

      expect(response.status).to.equal(400);
      expectResponseShape(body, false);
      await expectNoPersistedEvent(event.event_code);
    });
  }

  for (const field of ["event_code", "name", "venue"]) {
    it(`rejects event creation when '${field}' is empty or whitespace`, async function () {
      const { cookie } = await registerAndLoginUser();
      const event = createEventPayload({ [field]: "   " });

      const { response, body } = await createEvent(event, cookie);

      expect(response.status).to.equal(400);
      expectResponseShape(body, false);
      if (field !== "event_code") {
        await expectNoPersistedEvent(event.event_code);
      }
    });
  }

  it("rejects ticket_price when provided as a non-numeric string", async function () {
    const { cookie } = await registerAndLoginUser();
    const event = createEventPayload({ ticket_price: "free" });

    const { response, body } = await createEvent(event, cookie);

    expect(response.status).to.equal(400);
    expectResponseShape(body, false);
    await expectNoPersistedEvent(event.event_code);
  });

  it("rejects negative ticket_price", async function () {
    const { cookie } = await registerAndLoginUser();
    const event = createEventPayload({ ticket_price: -10 });

    const { response, body } = await createEvent(event, cookie);

    expect(response.status).to.equal(400);
    expectResponseShape(body, false);
    await expectNoPersistedEvent(event.event_code);
  });

  for (const invalidTotalSeats of [0, -5, 10.5, "ten"]) {
    it(`rejects invalid total_seats (${JSON.stringify(invalidTotalSeats)})`, async function () {
      const { cookie } = await registerAndLoginUser();
      const event = createEventPayload({
        total_seats: invalidTotalSeats,
        seats_available: 0,
      });

      const { response, body } = await createEvent(event, cookie);

      expect(response.status).to.equal(400);
      expectResponseShape(body, false);
      await expectNoPersistedEvent(event.event_code);
    });
  }

  for (const invalidAvailableSeats of [-1, 10.5, "five"]) {
    it(`rejects invalid seats_available (${JSON.stringify(invalidAvailableSeats)})`, async function () {
      const { cookie } = await registerAndLoginUser();
      const event = createEventPayload({
        total_seats: 50,
        seats_available: invalidAvailableSeats,
      });

      const { response, body } = await createEvent(event, cookie);

      expect(response.status).to.equal(400);
      expectResponseShape(body, false);
      await expectNoPersistedEvent(event.event_code);
    });
  }

  it("rejects an invalid starts_at date string", async function () {
    const { cookie } = await registerAndLoginUser();
    const event = createEventPayload({ starts_at: "not-a-valid-date" });

    const { response, body } = await createEvent(event, cookie);

    expect(response.status).to.equal(400);
    expectResponseShape(body, false);
    await expectNoPersistedEvent(event.event_code);
  });

  it("rejects an invalid ends_at date string", async function () {
    const { cookie } = await registerAndLoginUser();
    const event = createEventPayload({ ends_at: "invalid-date-string" });

    const { response, body } = await createEvent(event, cookie);

    expect(response.status).to.equal(400);
    expectResponseShape(body, false);
    await expectNoPersistedEvent(event.event_code);
  });

  it("rejects when ends_at is equal to or earlier than starts_at", async function () {
    const { cookie } = await registerAndLoginUser();

    const sameTimeEvent = createEventPayload({
      starts_at: "2027-06-15T18:00:00.000Z",
      ends_at: "2027-06-15T18:00:00.000Z",
    });
    const sameRes = await createEvent(sameTimeEvent, cookie);
    expect(sameRes.response.status).to.equal(400);
    expectResponseShape(sameRes.body, false);
    await expectNoPersistedEvent(sameTimeEvent.event_code);

    const earlierEndEvent = createEventPayload({
      starts_at: "2027-06-15T18:00:00.000Z",
      ends_at: "2027-06-15T17:00:00.000Z",
    });
    const earlierRes = await createEvent(earlierEndEvent, cookie);
    expect(earlierRes.response.status).to.equal(400);
    expectResponseShape(earlierRes.body, false);
    await expectNoPersistedEvent(earlierEndEvent.event_code);
  });

  it("rejects ticket_price exceeding DECIMAL(10, 2) precision", async function () {
    const { cookie } = await registerAndLoginUser();
    const event = createEventPayload({ ticket_price: 100000000 });

    const { response, body } = await createEvent(event, cookie);

    expect(response.status).to.equal(400);
    expectResponseShape(body, false);
    await expectNoPersistedEvent(event.event_code);
  });

  it("rejects total_seats and seats_available exceeding 32-bit INTEGER max", async function () {
    const { cookie } = await registerAndLoginUser();
    const event = createEventPayload({
      total_seats: 2147483648,
      seats_available: 2147483648,
    });

    const { response, body } = await createEvent(event, cookie);

    expect(response.status).to.equal(400);
    expectResponseShape(body, false);
    await expectNoPersistedEvent(event.event_code);
  });

  it("rejects string fields exceeding column length limits (event_code > 50, name > 200, venue > 200)", async function () {
    const { cookie } = await registerAndLoginUser();

    const longCodeEvent = createEventPayload({ event_code: "E".repeat(51) });
    const codeRes = await createEvent(longCodeEvent, cookie);
    expect(codeRes.response.status).to.equal(400);
    expectResponseShape(codeRes.body, false);
    await expectNoPersistedEvent(longCodeEvent.event_code);

    const longNameEvent = createEventPayload({ name: "N".repeat(201) });
    const nameRes = await createEvent(longNameEvent, cookie);
    expect(nameRes.response.status).to.equal(400);
    expectResponseShape(nameRes.body, false);
    await expectNoPersistedEvent(longNameEvent.event_code);

    const longVenueEvent = createEventPayload({ venue: "V".repeat(201) });
    const venueRes = await createEvent(longVenueEvent, cookie);
    expect(venueRes.response.status).to.equal(400);
    expectResponseShape(venueRes.body, false);
    await expectNoPersistedEvent(longVenueEvent.event_code);
  });

  it("rejects event creation when authenticated user is not an admin", async function () {
    const { cookie } = await registerAndLoginUser({ asAdmin: false });
    const event = createEventPayload();

    const { response, body } = await createEvent(event, cookie);

    expect(response.status).to.equal(403);
    expectResponseShape(body, false);
    await expectNoPersistedEvent(event.event_code);
  });
});
