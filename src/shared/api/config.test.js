import test from "node:test";
import assert from "node:assert/strict";
import { normalizeApiBaseUrl } from "./config.js";

test("normalizeApiBaseUrl elimina barras finales y el prefijo /api/v1", () => {
  const expected = "https://dolean-api.onrender.com";
  for (const value of [
    "https://dolean-api.onrender.com",
    "https://dolean-api.onrender.com/",
    "https://dolean-api.onrender.com/api/v1",
    "https://dolean-api.onrender.com/api/v1/",
    "https://dolean-api.onrender.com/api/v1/api/v1"
  ]) {
    assert.equal(normalizeApiBaseUrl(value), expected);
  }
  assert.equal(normalizeApiBaseUrl(""), "");
});
