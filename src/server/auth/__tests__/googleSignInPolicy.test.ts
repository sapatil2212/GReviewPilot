import { test } from "node:test";
import assert from "node:assert/strict";

import {
  GOOGLE_SIGNIN_SCOPE,
  authErrorRedirect,
  decideExistingUser,
  validateGoogleClaims,
  type ExistingUserFacts,
} from "../googleSignInPolicy";

const CLIENT_ID = "test-client.apps.googleusercontent.com";
const NOW = 1_800_000_000;

const goodClaims = () => ({
  iss: "https://accounts.google.com",
  aud: CLIENT_ID,
  exp: NOW + 3600,
  sub: "1234567890",
  email: "Owner@Example.com",
  email_verified: true,
});

const validate = (c: Parameters<typeof validateGoogleClaims>[0]) =>
  validateGoogleClaims(c, { clientId: CLIENT_ID, nowSeconds: NOW });

test("sign-in scope is limited to openid, email and profile", () => {
  assert.deepEqual(GOOGLE_SIGNIN_SCOPE.split(" ").sort(), ["email", "openid", "profile"]);
  assert.ok(!GOOGLE_SIGNIN_SCOPE.includes("business.manage"));
});

test("accepts valid claims and lower-cases the email", () => {
  const r = validate(goodClaims());
  assert.deepEqual(r, { ok: true, sub: "1234567890", email: "owner@example.com" });
});

test("accepts the bare accounts.google.com issuer and an audience array", () => {
  const r = validate({ ...goodClaims(), iss: "accounts.google.com", aud: ["other", CLIENT_ID] });
  assert.equal(r.ok, true);
});

test("rejects a wrong issuer", () => {
  const r = validate({ ...goodClaims(), iss: "https://evil.example.com" });
  assert.deepEqual(r, { ok: false, error: "AccessDenied" });
});

test("rejects a token minted for another client (audience)", () => {
  const r = validate({ ...goodClaims(), aud: "someone-else" });
  assert.deepEqual(r, { ok: false, error: "AccessDenied" });
});

test("rejects expired tokens", () => {
  assert.equal(validate({ ...goodClaims(), exp: NOW - 1 }).ok, false);
  assert.equal(validate({ ...goodClaims(), exp: NOW }).ok, false);
  assert.equal(validate({ ...goodClaims(), exp: undefined }).ok, false);
});

test("rejects an unverified email", () => {
  for (const v of [false, undefined, "false", 1, null]) {
    const r = validate({ ...goodClaims(), email_verified: v });
    assert.deepEqual(r, { ok: false, error: "EmailNotVerified" }, `email_verified=${String(v)}`);
  }
  assert.equal(validate({ ...goodClaims(), email_verified: "true" }).ok, true);
});

test("rejects missing sub, missing email and missing claims", () => {
  assert.equal(validate({ ...goodClaims(), sub: undefined }).ok, false);
  assert.equal(validate({ ...goodClaims(), email: undefined }).ok, false);
  assert.equal(validate({ ...goodClaims(), email: "not-an-email" }).ok, false);
  assert.equal(validate(undefined).ok, false);
  assert.equal(validate(null).ok, false);
});

test("fails closed when no client id is configured", () => {
  assert.equal(validateGoogleClaims(goodClaims(), { clientId: "", nowSeconds: NOW }).ok, false);
});

const facts = (over: Partial<ExistingUserFacts> = {}): ExistingUserFacts => ({
  userBlocked: false,
  tenantUsable: true,
  hasPasswordHash: false,
  linkedGoogleSub: "1234567890",
  incomingGoogleSub: "1234567890",
  ...over,
});

test("existing user with the same linked Google identity signs in", () => {
  assert.deepEqual(decideExistingUser(facts()), { allow: true });
});

test("existing user with both a password and a linked Google identity signs in", () => {
  assert.deepEqual(decideExistingUser(facts({ hasPasswordHash: true })), { allow: true });
});

test("password account with no linked Google identity is refused (no takeover by email)", () => {
  const r = decideExistingUser(facts({ hasPasswordHash: true, linkedGoogleSub: null }));
  assert.deepEqual(r, { allow: false, error: "OAuthAccountNotLinked" });
});

test("a different Google identity on an already-linked account is refused", () => {
  const r = decideExistingUser(facts({ incomingGoogleSub: "999" }));
  assert.deepEqual(r, { allow: false, error: "GoogleAccountMismatch" });
  // Also when the account has a password.
  const r2 = decideExistingUser(facts({ incomingGoogleSub: "999", hasPasswordHash: true }));
  assert.deepEqual(r2, { allow: false, error: "GoogleAccountMismatch" });
});

test("passwordless account with no link yet (first Google link) is allowed", () => {
  assert.deepEqual(decideExistingUser(facts({ linkedGoogleSub: null })), { allow: true });
});

test("blocked users and unusable workspaces are refused before any linking logic", () => {
  assert.deepEqual(decideExistingUser(facts({ userBlocked: true })), {
    allow: false,
    error: "AccessDenied",
  });
  assert.deepEqual(decideExistingUser(facts({ tenantUsable: false })), {
    allow: false,
    error: "AccessDenied",
  });
});

test("error redirects stay on /auth and are URL-encoded", () => {
  assert.equal(authErrorRedirect("EmailNotVerified"), "/auth?error=EmailNotVerified");
  assert.equal(authErrorRedirect("a&b"), "/auth?error=a%26b");
});
