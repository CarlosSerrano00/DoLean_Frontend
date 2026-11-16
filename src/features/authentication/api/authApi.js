import { request } from "../../../shared/api/httpClient";

const AUTH_PATH = "api/v1/auth";

export function registerAccount({ email, password }) {
  return request(`${AUTH_PATH}/register`, {
    method: "POST",
    body: JSON.stringify({ email: email.trim().toLowerCase(), password })
  });
}

export function loginAccount({ email, password }) {
  return request(`${AUTH_PATH}/login`, {
    method: "POST",
    body: JSON.stringify({ email: email.trim().toLowerCase(), password })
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
