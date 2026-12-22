import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { translations } from "./translations";

export const LANGUAGE_STORAGE_KEY = "gruhaseva_lang";
export const SUPPORTED_LANGUAGES = ["en", "kn"];

const LanguageContext = createContext(null);

function resolveNested(obj, keyPath) {
  if (!obj || !keyPath) return undefined;
  return keyPath.split(".").reduce((acc, part) => (acc && acc[part] !== undefined ? acc[part] : undefined), obj);
}

function interpolate(template, vars) {
  if (typeof template !== "string" || !vars) return template;
  return template.replace(/\{\{(\w+)\}\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : `{{${k}}}`));
}

function readInitialLanguage() {
  try {
    const saved = localStorage.getItem(LANGUAGE_STORAGE_KEY);
    if (saved && SUPPORTED_LANGUAGES.includes(saved)) return saved;
  } catch {
    // ignore storage access issues
  }
  return "en";
}

export function LanguageProvider({ children, initialLanguage }) {
  const [language, setLanguageState] = useState(() =>
    initialLanguage && SUPPORTED_LANGUAGES.includes(initialLanguage)
      ? initialLanguage
      : readInitialLanguage()
  );

  const setLanguage = useCallback((lang) => {
    if (!SUPPORTED_LANGUAGES.includes(lang)) return;
    setLanguageState(lang);
    try {
      localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
    } catch {
      // ignore storage access issues
    }
  }, []);

  const toggleLanguage = useCallback(() => {
    setLanguageState((prev) => {
      const next = prev === "en" ? "kn" : "en";
      try {
        localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
      } catch {
        // ignore storage access issues
      }
      return next;
    });
  }, []);

  useEffect(() => {
    if (typeof document !== "undefined") {
      document.documentElement.lang = language;
    }
  }, [language]);

  const t = useCallback(
    (key, vars) => {
      const activeVal = resolveNested(translations[language], key);
      const fallbackVal = resolveNested(translations.en, key);
      const raw = activeVal !== undefined ? activeVal : fallbackVal !== undefined ? fallbackVal : key;
      return interpolate(raw, vars);
    },
    [language]
  );

  const formatStatus = useCallback(
    (status) => {
      if (!status) return "";
      const key = `statuses.${String(status).toLowerCase()}`;
      const translated = resolveNested(translations[language], key);
      return translated !== undefined ? translated : String(status).replace(/_/g, " ");
    },
    [language]
  );

  const formatRole = useCallback(
    (role) => {
      if (!role) return "";
      const key = `roles.${String(role).toLowerCase()}`;
      const translated = resolveNested(translations[language], key);
      return translated !== undefined ? translated : role;
    },
    [language]
  );

  const formatCategory = useCallback(
    (slug, fallbackName) => {
      if (slug) {
        const translated = resolveNested(translations[language], `categories.${slug}`);
        if (translated !== undefined) return translated;
      }
      return fallbackName || slug || "";
    },
    [language]
  );

  const value = useMemo(
    () => ({
      language,
      isKannada: language === "kn",
      setLanguage,
      toggleLanguage,
      t,
      formatStatus,
      formatRole,
      formatCategory,
    }),
    [language, setLanguage, toggleLanguage, t, formatStatus, formatRole, formatCategory]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error("useLanguage must be used within a LanguageProvider");
  }
  return ctx;
}
