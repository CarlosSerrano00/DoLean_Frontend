const viteApiBaseUrl = import.meta.env?.VITE_API_BASE_URL || "";
const nodeApiBaseUrl = typeof process === "undefined"
  ? ""
  : process.env?.VITE_API_BASE_URL || "";

export const API_BASE_URL = viteApiBaseUrl || nodeApiBaseUrl;
