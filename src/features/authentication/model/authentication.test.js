import assert from "node:assert/strict";
import test from "node:test";
import {
  createAuthenticatedSession,
  validateLoginCredentials,
  validateRegistration,
  validateRegistrationName
} from "./authentication.js";

test("login validation accepts a valid email and requires a password", () => {
  assert.equal(validateLoginCredentials("user@example.com", "x"), "");
  assert.notEqual(validateLoginCredentials("invalid-email", "secret123"), "");
  assert.notEqual(validateLoginCredentials("user@example.com", ""), "");
});

test("registration validation matches backend password constraints", () => {
  assert.match(validateRegistration({ password: "short", confirm: "short", accepted: true }), /8 caracteres/);
  assert.match(validateRegistration({ password: "a".repeat(129), confirm: "a".repeat(129), accepted: true }), /128 caracteres/);
  assert.match(validateRegistration({ password: "secret123", confirm: "different", accepted: true }), /no coinciden/);
  assert.match(validateRegistration({ password: "secret123", confirm: "secret123", accepted: false }), /aceptar/);
  assert.equal(validateRegistration({ password: "secret123", confirm: "secret123", accepted: true }), "");
});

test("registration name is required and trimmed by the session factory", () => {
  assert.match(validateRegistrationName("  "), /nombre/);

  const session = createAuthenticatedSession({
    email: "user@example.com",
    name: "  Carlos Serrano ",
    tokens: { access_token: "access", refresh_token: "refresh", expires_in: 900 }
  });

  assert.equal(session.user.name, "Carlos Serrano");
  assert.equal(session.user.email, "user@example.com");
  assert.equal(session.accessToken, "access");
  assert.equal(session.refreshToken, "refresh");
  assert.ok(session.expiresAt > Date.now());
});

test("login session derives its display name from the email when none is provided", () => {
  const session = createAuthenticatedSession({
    email: "carlos.serrano@example.com",
    tokens: { access_token: "access", refresh_token: "refresh", expires_in: 900 }
  });

  assert.equal(session.user.name, "carlos serrano");
});
