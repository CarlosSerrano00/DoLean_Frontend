import { request } from "../../../shared/api/httpClient";

const AUTH_PATH = "api/v1/auth";

const cleanEmail = (email) => String(email || "").trim().toLowerCase();

/** POST /auth/register → 201 { id, email, verification_required, message } */
export function registerAccount({ email, password, displayName }) {
  const body = { email: cleanEmail(email), password };
  const name = String(displayName || "").trim();
  if (name) body.display_name = name.slice(0, 100);
  return request(`${AUTH_PATH}/register`, {
    method: "POST",
    timeoutMs: 70_000,
    body: JSON.stringify(body)
  });
}

/** POST /auth/verify-email con { email, code } o { token } → tokens (sesión iniciada). */
export function verifyEmail({ email, code, token }) {
  const body = token
    ? { token: String(token).trim() }
    : { email: cleanEmail(email), code: String(code || "").replace(/\D/g, "") };
  return request(`${AUTH_PATH}/verify-email`, { method: "POST", body: JSON.stringify(body) });
}

/** POST /auth/resend-verification → 202 genérico (máximo uno por minuto). */
export function resendVerification(email) {
  return request(`${AUTH_PATH}/resend-verification`, {
    method: "POST",
    body: JSON.stringify({ email: cleanEmail(email) })
  });
}

/** POST /auth/verify-reset-code → { valid: true } · 400 invalid_code. No consume el código. */
export function verifyResetCode({ email, code }) {
  return request(`${AUTH_PATH}/verify-reset-code`, {
    method: "POST",
    body: JSON.stringify({ email: cleanEmail(email), code: String(code || "").replace(/\D/g, "") })
  });
}

/** POST /auth/logout-all (Bearer) → 204: cierra todas las sesiones. */
export function logoutAllSessions(accessToken) {
  return request(`${AUTH_PATH}/logout-all`, { method: "POST", accessToken });
}

export function loginAccount({ email, password }) {
  return request(`${AUTH_PATH}/login`, {
    method: "POST",
    timeoutMs: 70_000,
    body: JSON.stringify({ email: cleanEmail(email), password })
  });
}

export function refreshAccountSession(refreshToken) {
  return request(`${AUTH_PATH}/refresh`, {
    method: "POST",
    body: JSON.stringify({ refresh_token: refreshToken })
  });
}

export function logoutAccount(refreshToken) {
  return request(`${AUTH_PATH}/logout`, {
    method: "POST",
    body: JSON.stringify({ refresh_token: refreshToken })
  });
}

export function requestPasswordReset(email) {
  return request(`${AUTH_PATH}/forgot-password`, {
    method: "POST",
    body: JSON.stringify({ email: cleanEmail(email) })
  });
}

/** POST /auth/reset-password con { token } (enlace) o { email, code } (código de 6 dígitos). */
export function resetPassword({ token, email, code, newPassword }) {
  const body = token
    ? { token: String(token).trim(), new_password: newPassword }
    : { email: cleanEmail(email), code: String(code || "").replace(/\D/g, ""), new_password: newPassword };
  return request(`${AUTH_PATH}/reset-password`, {
    method: "POST",
    body: JSON.stringify(body)
  });
}
