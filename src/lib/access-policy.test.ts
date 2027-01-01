import test from "node:test";
import assert from "node:assert/strict";
import { allowAuthEndpoint } from "./access-policy.ts";
test("production denies public signup, preserving normal sign-in and session", () => {
  assert.equal(allowAuthEndpoint("POST", "/api/auth/sign-up/email", false), false);
  assert.equal(allowAuthEndpoint("POST", "/api/auth/sign-up/email/", false), false);
  assert.equal(allowAuthEndpoint("POST", "/api/auth/sign-in/email", false), true);
  assert.equal(allowAuthEndpoint("GET", "/api/auth/get-session", false), true);
});
test("demo exposes only get-session and sign-out", () => {
  assert.equal(allowAuthEndpoint("GET", "/api/auth/get-session", true), true);
  assert.equal(allowAuthEndpoint("POST", "/api/auth/sign-out", true), true);
  assert.equal(allowAuthEndpoint("POST", "/api/auth/sign-up/email", true), false);
  assert.equal(allowAuthEndpoint("POST", "/api/auth/change-password", true), false);
  assert.equal(allowAuthEndpoint("POST", "/api/auth/sign-in/email", true), false);
});
