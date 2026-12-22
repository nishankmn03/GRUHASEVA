import { Globe } from "lucide-react";
import { useLanguage } from "../context/LanguageContext";

export default function LanguageSwitcher({ className = "" }) {
  const { language, setLanguage, t } = useLanguage();

  return (
    <div
      className={`inline-flex items-center gap-0.5 rounded-lg border border-slate-200 bg-slate-50 p-0.5 ${className}`}
      role="group"
      aria-label={t("lang.label")}
    >
      <Globe className="w-3.5 h-3.5 text-slate-500 ml-1.5 mr-0.5 hidden sm:block" aria-hidden="true" />
      <button
        type="button"
        onClick={() => setLanguage("en")}
        aria-pressed={language === "en"}
        className={`px-2 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
          language === "en"
            ? "bg-indigo-600 text-white shadow-sm"
            : "text-slate-600 hover:bg-slate-200/70"
        }`}
      >
        EN
      </button>
      <button
        type="button"
        onClick={() => setLanguage("kn")}
        aria-pressed={language === "kn"}
        className={`px-2 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
          language === "kn"
            ? "bg-indigo-600 text-white shadow-sm"
            : "text-slate-600 hover:bg-slate-200/70"
        }`}
      >
        ಕನ್ನಡ
      </button>
    </div>
  );
}
