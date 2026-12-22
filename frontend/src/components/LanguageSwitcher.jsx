import { Globe } from "lucide-react";
import { useLanguage } from "../context/LanguageContext";

export default function LanguageSwitcher({ className = "", variant = "light" }) {
  const { language, setLanguage, t } = useLanguage();
  const isDark = variant === "dark";

  return (
    <div
      className={`inline-flex items-center gap-0.5 rounded-lg border p-0.5 ${
        isDark
          ? "border-white/20 bg-white/10"
          : "border-slate-200 bg-slate-50"
      } ${className}`}
      role="group"
      aria-label={t("lang.label")}
    >
      <Globe
        className={`w-3.5 h-3.5 ml-1.5 mr-0.5 hidden sm:block ${
          isDark ? "text-[#e8c98c]" : "text-slate-500"
        }`}
        aria-hidden="true"
      />
      <button
        type="button"
        onClick={() => setLanguage("en")}
        aria-pressed={language === "en"}
        className={`px-2 py-1 rounded-md text-[11px] font-bold transition cursor-pointer ${
          language === "en"
            ? isDark
              ? "bg-[#e8c98c] text-[#123c2d] shadow-sm"
              : "bg-[#102C26] text-white shadow-sm"
            : isDark
              ? "text-emerald-50/85 hover:bg-white/10 hover:text-white"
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
            ? isDark
              ? "bg-[#e8c98c] text-[#123c2d] shadow-sm"
              : "bg-[#102C26] text-white shadow-sm"
            : isDark
              ? "text-emerald-50/85 hover:bg-white/10 hover:text-white"
              : "text-slate-600 hover:bg-slate-200/70"
        }`}
      >
        ಕನ್ನಡ
      </button>
    </div>
  );
}
