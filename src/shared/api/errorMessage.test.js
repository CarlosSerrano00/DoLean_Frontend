import assert from "node:assert/strict";
import test from "node:test";
import { getErrorMessage } from "./errorMessage.js";

test("API error envelope message is surfaced to the user", () => {
  assert.equal(getErrorMessage({ error: { message: "Credenciales inválidas" } }, 401), "Credenciales inválidas");
});

test("common authentication and validation statuses have friendly fallbacks", () => {
  assert.equal(getErrorMessage({}, 401), "El correo o la contraseña son incorrectos.");
  assert.equal(getErrorMessage({}, 409), "Ya existe una cuenta con ese correo.");
  assert.equal(getErrorMessage({}, 422), "Revisa los datos ingresados e inténtalo nuevamente.");
});

import { formatWait, getErrorCode, parseRetryAfter } from "./errorMessage.js";

test("error code comes from the body, then X-Error-Code, then http_<status>", () => {
  const headers = new Headers({ "X-Error-Code": "account_locked" });
  assert.equal(getErrorCode({ error: { code: "email_not_verified" } }, { status: 403, headers }), "email_not_verified");
  assert.equal(getErrorCode("texto", { status: 429, headers }), "account_locked");
  assert.equal(getErrorCode({}, { status: 404, headers: new Headers() }), "http_404");
});

test("Retry-After accepts seconds and HTTP dates", () => {
  assert.equal(parseRetryAfter("720"), 720);
  assert.equal(parseRetryAfter(null), null);
  assert.equal(parseRetryAfter(new Date(10_000 + 90_000).toUTCString(), 10_000), 90);
  assert.equal(formatWait(45), "45 s");
  assert.equal(formatWait(720), "12 min");
  assert.equal(formatWait(3900), "1 h 5 min");
});
