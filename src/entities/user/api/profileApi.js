import { request } from "../../../shared/api/httpClient.js";

const ME_PATH = "api/v1/users/me";

/** GET /users/me */
export function getProfile(accessToken, options = {}) {
  return request(ME_PATH, { accessToken, ...options });
}

/** PATCH /users/me: solo display_name y bio. */
export function updateProfile(accessToken, { displayName, bio }) {
  return request(ME_PATH, {
    method: "PATCH",
    accessToken,
    body: JSON.stringify({
      display_name: displayName?.trim() || null,
      bio: bio?.trim() || null
    })
  });
}

/** PUT /users/me/password. El backend revoca las sesiones de refresh. */
export function changePassword(accessToken, { currentPassword, newPassword }) {
  return request(`${ME_PATH}/password`, {
    method: "PUT",
    accessToken,
    body: JSON.stringify({ current_password: currentPassword, new_password: newPassword })
  });
}
