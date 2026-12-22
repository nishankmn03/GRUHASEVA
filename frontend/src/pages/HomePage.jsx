import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import {
  ShieldCheck,
  Sparkles,
  Cpu,
  CalendarClock,
  Wrench,
  ArrowRight,
  Star,
} from "lucide-react";
import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import ChatbotWidget from "../components/ChatbotWidget";
import LanguageSwitcher from "../components/LanguageSwitcher";

export default function HomePage() {
  const { user } = useAuth();
  const { t, formatCategory } = useLanguage();
  const [categories, setCategories] = useState([]);
  const [complaintText, setComplaintText] = useState("");
  const [prediction, setPrediction] = useState(null);
  const [nlpError, setNlpError] = useState("");
  const [loadingPred, setLoadingPred] = useState(false);

  useEffect(() => {
    api
      .get("/services/categories")
      .then((res) => setCategories(res.data))
      .catch(() => {});
  }, []);

  const handleClassify = async (e) => {
    e.preventDefault();
    const trimmed = complaintText.trim();
    if (trimmed.length < 3) {
      setNlpError(t("home.nlpValidation"));
      return;
    }
    setNlpError("");
    setLoadingPred(true);
    try {
      const res = await api.post("/ai/classify-complaint", { text: trimmed });
      setPrediction(res.data);
    } catch {
      setPrediction(null);
      setNlpError(t("home.nlpError"));
    } finally {
      setLoadingPred(false);
    }
  };

  const dashboardPath =
    user?.role === "admin"
      ? "/admin"
      : user?.role === "provider"
        ? "/provider"
        : "/customer";

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <img src="/logo.png" alt="GRUHASEVA Logo" className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0" />
            <div className="truncate">
              <span className="font-extrabold text-slate-900 tracking-tight">{t("brand.name")}</span>
              <span className="ml-1.5 text-indigo-600 font-bold">{t("brand.kannada")}</span>
            </div>
          </div>
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <LanguageSwitcher />
            {user ? (
              <Link
                to={dashboardPath}
                className="px-3 sm:px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs sm:text-sm font-semibold hover:bg-indigo-700"
              >
                {t("nav.goToDashboard")}
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-3 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-100"
                >
                  {t("nav.signIn")}
                </Link>
                <Link
                  to="/register"
                  className="px-3 sm:px-4 py-2 rounded-xl bg-indigo-600 text-white text-xs sm:text-sm font-semibold hover:bg-indigo-700"
                >
                  {t("nav.getStarted")}
                </Link>
              </>
            )}
          </div>
        </div>
      </header>

      <section className="bg-gradient-to-br from-indigo-900 via-indigo-800 to-slate-900 text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 grid lg:grid-cols-2 gap-10 items-center">
          <div>
            <div className="inline-flex items-center gap-2 bg-white/10 px-3 py-1 rounded-full text-xs font-semibold text-indigo-200 mb-4">
              <Sparkles className="w-3.5 h-3.5" /> {t("brand.tagline")}
            </div>
            <h1 className="text-3xl sm:text-5xl font-extrabold leading-tight">
              {t("home.heroTitle")}
            </h1>
            <p className="mt-4 text-indigo-100 text-sm sm:text-base max-w-xl">
              {t("home.heroDesc")}
            </p>
            <div className="mt-7 flex flex-wrap gap-3">
              <Link
                to={user ? dashboardPath : "/register"}
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-400 text-slate-950 font-bold text-sm hover:bg-amber-300"
              >
                {t("home.bookService")} <ArrowRight className="w-4 h-4" />
              </Link>
              <Link
                to="/login"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white/10 text-white font-semibold text-sm hover:bg-white/20"
              >
                {t("home.demoLogin")}
              </Link>
            </div>
          </div>

          <div className="bg-white text-slate-900 rounded-2xl p-6 shadow-2xl">
            <div className="flex items-center gap-2 text-indigo-600 font-bold text-sm mb-2">
              <Cpu className="w-4 h-4" /> {t("home.nlpTitle")}
            </div>
            <p className="text-xs text-slate-500 mb-4">{t("home.nlpDesc")}</p>
            <form onSubmit={handleClassify} className="space-y-3">
              <textarea
                rows={3}
                value={complaintText}
                onChange={(e) => {
                  setComplaintText(e.target.value);
                  if (nlpError) setNlpError("");
                }}
                placeholder={t("home.nlpPlaceholder")}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
              {nlpError && <div className="text-xs text-rose-600 font-medium">{nlpError}</div>}
              <button
                type="submit"
                disabled={loadingPred}
                className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
              >
                {loadingPred ? t("home.analyzing") : t("home.classifyIssue")}
              </button>
            </form>
            {prediction && (
              <div className="mt-4 p-3.5 rounded-xl bg-indigo-50 border border-indigo-100 text-sm">
                <div className="font-bold text-indigo-900">
                  {t("home.predictedCategory")}:{" "}
                  {formatCategory(prediction.category_slug, prediction.predicted_category)}
                </div>
                <div className="text-xs text-indigo-700 mt-1">
                  {t("common.confidence")}: {(prediction.confidence * 100).toFixed(1)}% ·{" "}
                  {t("common.model")}: {prediction.model_used}
                </div>
              </div>
            )}
          </div>
        </div>
      </section>

      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14">
        <h2 className="text-2xl font-bold text-slate-900 mb-6">{t("home.categoriesTitle")}</h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {categories.map((cat) => (
            <div
              key={cat.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 hover:shadow-md transition"
            >
              <div className="w-10 h-10 rounded-xl bg-indigo-50 text-indigo-600 flex items-center justify-center mb-3">
                <Wrench className="w-5 h-5" />
              </div>
              <h3 className="font-bold text-slate-900">{formatCategory(cat.slug, cat.name)}</h3>
              <p className="text-xs text-slate-500 mt-1">{cat.description}</p>
            </div>
          ))}
        </div>

        <div className="mt-14 grid md:grid-cols-3 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <ShieldCheck className="w-7 h-7 text-emerald-600 mb-3" />
            <h3 className="font-bold text-slate-900">{t("home.feat1Title")}</h3>
            <p className="text-xs text-slate-600 mt-1">{t("home.feat1Desc")}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <CalendarClock className="w-7 h-7 text-indigo-600 mb-3" />
            <h3 className="font-bold text-slate-900">{t("home.feat2Title")}</h3>
            <p className="text-xs text-slate-600 mt-1">{t("home.feat2Desc")}</p>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-6">
            <Star className="w-7 h-7 text-amber-500 mb-3" />
            <h3 className="font-bold text-slate-900">{t("home.feat3Title")}</h3>
            <p className="text-xs text-slate-600 mt-1">{t("home.feat3Desc")}</p>
          </div>
        </div>
      </section>

      <ChatbotWidget />
    </div>
  );
}
