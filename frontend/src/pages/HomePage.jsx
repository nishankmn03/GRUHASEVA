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
  ArrowUpRight,
  CheckCircle2,
  Droplets,
  Zap,
  Wind,
  Home,
  Bot,
  Activity,
  Menu,
  X,
} from "lucide-react";

import api from "../services/api";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import ChatbotWidget from "../components/ChatbotWidget";
import LanguageSwitcher from "../components/LanguageSwitcher";

const serviceIcons = [Droplets, Zap, Wind, Home, Wrench];

export default function HomePage() {
  const { user } = useAuth();
  const { t, formatCategory } = useLanguage();

  const [categories, setCategories] = useState([]);
  const [complaintText, setComplaintText] = useState("");
  const [prediction, setPrediction] = useState(null);
  const [loadingPred, setLoadingPred] = useState(false);
  const [error, setError] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    api
      .get("/services/categories")
      .then((res) => setCategories(res.data))
      .catch(() => setCategories([]));
  }, []);

  const dashboardPath =
    user?.role === "admin"
      ? "/admin"
      : user?.role === "provider"
        ? "/provider"
        : "/customer";

  const handleClassify = async (e) => {
    e.preventDefault();
    const trimmed = complaintText.trim();
    if (trimmed.length < 3) {
      setError(t("home.nlpValidation"));
      return;
    }

    setLoadingPred(true);
    setPrediction(null);
    setError("");

    try {
      const res = await api.post("/ai/classify-complaint", {
        text: trimmed,
      });

      setPrediction(res.data);
    } catch {
      setError(t("home.nlpError"));
    } finally {
      setLoadingPred(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-800">
      {/* NAVIGATION */}
      <header className="sticky top-0 z-50 bg-white/95 backdrop-blur-xl border-b border-slate-100">
        <nav className="max-w-7xl mx-auto px-5 lg:px-8 h-20 flex items-center justify-between gap-3">
          <Link to="/" className="flex items-center gap-3 shrink-0">
            <div className="w-11 h-11 rounded-2xl bg-[#102C26] flex items-center justify-center shadow-lg">
              <Home className="w-6 h-6 text-[#D6B66A]" />
            </div>

            <div>
              <h1 className="text-xl font-black tracking-tight text-[#102C26]">
                {t("brand.name")}
              </h1>

              <p className="text-[10px] tracking-[3px] text-[#B18B43] font-bold">
                {t("brand.kannada")}
              </p>
            </div>
          </Link>

          <div className="hidden md:flex items-center gap-7 text-sm font-semibold text-slate-600">
            <a href="#home" className="hover:text-emerald-700 transition">
              {t("nav.home")}
            </a>

            <a href="#services" className="hover:text-emerald-700 transition">
              {t("nav.services")}
            </a>

            <a
              href="#intelligence"
              className="hover:text-emerald-700 transition"
            >
              {t("nav.aiSolutions")}
            </a>

            <a href="#why-us" className="hover:text-emerald-700 transition">
              {t("nav.whyUs")}
            </a>
          </div>

          <div className="hidden md:flex items-center gap-3">
            <LanguageSwitcher />
            {user ? (
              <Link
                to={dashboardPath}
                className="px-6 py-3 rounded-xl bg-[#102C26] text-white text-sm font-bold hover:bg-emerald-900 transition flex items-center gap-2"
              >
                {t("nav.dashboard")} <ArrowUpRight size={16} />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="px-4 py-3 text-sm font-bold text-slate-700 hover:text-emerald-800"
                >
                  {t("nav.signIn")}
                </Link>

                <Link
                  to="/register"
                  className="px-6 py-3 rounded-xl bg-[#102C26] text-white text-sm font-bold hover:bg-emerald-900 transition shadow-lg"
                >
                  {t("nav.getStarted")} <ArrowRight size={16} className="inline ml-1" />
                </Link>
              </>
            )}
          </div>

          <div className="flex md:hidden items-center gap-2">
            <LanguageSwitcher />
            <button
              className="p-2"
              onClick={() => setMenuOpen(!menuOpen)}
              aria-label={t("nav.toggleNav")}
            >
              {menuOpen ? <X /> : <Menu />}
            </button>
          </div>
        </nav>

        {menuOpen && (
          <div className="md:hidden border-t border-slate-100 bg-white p-5 space-y-4">
            <a
              href="#home"
              onClick={() => setMenuOpen(false)}
              className="block"
            >
              {t("nav.home")}
            </a>

            <a
              href="#services"
              onClick={() => setMenuOpen(false)}
              className="block"
            >
              {t("nav.services")}
            </a>

            <a
              href="#intelligence"
              onClick={() => setMenuOpen(false)}
              className="block"
            >
              {t("nav.aiSolutions")}
            </a>

            <a
              href="#why-us"
              onClick={() => setMenuOpen(false)}
              className="block"
            >
              {t("nav.whyUs")}
            </a>

            <Link
              to={user ? dashboardPath : "/login"}
              className="block font-bold text-emerald-800"
            >
              {user ? t("nav.dashboard") : t("nav.signIn")}
            </Link>
          </div>
        )}
      </header>

      {/* HERO SECTION */}
      <section
        id="home"
        className="relative overflow-hidden bg-[#102C26] text-white"
      >
        <div className="absolute -top-40 -right-20 w-[500px] h-[500px] rounded-full bg-emerald-500/10 blur-3xl" />

        <div className="absolute bottom-0 left-0 w-96 h-96 bg-[#D6B66A]/10 rounded-full blur-3xl" />

        <div className="relative max-w-7xl mx-auto px-5 lg:px-8 py-20 lg:py-28 grid lg:grid-cols-2 gap-16 items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-[#D6B66A]/30 bg-white/5 px-4 py-2 mb-7">
              <Sparkles size={15} className="text-[#D6B66A]" />

              <span className="text-xs font-semibold tracking-wide text-[#E8D8AF]">
                {t("home.heroBadge")}
              </span>
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-black leading-[1.15] tracking-tight">
              {t("home.heroLine1")}
              <span className="block text-[#D6B66A]">{t("home.heroLine2")}</span>
              <span className="block">{t("home.heroLine3")}</span>
            </h1>

            <p className="mt-7 text-base lg:text-lg text-slate-300 leading-8 max-w-xl">
              {t("home.heroDesc")}
            </p>

            <div className="mt-9 flex flex-wrap gap-4">
              <Link
                to={user ? dashboardPath : "/register"}
                className="px-7 py-4 rounded-xl bg-[#D6B66A] text-[#102C26] font-extrabold text-sm hover:bg-[#E8CC87] transition shadow-xl flex items-center gap-3"
              >
                {t("home.exploreServices")}
                <ArrowRight size={18} />
              </Link>

              <a
                href="#intelligence"
                className="px-7 py-4 rounded-xl border border-white/20 text-white font-semibold text-sm hover:bg-white/10 transition"
              >
                {t("home.discoverAi")}
              </a>
            </div>

            <div className="mt-12 flex flex-wrap gap-7">
              <div className="flex items-center gap-2">
                <ShieldCheck className="text-[#D6B66A]" size={20} />
                <span className="text-xs text-slate-300">
                  {t("home.trustedPros")}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Cpu className="text-[#D6B66A]" size={20} />
                <span className="text-xs text-slate-300">{t("home.aiIntelligence")}</span>
              </div>
            </div>
          </div>

          {/* HERO VISUAL */}
          <div className="relative">
            <div className="absolute -inset-5 bg-emerald-400/10 blur-3xl rounded-full" />

            <div className="relative bg-white rounded-3xl p-6 lg:p-8 shadow-2xl text-slate-900">
              <div className="flex items-center justify-between mb-8">
                <div>
                  <p className="text-xs text-slate-400 font-semibold uppercase tracking-wider">
                    {t("home.assistantLabel")}
                  </p>

                  <h3 className="text-xl font-extrabold mt-1">
                    {t("home.overviewTitle")}
                  </h3>
                </div>

                <div className="w-12 h-12 rounded-2xl bg-emerald-50 flex items-center justify-center">
                  <Bot className="text-emerald-700" size={25} />
                </div>
              </div>

              <div className="rounded-2xl bg-[#F1F6F3] p-5 mb-5">
                <div className="flex justify-between items-center">
                  <div>
                    <p className="text-xs text-slate-500 font-semibold">
                      {t("home.intelligentAssistance")}
                    </p>

                    <h4 className="font-extrabold text-lg mt-1">
                      {t("home.howCanWeHelp")}
                    </h4>
                  </div>

                  <Sparkles className="text-emerald-700" size={23} />
                </div>

                <p className="text-sm text-slate-500 mt-3 leading-6">
                  {t("home.howCanWeHelpDesc")}
                </p>

                <a
                  href="#intelligence"
                  className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-emerald-800"
                >
                  {t("home.tryAiAssistant")} <ArrowRight size={16} />
                </a>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div className="rounded-2xl border border-slate-100 p-4">
                  <div className="w-10 h-10 rounded-xl bg-emerald-50 flex items-center justify-center mb-3">
                    <Wrench className="text-emerald-700" size={20} />
                  </div>

                  <p className="text-sm font-bold">{t("home.homeServicesCard")}</p>

                  <p className="text-xs text-slate-400 mt-1">
                    {t("home.multipleCategories")}
                  </p>
                </div>

                <div className="rounded-2xl border border-slate-100 p-4">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 flex items-center justify-center mb-3">
                    <Activity className="text-amber-600" size={20} />
                  </div>

                  <p className="text-sm font-bold">{t("home.smartMonitoring")}</p>

                  <p className="text-xs text-slate-400 mt-1">
                    {t("home.predictiveInsights")}
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-center gap-3 rounded-xl bg-emerald-50 p-4">
                <CheckCircle2 className="text-emerald-700" size={21} />

                <p className="text-xs font-semibold text-emerald-900">
                  {t("home.onePlatformNote")}
                </p>
              </div>
            </div>

            <div className="absolute -bottom-6 -left-6 hidden lg:flex items-center gap-3 bg-white rounded-2xl shadow-xl p-4">
              <div className="w-10 h-10 rounded-xl bg-[#102C26] flex items-center justify-center">
                <ShieldCheck className="text-[#D6B66A]" />
              </div>

              <div>
                <p className="text-xs font-extrabold text-slate-900">
                  {t("home.qualityFirst")}
                </p>
                <p className="text-[10px] text-slate-500">
                  {t("home.smarterExperience")}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* SERVICE CATEGORIES */}
      <section id="services" className="py-24">
        <div className="max-w-7xl mx-auto px-5 lg:px-8">
          <div className="flex flex-wrap justify-between items-end gap-5 mb-12">
            <div>
              <p className="text-xs font-extrabold tracking-[3px] text-emerald-700 uppercase mb-3">
                {t("home.ourServicesEyebrow")}
              </p>

              <h2 className="text-3xl lg:text-4xl font-black text-[#102C26]">
                {t("home.everythingHomeNeeds")}
              </h2>

              <p className="text-slate-500 mt-3 max-w-xl text-sm leading-7">
                {t("home.servicesSectionDesc")}
              </p>
            </div>

            <Link
              to={user ? dashboardPath : "/register"}
              className="flex items-center gap-2 text-sm font-bold text-emerald-800 hover:gap-3 transition-all"
            >
              {t("home.exploreAllServices")} <ArrowRight size={17} />
            </Link>
          </div>

          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {categories.length > 0 ? (
              categories.map((cat, index) => {
                const Icon = serviceIcons[index % serviceIcons.length];

                return (
                  <div
                    key={cat.id}
                    className="group bg-white border border-slate-100 rounded-2xl p-7 hover:-translate-y-2 hover:shadow-xl hover:border-emerald-100 transition-all duration-300"
                  >
                    <div className="w-14 h-14 rounded-2xl bg-[#EDF5F0] flex items-center justify-center mb-6 group-hover:bg-[#102C26] transition-colors">
                      <Icon
                        size={26}
                        className="text-emerald-800 group-hover:text-[#D6B66A] transition-colors"
                      />
                    </div>

                    <h3 className="font-extrabold text-lg text-[#102C26]">
                      {formatCategory(cat.slug, cat.name)}
                    </h3>

                    <p className="text-sm text-slate-500 mt-3 leading-6">
                      {cat.description}
                    </p>

                    <div className="mt-6 flex items-center gap-2 text-xs font-bold text-emerald-800">
                      {t("home.discoverService")} <ArrowUpRight size={15} />
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="col-span-full rounded-2xl bg-white border border-slate-100 p-8 text-center">
                <Wrench className="mx-auto text-slate-400 mb-3" size={30} />

                <p className="font-semibold text-slate-600">
                  {t("home.categoriesUnavailable")}
                </p>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* AI INTELLIGENCE */}
      <section id="intelligence" className="bg-[#EDF4EF] py-24">
        <div className="max-w-7xl mx-auto px-5 lg:px-8 grid lg:grid-cols-2 gap-16 items-center">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-bold text-emerald-800 mb-6">
              <Sparkles size={15} /> {t("home.mlBadge")}
            </div>

            <h2 className="text-3xl lg:text-5xl font-black text-[#102C26] leading-tight">
              {t("home.intelligentCareTitle1")}
              <span className="text-emerald-700"> {t("home.intelligentCareTitle2")}</span>
            </h2>

            <p className="mt-6 text-slate-600 leading-8 text-sm lg:text-base">
              {t("home.intelligentCareDesc")}
            </p>

            <div className="mt-8 space-y-5">
              <div className="flex gap-4">
                <div className="w-11 h-11 shrink-0 rounded-xl bg-white flex items-center justify-center">
                  <Cpu className="text-emerald-800" />
                </div>

                <div>
                  <h3 className="font-extrabold text-[#102C26]">
                    {t("home.nlpTitle")}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-5">
                    {t("home.nlpDesc")}
                  </p>
                </div>
              </div>

              <div className="flex gap-4">
                <div className="w-11 h-11 shrink-0 rounded-xl bg-white flex items-center justify-center">
                  <Star className="text-emerald-800" />
                </div>

                <div>
                  <h3 className="font-extrabold text-[#102C26]">
                    {t("customer.recommendedProviders")}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-5">
                    {t("home.feat1Desc")}
                  </p>
                </div>
              </div>

              <div className="flex gap-4">
                <div className="w-11 h-11 shrink-0 rounded-xl bg-white flex items-center justify-center">
                  <Activity className="text-emerald-800" />
                </div>

                <div>
                  <h3 className="font-extrabold text-[#102C26]">
                    {t("home.feat3Title")}
                  </h3>
                  <p className="text-xs text-slate-500 mt-1 leading-5">
                    {t("home.feat3Desc")}
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* AI CLASSIFIER */}
          <div className="bg-white rounded-3xl p-7 lg:p-9 shadow-xl border border-white">
            <div className="flex justify-between items-center mb-7">
              <div>
                <p className="text-xs text-emerald-700 font-extrabold tracking-wider">
                  {t("home.aiLabEyebrow")}
                </p>

                <h3 className="text-2xl font-black text-[#102C26] mt-2">
                  {t("home.smartIssueDetector")}
                </h3>
              </div>

              <div className="w-12 h-12 rounded-2xl bg-[#102C26] flex items-center justify-center">
                <Bot className="text-[#D6B66A]" size={25} />
              </div>
            </div>

            <p className="text-sm text-slate-500 leading-6 mb-6">
              {t("home.nlpDesc")}
            </p>

            <form onSubmit={handleClassify}>
              <label className="block text-sm font-bold text-slate-700 mb-3">
                {t("home.describeProblemLabel")}
              </label>

              <textarea
                rows={5}
                value={complaintText}
                onChange={(e) => {
                  setComplaintText(e.target.value);
                  if (error) setError("");
                }}
                placeholder={t("home.nlpPlaceholder")}
                className="w-full rounded-2xl border border-slate-200 bg-[#FAFCFB] p-4 text-sm outline-none focus:border-emerald-600 focus:ring-4 focus:ring-emerald-100 resize-none transition"
              />

              <button
                type="submit"
                disabled={loadingPred || !complaintText.trim()}
                className="w-full mt-4 rounded-xl bg-[#102C26] text-white py-4 text-sm font-bold flex items-center justify-center gap-3 hover:bg-emerald-900 transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer"
              >
                {loadingPred ? (
                  t("home.analyzingIssue")
                ) : (
                  <>
                    <Sparkles size={17} />
                    {t("home.analyzeMyIssue")}
                    <ArrowRight size={17} />
                  </>
                )}
              </button>
            </form>

            {prediction && (
              <div className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50 p-5">
                <div className="flex items-center gap-2 text-emerald-800 mb-3">
                  <CheckCircle2 size={20} />

                  <span className="font-extrabold text-sm">
                    {t("home.analysisCompleted")}
                  </span>
                </div>

                <p className="text-sm text-slate-600">
                  {t("home.predictedServiceCategory")}
                </p>

                <h4 className="text-xl font-black text-[#102C26] mt-1">
                  {formatCategory(prediction.category_slug, prediction.predicted_category)}
                </h4>

                <p className="text-xs text-emerald-800 mt-3">
                  {t("common.confidence")}: {(Number(prediction.confidence) * 100).toFixed(1)}%
                </p>

                <p className="text-xs text-slate-500 mt-1">
                  {t("common.model")}: {prediction.model_used}
                </p>
              </div>
            )}

            {error && (
              <div className="mt-4 rounded-xl bg-red-50 border border-red-100 p-4 text-sm text-red-700">
                {error}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* WHY GRUHASEVA */}
      <section id="why-us" className="py-24">
        <div className="max-w-7xl mx-auto px-5 lg:px-8">
          <div className="text-center mb-14">
            <p className="text-xs font-extrabold tracking-[3px] text-emerald-700 mb-3">
              {t("home.advantageEyebrow")}
            </p>

            <h2 className="text-3xl lg:text-4xl font-black text-[#102C26]">
              {t("home.moreThanServices")}
            </h2>

            <p className="text-sm text-slate-500 mt-4 max-w-2xl mx-auto leading-7">
              {t("home.advantageDesc")}
            </p>
          </div>

          <div className="grid md:grid-cols-3 gap-7">
            <FeatureCard
              icon={ShieldCheck}
              title={t("home.feat1Title")}
              description={t("home.feat1Desc")}
            />

            <FeatureCard
              icon={CalendarClock}
              title={t("home.feat2Title")}
              description={t("home.feat2Desc")}
            />

            <FeatureCard
              icon={Activity}
              title={t("home.feat3Title")}
              description={t("home.feat3Desc")}
            />
          </div>
        </div>
      </section>

      {/* CALL TO ACTION */}
      <section className="px-5 pb-20">
        <div className="max-w-7xl mx-auto bg-[#102C26] rounded-3xl p-10 lg:p-16 relative overflow-hidden">
          <div className="absolute right-0 top-0 w-80 h-80 bg-emerald-400/10 rounded-full blur-3xl" />

          <div className="relative flex flex-col lg:flex-row justify-between items-center gap-8">
            <div className="text-center lg:text-left">
              <p className="text-[#D6B66A] font-bold text-xs tracking-[3px] mb-4">
                {t("home.ctaEyebrow")}
              </p>

              <h2 className="text-3xl lg:text-4xl font-black text-white leading-tight">
                {t("home.ctaTitle1")}
                <br className="hidden sm:block" />
                {t("home.ctaTitle2")}
              </h2>

              <p className="text-slate-300 text-sm mt-4">
                {t("home.ctaDesc")}
              </p>
            </div>

            <Link
              to={user ? dashboardPath : "/register"}
              className="shrink-0 px-8 py-4 rounded-xl bg-[#D6B66A] text-[#102C26] font-extrabold text-sm hover:bg-[#E8CC87] transition flex items-center gap-3"
            >
              {t("nav.getStarted")} <ArrowRight size={18} />
            </Link>
          </div>
        </div>
      </section>

      {/* FOOTER */}
      <footer className="bg-[#0B211C] text-white pt-14 pb-8">
        <div className="max-w-7xl mx-auto px-5 lg:px-8">
          <div className="grid md:grid-cols-3 gap-10 pb-12 border-b border-white/10">
            <div>
              <h2 className="text-xl font-black">{t("brand.name")}</h2>

              <p className="text-[#D6B66A] text-xs font-bold tracking-widest mt-1">
                {t("brand.kannada")}
              </p>

              <p className="text-xs text-slate-400 mt-5 leading-7 max-w-sm">
                {t("home.footerDesc")}
              </p>
            </div>

            <div>
              <h3 className="font-bold mb-5">{t("home.footerExplore")}</h3>

              <div className="space-y-3 text-sm text-slate-400">
                <a href="#home" className="block hover:text-white">
                  {t("nav.home")}
                </a>

                <a href="#services" className="block hover:text-white">
                  {t("nav.services")}
                </a>

                <a href="#intelligence" className="block hover:text-white">
                  {t("nav.aiSolutions")}
                </a>

                <a href="#why-us" className="block hover:text-white">
                  {t("nav.aboutUs")}
                </a>
              </div>
            </div>

            <div>
              <h3 className="font-bold mb-5">{t("home.footerAccount")}</h3>

              <div className="space-y-3 text-sm text-slate-400">
                <Link to="/login" className="block hover:text-white">
                  {t("nav.signIn")}
                </Link>

                <Link to="/register" className="block hover:text-white">
                  {t("auth.createAccount")}
                </Link>

                <Link
                  to={user ? dashboardPath : "/login"}
                  className="block hover:text-white"
                >
                  {t("nav.dashboard")}
                </Link>
              </div>
            </div>
          </div>

          <div className="flex flex-wrap justify-between gap-4 pt-7 text-xs text-slate-500">
            <p>© {new Date().getFullYear()} {t("brand.name")}. {t("home.footerRights")}</p>

            <p>{t("brand.tagline")}</p>
          </div>
        </div>
      </footer>

      <ChatbotWidget />
    </div>
  );
}

/* REUSABLE FEATURE CARD */
function FeatureCard({ icon: Icon, title, description }) {
  return (
    <div className="group bg-white border border-slate-100 rounded-3xl p-8 hover:shadow-xl hover:-translate-y-2 transition-all duration-300">
      <div className="w-14 h-14 rounded-2xl bg-[#EDF5F0] flex items-center justify-center mb-7 group-hover:bg-[#102C26] transition-colors">
        <Icon
          size={27}
          className="text-emerald-800 group-hover:text-[#D6B66A] transition-colors"
        />
      </div>

      <h3 className="text-lg font-extrabold text-[#102C26]">{title}</h3>

      <p className="text-sm text-slate-500 mt-3 leading-7">{description}</p>
    </div>
  );
}
