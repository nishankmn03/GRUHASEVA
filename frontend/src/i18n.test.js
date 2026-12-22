import { describe, expect, it } from "vitest";
import { translations } from "./context/translations";
import {
  getWebSocketUrl,
  normalizeApiBaseUrl,
  resolveUploadUrl,
} from "./services/api";

function flattenKeys(obj, prefix = "") {
  const keys = [];
  for (const [k, v] of Object.entries(obj)) {
    const path = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      keys.push(...flattenKeys(v, path));
    } else {
      keys.push(path);
    }
  }
  return keys.sort();
}

describe("English and Kannada translations", () => {
  it("has complete key parity between en and kn", () => {
    const enKeys = flattenKeys(translations.en);
    const knKeys = flattenKeys(translations.kn);
    expect(knKeys).toEqual(enKeys);
  });

  it("contains Kannada script in core portal labels", () => {
    const hasKannada = (str) => /[\u0C80-\u0CFF]/.test(str);
    expect(hasKannada(translations.kn.brand.tagline)).toBe(true);
    expect(hasKannada(translations.kn.nav.logout)).toBe(true);
    expect(hasKannada(translations.kn.customer.portalTitle)).toBe(true);
    expect(hasKannada(translations.kn.provider.portalTitle)).toBe(true);
    expect(hasKannada(translations.kn.admin.portalTitle)).toBe(true);
    expect(hasKannada(translations.kn.chatbot.welcome)).toBe(true);
    expect(hasKannada(translations.kn.statuses.completed)).toBe(true);
    expect(hasKannada(translations.kn.roles.customer)).toBe(true);
    expect(hasKannada(translations.kn.roles.provider)).toBe(true);
    expect(hasKannada(translations.kn.roles.admin)).toBe(true);
  });
});

describe("API, WebSocket, and upload URL helpers", () => {
  it("normalizes VITE_API_BASE_URL for local and Render deployments", () => {
    expect(normalizeApiBaseUrl("")).toBe("/api");
    expect(normalizeApiBaseUrl("/api/")).toBe("/api");
    expect(normalizeApiBaseUrl("https://gruhaseva-backend.onrender.com")).toBe(
      "https://gruhaseva-backend.onrender.com/api"
    );
    expect(normalizeApiBaseUrl("https://gruhaseva-backend.onrender.com/api/")).toBe(
      "https://gruhaseva-backend.onrender.com/api"
    );
  });

  it("derives wss/ws URLs cleanly from API URL or explicit WS override", () => {
    expect(
      getWebSocketUrl("tok123", "https://gruhaseva-backend.onrender.com/api", "")
    ).toBe("wss://gruhaseva-backend.onrender.com/api/ws/tok123");

    expect(
      getWebSocketUrl("tok123", "http://localhost:8000/api", "")
    ).toBe("ws://localhost:8000/api/ws/tok123");

    expect(
      getWebSocketUrl("tok123", "/api", "wss://custom.example.com")
    ).toBe("wss://custom.example.com/api/ws/tok123");
  });

  it("resolves uploaded image URLs against backend origin", () => {
    expect(
      resolveUploadUrl(
        "/uploads/damage/img.png",
        "https://gruhaseva-backend.onrender.com/api"
      )
    ).toBe("https://gruhaseva-backend.onrender.com/uploads/damage/img.png");

    expect(
      resolveUploadUrl(
        "https://cdn.example.com/img.png",
        "https://gruhaseva-backend.onrender.com/api"
      )
    ).toBe("https://cdn.example.com/img.png");
  });
});
