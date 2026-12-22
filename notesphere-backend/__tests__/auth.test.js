import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import jwt from "jsonwebtoken";
import { startTestServer } from "./testServer.js";

const user = { name: "Asha Test", email: "asha@example.com", password: "correct-password" };

let server;
let request;

before(async () => {
  server = await startTestServer();
  ({ request } = server);
  const signup = await request("POST", "/api/auth/createuser", { body: user });
  assert.equal(signup.status, 201);
});

after(() => server?.stop());

const login = (body, options) =>
  request("POST", "/api/auth/login", { body, ...options });

test("signing up returns a token that works straight away", async () => {
  const signup = await request("POST", "/api/auth/createuser", {
    body: { name: "New User", email: "new@example.com", password: "secret123" },
  });
  assert.equal(signup.status, 201);
  assert.equal(signup.body.success, true);

  const profile = await request("GET", "/api/auth/profile", {
    token: signup.body.authenticate,
  });
  assert.equal(profile.status, 200);
  assert.equal(profile.body.user.email, "new@example.com");
  assert.equal(profile.body.user.password, undefined);
});

test("signing up with an email already in use is rejected", async () => {
  const res = await request("POST", "/api/auth/createuser", { body: user });
  assert.equal(res.status, 400);
  assert.equal(res.body.success, false);
  assert.equal(res.body.authenticate, undefined);
});

test("signing up with invalid details reports each bad field", async () => {
  const res = await request("POST", "/api/auth/createuser", {
    body: { name: "ab", email: "not-an-email", password: "12345" },
  });
  assert.equal(res.status, 400);
  assert.deepEqual(
    res.body.errors.map((error) => error.path).sort(),
    ["email", "name", "password"]
  );
});

test("signing in with the right password returns a working token", async () => {
  const res = await login({ email: user.email, password: user.password });
  assert.equal(res.status, 200);
  assert.equal(res.body.success, true);
  assert.equal(res.body.name, user.name);
  assert.equal(res.body.isVerified, false);

  const profile = await request("GET", "/api/auth/profile", {
    token: res.body.authenticate,
  });
  assert.equal(profile.status, 200);
  assert.equal(profile.body.user.email, user.email);
});

test("a wrong password and an unknown email get the same rejection", async () => {
  const wrongPassword = await login({ email: user.email, password: "wrong-password" });
  const unknownEmail = await login({ email: "nobody@example.com", password: user.password });

  assert.equal(wrongPassword.status, 400);
  assert.equal(wrongPassword.body.authenticate, undefined);
  assert.deepEqual(unknownEmail, wrongPassword);
});

test("signing in without a valid email or a password is rejected", async () => {
  assert.equal((await login({ email: "not-an-email", password: "x" })).status, 400);
  assert.equal((await login({ email: user.email })).status, 400);
});

test("protected routes reject missing, malformed and forged tokens", async () => {
  const { body } = await login({ email: user.email, password: user.password });
  const { user: claims } = jwt.decode(body.authenticate);
  const forged = jwt.sign({ user: claims }, "a-different-secret-that-is-also-long-enough");

  for (const token of [undefined, "not-a-token", forged]) {
    const res = await request("GET", "/api/auth/profile", { token });
    assert.equal(res.status, 401);
  }
});

test("changing the password invalidates earlier tokens and the old password", async () => {
  const account = { name: "Changer", email: "changer@example.com", password: "old-password" };
  const signup = await request("POST", "/api/auth/createuser", { body: account });
  const oldToken = signup.body.authenticate;

  const change = await request("PUT", "/api/auth/changepassword", {
    token: oldToken,
    body: { currentPassword: "old-password", newPassword: "new-password" },
  });
  assert.equal(change.status, 200);

  const profileStatus = async (token) =>
    (await request("GET", "/api/auth/profile", { token })).status;
  assert.equal(await profileStatus(oldToken), 401);
  assert.equal(await profileStatus(change.body.authenticate), 200);

  assert.equal((await login({ email: account.email, password: "old-password" })).status, 400);
  assert.equal((await login({ email: account.email, password: "new-password" })).status, 200);
});

test("the eleventh sign-in attempt from one address is rate limited", async () => {
  const attempt = () =>
    login({ email: user.email, password: "wrong-password" }, { ip: "203.0.113.7" });

  for (let i = 0; i < 10; i += 1) {
    assert.equal((await attempt()).status, 400);
  }
  assert.equal((await attempt()).status, 429);
});
