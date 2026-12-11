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

function createUser(overrides = {}) {
  const suffix = randomUUID().slice(0, 8);
  const user = {
    name: `SearchEvents Test ${suffix}`,
    email: `search-events-${suffix}@example.test`,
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
    event_code: `SRCH-${suffix}`,
    name: `Searchable Event ${suffix}`,
    description: "An integration test event for search",
    category: "concert",
    venue: "Main Auditorium",
    starts_at: startsAt.toISOString(),
    ends_at: endsAt.toISOString(),
    ticket_price: 500,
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

async function searchEvents(params = {}, cookie = null) {
  const url = new URL(searchEventsUrl);
  if (typeof params === "string") {
    url.search = params;
  } else {
    for (const [key, value] of Object.entries(params)) {
      if (value !== undefined && value !== null) {
        url.searchParams.set(key, String(value));
      }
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

function expectResponseShape(body, success) {
  expect(body).to.include.keys("success", "message");
  expect(body.success).to.equal(success);
  expect(body.message).to.be.a("string");
  if (!success) {
    expect(body.message).not.to.be.empty;
  }
}

describe("GET /api/events/search", function () {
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

  it("1. returns 401 when no token, expired token, or wrong-secret token is provided", async function () {
    const noTokenRes = await searchEvents();
    expect(noTokenRes.response.status).to.equal(401);
    expectResponseShape(noTokenRes.body, false);

    const expiredToken = jwt.sign({ id: "1", role: "user" }, jwtSecret, {
      expiresIn: "-10s",
    });
    const expiredRes = await searchEvents({}, `${cookieKey}=${expiredToken}`);
    expect(expiredRes.response.status).to.equal(401);
    expectResponseShape(expiredRes.body, false);

    const wrongSecretToken = jwt.sign({ id: "1", role: "user" }, "wrong-secret-key", {
      expiresIn: "1h",
    });
    const wrongSecretRes = await searchEvents({}, `${cookieKey}=${wrongSecretToken}`);
    expect(wrongSecretRes.response.status).to.equal(401);
    expectResponseShape(wrongSecretRes.body, false);
  });

  it("2. ensures /api/events/search is not captured by /api/events/:id", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const eventPayload = createEventPayload();
    await createEvent(eventPayload, adminCookie);

    const { response, body } = await searchEvents({}, userCookie);

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    expect(body.data).to.be.an("array");
    expect(body.message.toLowerCase()).to.not.include("invalid id");

    const found = body.data.find((e) => e.eventCode === eventPayload.event_code);
    expect(found).to.exist;
  });

  it("3. filters by partial case-insensitive name (?name=ROC)", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const rockEvent = createEventPayload({ name: "Rock Concert Night" });
    const microEvent = createEventPayload({ name: "Microchip Summit" });
    const jazzEvent = createEventPayload({ name: "Jazz Evening" });

    await createEvent(rockEvent, adminCookie);
    await createEvent(microEvent, adminCookie);
    await createEvent(jazzEvent, adminCookie);

    const { response, body } = await searchEvents({ name: "ROC" }, userCookie);

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    expect(body.data).to.be.an("array");

    const returnedCodes = new Set(body.data.map((e) => e.eventCode));
    expect(returnedCodes.has(rockEvent.event_code)).to.equal(true);
    expect(returnedCodes.has(microEvent.event_code)).to.equal(true);
    expect(returnedCodes.has(jazzEvent.event_code)).to.equal(false);
  });

  it("4. filters by venue (?venue=netaji)", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const netajiIndoor = createEventPayload({ venue: "Netaji Indoor Stadium" });
    const netajiHall = createEventPayload({ venue: "Netaji Subhas Hall" });
    const edenGardens = createEventPayload({ venue: "Eden Gardens" });

    await createEvent(netajiIndoor, adminCookie);
    await createEvent(netajiHall, adminCookie);
    await createEvent(edenGardens, adminCookie);

    const { response, body } = await searchEvents({ venue: "netaji" }, userCookie);

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    expect(body.data).to.be.an("array");

    const returnedCodes = new Set(body.data.map((e) => e.eventCode));
    expect(returnedCodes.has(netajiIndoor.event_code)).to.equal(true);
    expect(returnedCodes.has(netajiHall.event_code)).to.equal(true);
    expect(returnedCodes.has(edenGardens.event_code)).to.equal(false);
  });

  it("5. filters by category (?category=concert)", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const concertEvent = createEventPayload({ category: "concert" });
    const conferenceEvent = createEventPayload({ category: "conference" });
    const sportsEvent = createEventPayload({ category: "sports" });

    await createEvent(concertEvent, adminCookie);
    await createEvent(conferenceEvent, adminCookie);
    await createEvent(sportsEvent, adminCookie);

    const { response, body } = await searchEvents({ category: "concert" }, userCookie);

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    expect(body.data).to.be.an("array");

    const returnedCodes = new Set(body.data.map((e) => e.eventCode));
    expect(returnedCodes.has(concertEvent.event_code)).to.equal(true);
    expect(returnedCodes.has(conferenceEvent.event_code)).to.equal(false);
    expect(returnedCodes.has(sportsEvent.event_code)).to.equal(false);
    for (const event of body.data) {
      expect(event.category).to.equal("concert");
    }
  });

  it("6. returns 400 with a clear message for an invalid category (party)", async function () {
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const { response, body } = await searchEvents({ category: "party" }, userCookie);

    expect(response.status).to.equal(400);
    expectResponseShape(body, false);
  });

  it("7. treats minPrice and maxPrice boundaries as inclusive", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const belowEvent = createEventPayload({ ticket_price: 499 });
    const exactEvent = createEventPayload({ ticket_price: 500 });
    const aboveEvent = createEventPayload({ ticket_price: 501 });

    await createEvent(belowEvent, adminCookie);
    await createEvent(exactEvent, adminCookie);
    await createEvent(aboveEvent, adminCookie);

    const { response, body } = await searchEvents(
      { minPrice: 500, maxPrice: 500 },
      userCookie,
    );

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    expect(body.data).to.be.an("array");

    const returnedCodes = new Set(body.data.map((e) => e.eventCode));
    expect(returnedCodes.has(exactEvent.event_code)).to.equal(true);
    expect(returnedCodes.has(belowEvent.event_code)).to.equal(false);
    expect(returnedCodes.has(aboveEvent.event_code)).to.equal(false);
  });

  it("8. includes events on the endDate when date-only startDate and endDate are provided", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const onEndDateEvening = createEventPayload({
      starts_at: "2027-01-31T20:00:00.000Z",
      ends_at: "2027-01-31T23:00:00.000Z",
    });
    const afterEndDate = createEventPayload({
      starts_at: "2027-02-01T10:00:00.000Z",
      ends_at: "2027-02-01T12:00:00.000Z",
    });

    await createEvent(onEndDateEvening, adminCookie);
    await createEvent(afterEndDate, adminCookie);

    const { response, body } = await searchEvents(
      { startDate: "2027-01-01", endDate: "2027-01-31" },
      userCookie,
    );

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    expect(body.data).to.be.an("array");

    const returnedCodes = new Set(body.data.map((e) => e.eventCode));
    expect(returnedCodes.has(onEndDateEvening.event_code)).to.equal(true);
    expect(returnedCodes.has(afterEndDate.event_code)).to.equal(false);
  });

  it("9. applies AND logic when combining filters (category=concert&minPrice=500&maxPrice=1500)", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const matchingConcert = createEventPayload({ category: "concert", ticket_price: 1000 });
    const expensiveConcert = createEventPayload({ category: "concert", ticket_price: 2000 });
    const cheapConcert = createEventPayload({ category: "concert", ticket_price: 300 });
    const matchingPriceConference = createEventPayload({
      category: "conference",
      ticket_price: 1000,
    });

    await createEvent(matchingConcert, adminCookie);
    await createEvent(expensiveConcert, adminCookie);
    await createEvent(cheapConcert, adminCookie);
    await createEvent(matchingPriceConference, adminCookie);

    const { response, body } = await searchEvents(
      { category: "concert", minPrice: 500, maxPrice: 1500 },
      userCookie,
    );

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    expect(body.data).to.be.an("array");

    const returnedCodes = new Set(body.data.map((e) => e.eventCode));
    expect(returnedCodes.has(matchingConcert.event_code)).to.equal(true);
    expect(returnedCodes.has(expensiveConcert.event_code)).to.equal(false);
    expect(returnedCodes.has(cheapConcert.event_code)).to.equal(false);
    expect(returnedCodes.has(matchingPriceConference.event_code)).to.equal(false);
  });

  it("10. returns 200 with [] when filters match nothing", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    await createEvent(createEventPayload({ name: "Existing Concert" }), adminCookie);

    const { response, body } = await searchEvents(
      { name: `NoMatch_${randomUUID()}` },
      userCookie,
    );

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    expect(body.data).to.deep.equal([]);
  });

  it("11. returns 400 with a clear message when minPrice > maxPrice or startDate > endDate", async function () {
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const priceRes = await searchEvents({ minPrice: 1500, maxPrice: 500 }, userCookie);
    expect(priceRes.response.status).to.equal(400);
    expectResponseShape(priceRes.body, false);

    const dateRes = await searchEvents(
      { startDate: "2027-06-20", endDate: "2027-06-10" },
      userCookie,
    );
    expect(dateRes.response.status).to.equal(400);
    expectResponseShape(dateRes.body, false);
  });

  it("12. returns 400 for invalid filter values (minPrice=abc, startDate=2027-13-45)", async function () {
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const invalidPriceRes = await searchEvents({ minPrice: "abc" }, userCookie);
    expect(invalidPriceRes.response.status).to.equal(400);
    expectResponseShape(invalidPriceRes.body, false);

    const invalidDateRes = await searchEvents({ startDate: "2027-13-45" }, userCookie);
    expect(invalidDateRes.response.status).to.equal(400);
    expectResponseShape(invalidDateRes.body, false);
  });

  it("13. never returns matching events in the past even when the date range includes them", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const tag = randomUUID().slice(0, 8);
    const pastStart = new Date(Date.now() - 2 * 24 * 60 * 60 * 1000);
    const futureStart = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000);

    const pastEvent = createEventPayload({
      name: `Past Match ${tag}`,
      starts_at: pastStart.toISOString(),
      ends_at: new Date(pastStart.getTime() + 2 * 60 * 60 * 1000).toISOString(),
    });
    const futureEvent = createEventPayload({
      name: `Future Match ${tag}`,
      starts_at: futureStart.toISOString(),
      ends_at: new Date(futureStart.getTime() + 2 * 60 * 60 * 1000).toISOString(),
    });

    await createEvent(pastEvent, adminCookie);
    await createEvent(futureEvent, adminCookie);

    const rangeStart = new Date(Date.now() - 5 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);
    const rangeEnd = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000)
      .toISOString()
      .slice(0, 10);

    const { response, body } = await searchEvents(
      { name: tag, startDate: rangeStart, endDate: rangeEnd },
      userCookie,
    );

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    const returnedCodes = new Set(body.data.map((e) => e.eventCode));
    expect(returnedCodes.has(pastEvent.event_code)).to.equal(false);
    expect(returnedCodes.has(futureEvent.event_code)).to.equal(true);
  });

  it("14. treats SQL wildcards and injection input (%, _, ' OR 1=1 --) as plain text without 500 or table damage", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const normalEvent = createEventPayload({ name: "Plain Acoustic Night" });
    await createEvent(normalEvent, adminCookie);

    for (const payload of ["%", "_", "' OR 1=1 --"]) {
      const { response, body } = await searchEvents({ name: payload }, userCookie);
      expect(response.status).to.equal(200);
      expectResponseShape(body, true);
      expect(body.data).to.be.an("array");

      const foundNormal = body.data.find((e) => e.eventCode === normalEvent.event_code);
      expect(foundNormal).to.be.undefined;
    }

    const dbCheck = await pool.query("SELECT id FROM events WHERE event_code = $1", [
      normalEvent.event_code,
    ]);
    expect(dbCheck.rows).to.have.lengthOf(1);
  });

  it("15. returns a sold-out matching event with seatsAvailable: 0", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const tag = randomUUID().slice(0, 8);
    const soldOutEvent = createEventPayload({
      name: `SoldOut Show ${tag}`,
      total_seats: 50,
      seats_available: 0,
    });
    await createEvent(soldOutEvent, adminCookie);

    const { response, body } = await searchEvents({ name: tag }, userCookie);

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    const found = body.data.find((e) => e.eventCode === soldOutEvent.event_code);
    expect(found).to.exist;
    expect(found.seatsAvailable).to.equal(0);
  });

  it("16. returns results sorted by startsAt ascending and reflects new events, seat updates, edits, and deletions", async function () {
    const { cookie: adminCookie } = await registerAndLoginUser({ asAdmin: true });
    const { cookie: userCookie } = await registerAndLoginUser({ asAdmin: false });

    const tag = randomUUID().slice(0, 8);
    const base = Date.now();

    const day3 = createEventPayload({
      name: `Freshness ${tag} Three`,
      starts_at: new Date(base + 3 * 24 * 60 * 60 * 1000).toISOString(),
      ends_at: new Date(base + 3 * 24 * 60 * 60 * 1000 + 3600000).toISOString(),
      seats_available: 80,
    });
    const day1 = createEventPayload({
      name: `Freshness ${tag} One`,
      starts_at: new Date(base + 1 * 24 * 60 * 60 * 1000).toISOString(),
      ends_at: new Date(base + 1 * 24 * 60 * 60 * 1000 + 3600000).toISOString(),
      seats_available: 60,
    });
    const day2 = createEventPayload({
      name: `Freshness ${tag} Two`,
      starts_at: new Date(base + 2 * 24 * 60 * 60 * 1000).toISOString(),
      ends_at: new Date(base + 2 * 24 * 60 * 60 * 1000 + 3600000).toISOString(),
      seats_available: 40,
    });

    await createEvent(day3, adminCookie);
    await createEvent(day1, adminCookie);
    await createEvent(day2, adminCookie);

    const initialRes = await searchEvents({ name: tag }, userCookie);
    expect(initialRes.response.status).to.equal(200);
    expectResponseShape(initialRes.body, true);
    expect(initialRes.body.data.map((e) => e.eventCode)).to.deep.equal([
      day1.event_code,
      day2.event_code,
      day3.event_code,
    ]);

    // Add a new event that falls between day1 and day2
    const day1Half = createEventPayload({
      name: `Freshness ${tag} OneHalf`,
      starts_at: new Date(base + 36 * 60 * 60 * 1000).toISOString(),
      ends_at: new Date(base + 36 * 60 * 60 * 1000 + 3600000).toISOString(),
    });
    await createEvent(day1Half, adminCookie);

    // Edit day1 seat count and venue, and delete day3
    await pool.query(
      "UPDATE events SET seats_available = $1, venue = $2 WHERE event_code = $3",
      [12, "Updated Arena", day1.event_code],
    );
    await pool.query("DELETE FROM events WHERE event_code = $1", [day3.event_code]);

    const updatedRes = await searchEvents({ name: tag }, userCookie);
    expect(updatedRes.response.status).to.equal(200);
    expectResponseShape(updatedRes.body, true);
    expect(updatedRes.body.data.map((e) => e.eventCode)).to.deep.equal([
      day1.event_code,
      day1Half.event_code,
      day2.event_code,
    ]);

    const updatedDay1 = updatedRes.body.data.find((e) => e.eventCode === day1.event_code);
    expect(updatedDay1.seatsAvailable).to.equal(12);
    expect(updatedDay1.venue).to.equal("Updated Arena");
  });
});
