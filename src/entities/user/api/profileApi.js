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

/** GET /users/me/storage → { used_bytes, quota_bytes, available_bytes, percent, audio_files, versions } */
export function getStorageUsage(accessToken, options = {}) {
  return request(`${ME_PATH}/storage`, { accessToken, ...options });
}

/** GET /users/me/progress → { summary, weekly, items } */
export function getProgress(accessToken, { projectId, days, limit = 50, ...options } = {}) {
  const query = new URLSearchParams({ limit: String(limit) });
  if (days) query.set("days", String(days));
  if (projectId) query.set("project_id", String(projectId));
  return request(`${ME_PATH}/progress?${query.toString()}`, { accessToken, ...options });
}

/** POST /admin/maintenance/cleanup (solo role=admin; el resto recibe 403). */
export function runMaintenanceCleanup(accessToken, { includeStorage = true } = {}) {
  return request(`api/v1/admin/maintenance/cleanup?include_storage=${includeStorage ? "true" : "false"}`, {
    method: "POST",
    accessToken,
    timeoutMs: 120_000
  });
}
