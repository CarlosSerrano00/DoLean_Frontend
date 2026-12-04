import test from "node:test";
import assert from "node:assert/strict";
import { validatePasswordChange, validatePasswordReset } from "./authentication.js";

const token = "x".repeat(43);

test("validatePasswordReset exige token válido y contraseñas coincidentes", () => {
  assert.match(validatePasswordReset({ token: "corto", password: "Segura123!", confirm: "Segura123!" }), /enlace/);
  assert.match(validatePasswordReset({ token, password: "corta", confirm: "corta" }), /8 caracteres/);
  assert.match(validatePasswordReset({ token, password: "Segura123!", confirm: "Otra1234!" }), /no coinciden/);
  assert.equal(validatePasswordReset({ token, password: "Segura123!", confirm: "Segura123!" }), "");
});

test("validatePasswordChange rechaza repetir la contraseña actual", () => {
  assert.match(validatePasswordChange({ currentPassword: "", newPassword: "Nueva1234!", confirm: "Nueva1234!" }), /actual/);
  assert.match(validatePasswordChange({ currentPassword: "Nueva1234!", newPassword: "Nueva1234!", confirm: "Nueva1234!" }), /distinta/);
  assert.equal(validatePasswordChange({ currentPassword: "Vieja1234!", newPassword: "Nueva1234!", confirm: "Nueva1234!" }), "");
});

import { normalizeCode, validateCode } from "./authentication.js";

test("recuperación por código: correo válido y 6 dígitos, sin token", () => {
  const base = { password: "Segura123!", confirm: "Segura123!" };
  assert.equal(validatePasswordReset({ ...base, email: "a@b.co", code: "123456" }), "");
  assert.match(validatePasswordReset({ ...base, email: "no-es-correo", code: "123456" }), /correo/);
  assert.match(validatePasswordReset({ ...base, email: "a@b.co", code: "12a4" }), /6 dígitos/);
});

test("normalizeCode deja solo 6 dígitos", () => {
  assert.equal(normalizeCode(" 12-34 56 7"), "123456");
  assert.equal(validateCode("123456"), "");
  assert.notEqual(validateCode("12345"), "");
});
