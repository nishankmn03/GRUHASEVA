import axios from "axios";

export function normalizeApiBaseUrl(rawUrl) {
  const trimmed = (rawUrl || "").trim();
  if (!trimmed) return "/api";
  const withoutTrailing = trimmed.replace(/\/+$/, "");
  if (withoutTrailing.startsWith("/")) {
    return withoutTrailing;
  }
  if (/^https?:\/\//i.test(withoutTrailing)) {
    return withoutTrailing.endsWith("/api")
      ? withoutTrailing
      : `${withoutTrailing}/api`;
  }
  return withoutTrailing;
}

export function getApiOrigin(apiBaseUrl = API_BASE_URL) {
  if (/^https?:\/\//i.test(apiBaseUrl)) {
    try {
      return new URL(apiBaseUrl).origin;
    } catch {
      return "";
    }
  }
  return typeof window !== "undefined" ? window.location.origin : "";
}

export function getWebSocketUrl(token, apiBaseUrl = API_BASE_URL, explicitWsBase = import.meta.env.VITE_WS_BASE_URL) {
  if (!token) return "";
  const rawWs = (explicitWsBase || "").trim().replace(/\/+$/, "");
  if (rawWs && /^wss?:\/\//i.test(rawWs)) {
    const base = rawWs.endsWith("/api") ? rawWs : `${rawWs}/api`;
    return `${base}/ws/${token}`;
  }
  if (/^https?:\/\//i.test(apiBaseUrl)) {
    const wsBase = apiBaseUrl.replace(/^http/i, "ws").replace(/\/+$/, "");
    return `${wsBase}/ws/${token}`;
  }
  if (typeof window !== "undefined") {
    const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
    const normalizedPath = apiBaseUrl.startsWith("/") ? apiBaseUrl : `/${apiBaseUrl}`;
    return `${protocol}//${window.location.host}${normalizedPath}/ws/${token}`;
  }
  return "";
}

export function resolveUploadUrl(uploadPath, apiBaseUrl = API_BASE_URL) {
  if (!uploadPath) return "";
  if (/^https?:\/\//i.test(uploadPath)) return uploadPath;
  const origin = getApiOrigin(apiBaseUrl);
  const path = uploadPath.startsWith("/") ? uploadPath : `/${uploadPath}`;
  return `${origin}${path}`;
}

export const API_BASE_URL = normalizeApiBaseUrl(import.meta.env.VITE_API_BASE_URL);

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem("gruhaseva_token");
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (res) => res,
  (err) => {
    if (err.response?.status === 401) {
      localStorage.removeItem("gruhaseva_token");
      localStorage.removeItem("gruhaseva_user");
    }
    return Promise.reject(err);
  }
);

export default api;
