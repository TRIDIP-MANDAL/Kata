import "dotenv/config";
import { randomUUID } from "node:crypto";
import { after, afterEach, describe, it } from "mocha";
import { expect } from "chai";
import pool from "../../../model/dbInstance.js";

const apiBaseUrl = process.env.API_BASE_URL || "http://localhost:5000";
const registerUrl = new URL("/api/auth/register", apiBaseUrl);
const loginUrl = new URL("/api/auth/login", apiBaseUrl);
const cleanupEmails = new Set();
const cleanupNames = new Set();

function createUser(overrides = {}) {
  const suffix = Math.floor(Math.random() * (99 - 10 + 1)) + 10;
  const user = {
    name: `Login Test ${suffix}`,
    email: `login-${suffix}@example.test`,
    password: `Test-${suffix}`,
    role: "user",
    ...overrides,
  };

  cleanupEmails.add(user.email);
  cleanupNames.add(user.name);
  return user;
}

async function registerUser(user) {
  const response = await fetch(registerUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(user),
  });

  const body = await response.json();
  expect(response.status).to.equal(201);
  return { response, body };
}

async function registerAdmin(overrides = {}) {
  const admin = createUser({ ...overrides, role: "user" });
  await registerUser(admin);
  await pool.query("UPDATE users SET role = 'admin' WHERE email = $1", [admin.email]);
  return { ...admin, role: "admin" };
}

async function login(credentials, headers = {}) {
  const response = await fetch(loginUrl, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      ...headers,
    },
    body: JSON.stringify(credentials),
  });

  return { response, body: await response.json() };
}

function expectResponseShape(body, success) {
  if (success) {
    expect(body).to.have.all.keys("success", "message", "user");
    expect(body.user).to.have.all.keys("id", "name", "email", "role");
  } else {
    expect(body).to.have.all.keys("success", "message");
    expect(body.message).not.to.be.empty;
  }
  expect(body.success).to.equal(success);
  expect(body.message).to.be.a("string");
}

function expectAuthCookie(response) {
  const setCookie = response.headers.get("set-cookie");
  expect(setCookie).to.be.a("string").and.not.be.empty;
  return setCookie.split(";")[0];
}

describe("POST /api/auth/login", function () {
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

  it("logs in a registered user and saves the token in a cookie", async function () {
    const user = createUser();
    await registerUser(user);

    const { response, body } = await login({
      email: user.email,
      password: user.password,
    });

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    expectAuthCookie(response);
  });

  it("logs in a registered admin and saves the token in a cookie", async function () {
    const admin = await registerAdmin();

    const { response, body } = await login({
      email: admin.email,
      password: admin.password,
    });

    expect(response.status).to.equal(200);
    expectResponseShape(body, true);
    expectAuthCookie(response);
  });

  for (const field of ["email", "password"]) {
    it(`rejects a login request without ${field}`, async function () {
      const user = createUser();
      const requestBody = {
        email: user.email,
        password: user.password,
      };
      delete requestBody[field];

      const { response, body } = await login(requestBody);

      expect(response.status).to.equal(400);
      expectResponseShape(body, false);
      expect(response.headers.get("set-cookie")).to.equal(null);
    });
  }

  it("rejects a very long password (200 characters) with 400", async function () {
    const user = createUser();
    await registerUser(user);

    const { response, body } = await login({
      email: user.email,
      password: "a".repeat(200),
    });

    expect(response.status).to.equal(400);
    expectResponseShape(body, false);
    expect(response.headers.get("set-cookie")).to.equal(null);
  });

  it("rejects an unregistered email with 404", async function () {
    const unregistered = createUser();

    const { response, body } = await login({
      email: unregistered.email,
      password: unregistered.password,
    });

    expect(response.status).to.equal(404);
    expectResponseShape(body, false);
    expect(response.headers.get("set-cookie")).to.equal(null);
  });

  it("rejects a registered email with a wrong password with 401", async function () {
    const user = createUser();
    await registerUser(user);

    const { response, body } = await login({
      email: user.email,
      password: `${user.password}-wrong`,
    });

    expect(response.status).to.equal(401);
    expectResponseShape(body, false);
    expect(response.headers.get("set-cookie")).to.equal(null);
  });

  it("rejects a second login attempt when the same user is already logged in", async function () {
    const user = createUser();
    await registerUser(user);

    const firstLogin = await login({
      email: user.email,
      password: user.password,
    });
    expect(firstLogin.response.status).to.equal(200);
    const cookie = expectAuthCookie(firstLogin.response);

    const secondLogin = await login(
      {
        email: user.email,
        password: user.password,
      },
      { Cookie: cookie },
    );

    expect([400, 409]).to.include(secondLogin.response.status);
    expectResponseShape(secondLogin.body, false);
  });
});
