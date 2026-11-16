import { API_BASE_URL } from "./config";
import { getErrorMessage } from "./errorMessage";

export async function request(path, options = {}) {
  if (!API_BASE_URL) {
    throw new Error("Configura VITE_API_BASE_URL antes de realizar solicitudes al backend.");
  }

  const baseUrl = API_BASE_URL.endsWith("/") ? API_BASE_URL : `${API_BASE_URL}/`;
  const url = new URL(path.replace(/^\//, ""), baseUrl);
  const { accessToken, headers, ...fetchOptions } = options;
  const requestHeaders = new Headers(headers);
  if (accessToken) requestHeaders.set("Authorization", `Bearer ${accessToken}`);
  if (fetchOptions.body && !requestHeaders.has("Content-Type")) {
    requestHeaders.set("Content-Type", "application/json");
  }

  let response;

  try {
    response = await fetch(url, { ...fetchOptions, headers: requestHeaders });
  } catch (error) {
    throw new Error("No fue posible conectar con el backend. Verifica que esté activo y que CORS permita este origen.", { cause: error });
  }

  if (response.status === 204) return null;

  const contentType = response.headers.get("content-type") || "";
  const payload = contentType.includes("application/json")
    ? await response.json()
    : await response.text();

  if (!response.ok) {
    throw new Error(getErrorMessage(payload, response.status));
  }

  return payload;
}
