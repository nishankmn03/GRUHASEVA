import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import LanguageSwitcher from "../components/LanguageSwitcher";

const DEMO_ACCOUNTS = [
  { labelKey: "auth.demoCustomer", email: "ananya@gruhaseva.in", pass: "Customer@123" },
  { labelKey: "auth.demoProvider", email: "ramesh.plumbing@gruhaseva.in", pass: "Provider@123" },
  { labelKey: "auth.demoAdmin", email: "admin@gruhaseva.in", pass: "Admin@123" },
];

export default function LoginPage() {
  const { login } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const doLogin = async (e) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      setError(t("auth.validationRequired"));
      return;
    }
    setError("");
    setLoading(true);
    try {
      const user = await login(email, password);
      navigate(
        user.role === "admin"
          ? "/admin"
          : user.role === "provider"
            ? "/provider"
            : "/customer"
      );
    } catch (err) {
      setError(err.response?.data?.detail || t("auth.loginFailed"));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center px-4 py-8">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-lg p-7">
        <div className="flex justify-end mb-3">
          <LanguageSwitcher />
        </div>
        <div className="text-center mb-6">
          <Link to="/" className="text-xl font-extrabold text-slate-900">
            {t("brand.name")} <span className="text-indigo-600">{t("brand.kannada")}</span>
          </Link>
          <p className="text-xs text-slate-500 mt-1">{t("auth.signInTitle")}</p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium">
            {error}
          </div>
        )}

        <form onSubmit={doLogin} noValidate className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {t("common.email")}
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t("auth.emailPlaceholder")}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">
              {t("common.password")}
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 cursor-pointer disabled:opacity-50"
          >
            {loading ? t("auth.signingIn") : t("auth.signInBtn")}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-slate-200">
          <div className="text-[11px] font-bold uppercase text-slate-400 mb-2">
            {t("auth.quickFill")}
          </div>
          <div className="grid gap-1.5">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword(acc.pass);
                  setError("");
                }}
                className="text-left px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-indigo-50 text-xs text-slate-700 cursor-pointer"
              >
                <span className="font-semibold">{t(acc.labelKey)}</span> — {acc.email}
              </button>
            ))}
          </div>
        </div>

        <p className="text-center text-xs text-slate-500 mt-5">
          {t("auth.newToGruhaseva")}{" "}
          <Link to="/register" className="text-indigo-600 font-semibold">
            {t("auth.createAccount")}
          </Link>
        </p>
      </div>
    </div>
  );
}
