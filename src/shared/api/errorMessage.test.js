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
