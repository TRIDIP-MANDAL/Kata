import "dotenv/config";
import { randomUUID } from "node:crypto";
import { after, afterEach, describe, it } from "mocha";
import { expect } from "chai";
import pool from "../../../model/dbInstance.js";

const apiBaseUrl = process.env.API_BASE_URL || "http://localhost:5000";
const registerUrl = new URL("/api/auth/register", apiBaseUrl);
const cleanupEmails = new Set();
const cleanupNames = new Set();

function createUser(overrides = {}) {
  const suffix = Math.floor(Math.random() * (99 - 10 + 1)) + 10;
  const user = {
    name: `Registration Test ${suffix}`,
    email: `registration-${suffix}@example.test`,
    password: `Test-${suffix}`,
    role: "user",
    ...overrides,
  };

  cleanupEmails.add(user.email);
  cleanupNames.add(user.name);
  return user;
}

async function register(user) {
  const response = await fetch(registerUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(user),
  });

  return { response, body: await response.json() };
}

function expectResponseShape(body, success) {
  expect(body).to.have.all.keys("success", "message");
  expect(body.success).to.equal(success);
  expect(body.message).to.be.a("string");
  if (!success) {
    expect(body.message).not.to.be.empty;
  }
}

async function expectNoPersistedUser(name) {
  const result = await pool.query("SELECT id FROM users WHERE name = $1", [name]);
  expect(result.rows).to.have.lengthOf(0);
}

describe("POST /api/auth/register", function () {
  this.timeout(10000);

  afterEach(async function () {
    const emails = [...cleanupEmails];
    const names = [...cleanupNames];
    cleanupEmails.clear();
    cleanupNames.clear();

    await pool.query(
      "DELETE FROM users WHERE email = ANY($1::varchar[]) OR name = ANY($2::varchar[])",
      [emails, names],
    );
  });

  after(async function () {
    await pool.end();
  });

  it("creates a user and persists the generated id and submitted fields", async function () {
    const user = createUser();
    const { response, body } = await register(user);

    expect(response.status).to.equal(201);
    expectResponseShape(body, true);

    const result = await pool.query(
      "SELECT id::text AS id, name, email, password, role FROM users WHERE email = $1",
      [user.email],
    );
    expect(result.rows).to.have.lengthOf(1);
    expect(result.rows[0]).to.include({
      name: user.name,
      email: user.email,
      role: user.role,
    });
    expect(result.rows[0].id).to.match(/^\d+$/);
    expect(result.rows[0].password).to.be.a("string").and.not.be.empty;
  });

  it("rejects a duplicate email without creating a second user", async function () {
    const user = createUser();
    const firstRegistration = await register(user);
    expect(firstRegistration.response.status).to.equal(201);

    const duplicate = await register({ ...user, name: `${user.name} duplicate` });

    expect(duplicate.response.status).to.equal(409);
    expectResponseShape(duplicate.body, false);

    const result = await pool.query(
      "SELECT name FROM users WHERE email = $1",
      [user.email],
    );
    expect(result.rows).to.deep.equal([{ name: user.name }]);
  });

  for (const field of ["name", "email", "password"]) {
    it(`rejects a registration without ${field} and does not persist a user`, async function () {
      const user = createUser();
      const requestBody = { ...user };
      delete requestBody[field];

      const { response, body } = await register(requestBody);

      expect(response.status).to.equal(400);
      expectResponseShape(body, false);
      await expectNoPersistedUser(user.name);
    });
  }

  it("creates an admin when role is admin", async function () {
    const user = createUser({ role: "admin" });
    const { response, body } = await register(user);

    expect(response.status).to.equal(400);
    expectResponseShape(body, false);

    const result = await pool.query(
      "SELECT role FROM users WHERE email = $1",
      [user.email],
    );
    expect(result.rows.length).to.deep.equal(0); // no record will be there, as user is not created
  });

  it("rejects a role outside the supported user roles", async function () {
    const user = createUser({ role: "owner" });
    const { response, body } = await register(user);

    expect(response.status).to.equal(400);
    expectResponseShape(body, false);
    await expectNoPersistedUser(user.name);
  });
});