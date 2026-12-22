import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import {
  ArrowRight,
  ArrowLeft,
  Eye,
  EyeOff,
  ShieldCheck,
  Sparkles,
  House,
  LockKeyhole,
  Mail,
  CheckCircle2,
} from "lucide-react";

const DEMO_ACCOUNTS = [
  {
    label: "Customer",
    name: "Ananya",
    email: "ananya@gruhaseva.in",
    pass: "Customer@123",
  },
  {
    label: "Provider",
    name: "Ramesh",
    email: "ramesh.plumbing@gruhaseva.in",
    pass: "Provider@123",
  },
  {
    label: "Administrator",
    name: "Operations",
    email: "admin@gruhaseva.in",
    pass: "Admin@123",
  },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const doLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const user = await login(email, password);

      navigate(
        user.role === "admin"
          ? "/admin"
          : user.role === "provider"
            ? "/provider"
            : "/customer",
      );
    } catch (err) {
      setError(err.response?.data?.detail || "Login failed. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="min-h-screen bg-[#f5f3ec] flex items-center justify-center p-4 md:p-8">
      <div className="w-full max-w-6xl grid lg:grid-cols-2 bg-white rounded-[28px] overflow-hidden shadow-2xl border border-[#e9e5d9]">
        {/* LEFT BRAND PANEL */}

        <section className="relative hidden lg:flex flex-col justify-between overflow-hidden bg-[#102d25] text-white p-12 xl:p-16">
          <div className="absolute -top-32 -right-32 w-96 h-96 rounded-full border border-[#d5b779]/20" />
          <div className="absolute -bottom-40 -left-32 w-96 h-96 rounded-full border border-[#d5b779]/20" />

          <div className="relative z-10">
            <Link to="/" className="inline-flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-[#d5b779] flex items-center justify-center text-[#102d25]">
                <House size={25} strokeWidth={2.2} />
              </div>

              <div>
                <h1 className="text-2xl font-bold tracking-wide">GRUHASEVA</h1>
                <p className="text-xs text-[#d5b779] tracking-widest">
                  ಗೃಹಸೇವೆ
                </p>
              </div>
            </Link>

            <div className="mt-24 max-w-md">
              <div className="inline-flex items-center gap-2 rounded-full border border-[#d5b779]/30 bg-white/5 px-4 py-2 text-xs font-semibold text-[#e5c990]">
                <Sparkles size={14} />
                SMART HOME SERVICES
              </div>

              <h2 className="mt-8 text-5xl xl:text-6xl leading-[1.12] font-bold tracking-tight">
                Welcome to
                <span className="block text-[#d5b779] mt-2">
                  Smarter Living.
                </span>
              </h2>

              <p className="mt-7 text-base leading-8 text-[#d4ded8]">
                Your home deserves intelligent care. Connect with trusted
                professionals, manage household services and experience smarter
                maintenance with GRUHASEVA.
              </p>
            </div>
          </div>

          {/* FEATURE CARD */}

          <div className="relative z-10 rounded-2xl border border-white/10 bg-white/[0.07] backdrop-blur-xl p-6">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-[#d5b779]/15 flex items-center justify-center text-[#d5b779]">
                <ShieldCheck size={21} />
              </div>

              <div>
                <p className="font-semibold text-sm">
                  Your home, our responsibility.
                </p>
                <p className="text-xs text-[#b8c9bf] mt-1">
                  Intelligent home service management
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-[#d5b779] text-xl font-bold">AI</p>
                <p className="text-xs text-[#b8c9bf] mt-1">Smart assistance</p>
              </div>

              <div>
                <p className="text-[#d5b779] text-xl font-bold">24/7</p>
                <p className="text-xs text-[#b8c9bf] mt-1">Home care access</p>
              </div>
            </div>
          </div>

          <p className="relative z-10 text-xs text-[#9fb3a7] mt-8">
            © 2026 GRUHASEVA. Smart Home Services. Intelligent Solutions.
          </p>
        </section>

        {/* RIGHT LOGIN PANEL */}

        <section className="flex items-center justify-center px-5 py-12 sm:px-10 lg:px-14">
          <div className="w-full max-w-md">
            <Link
              to="/"
              className="inline-flex items-center gap-2 text-sm font-medium text-[#66756d] hover:text-[#b08b4e] transition mb-10"
            >
              <ArrowLeft size={16} />
              Back to home
            </Link>

            {/* MOBILE BRAND */}

            <div className="lg:hidden flex items-center gap-3 mb-10">
              <div className="w-11 h-11 rounded-xl bg-[#153b30] flex items-center justify-center text-[#d5b779]">
                <House size={23} />
              </div>

              <div>
                <h2 className="text-xl font-bold text-[#153b30]">GRUHASEVA</h2>
                <p className="text-xs text-[#b08b4e]">ಗೃಹಸೇವೆ</p>
              </div>
            </div>

            <div className="mb-8">
              <div className="inline-flex items-center gap-2 rounded-full bg-[#edf2ed] px-3 py-1.5 text-xs font-semibold text-[#315d48] mb-5">
                <ShieldCheck size={14} />
                SECURE ACCOUNT ACCESS
              </div>

              <h2 className="text-3xl sm:text-4xl font-bold tracking-tight text-[#17392e]">
                Welcome back.
              </h2>

              <p className="mt-3 text-sm leading-6 text-[#7b827b]">
                Sign in to continue your smarter home care journey.
              </p>
            </div>

            {/* ERROR MESSAGE */}

            {error && (
              <div
                role="alert"
                className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            {/* LOGIN FORM */}

            <form onSubmit={doLogin} className="space-y-5">
              <div>
                <label className="block text-sm font-semibold text-[#35483d] mb-2">
                  Email address
                </label>

                <div className="relative">
                  <Mail
                    size={18}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-[#929b91]"
                  />

                  <input
                    type="email"
                    required
                    autoComplete="email"
                    placeholder="Enter your email address"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full rounded-xl border border-[#e3e6de] bg-[#fafbf8] py-3.5 pl-12 pr-4 text-sm text-[#243a2e] outline-none transition placeholder:text-[#a5aaa3] focus:border-[#a88a53] focus:ring-4 focus:ring-[#d5b779]/15"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-semibold text-[#35483d] mb-2">
                  Password
                </label>

                <div className="relative">
                  <LockKeyhole
                    size={18}
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-[#929b91]"
                  />

                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full rounded-xl border border-[#e3e6de] bg-[#fafbf8] py-3.5 pl-12 pr-12 text-sm text-[#243a2e] outline-none transition placeholder:text-[#a5aaa3] focus:border-[#a88a53] focus:ring-4 focus:ring-[#d5b779]/15"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    aria-label={
                      showPassword ? "Hide password" : "Show password"
                    }
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-[#929b91] hover:text-[#17392e]"
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="group w-full flex items-center justify-center gap-3 rounded-xl bg-[#17392e] py-4 text-sm font-bold text-white shadow-lg shadow-[#17392e]/15 transition hover:bg-[#244c3d] hover:-translate-y-0.5 disabled:opacity-60 disabled:cursor-not-allowed"
              >
                {loading ? "Signing in..." : "Sign In to Your Account"}

                {!loading && (
                  <ArrowRight
                    size={18}
                    className="transition-transform group-hover:translate-x-1"
                  />
                )}
              </button>
            </form>

            {/* DEMO ACCOUNTS */}

            <div className="mt-9">
              <div className="flex items-center gap-3 mb-4">
                <div className="h-px flex-1 bg-[#e9e9e2]" />
                <span className="text-[10px] font-bold tracking-[0.15em] text-[#969c93] uppercase">
                  Demo accounts
                </span>
                <div className="h-px flex-1 bg-[#e9e9e2]" />
              </div>

              <div className="space-y-2">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    onClick={() => {
                      setEmail(acc.email);
                      setPassword(acc.pass);
                      setError("");
                    }}
                    className="group w-full flex items-center justify-between gap-3 rounded-xl border border-[#e9e9e2] bg-[#fafbf8] px-4 py-3 text-left transition hover:border-[#c6a76c] hover:bg-[#f5f3ec]"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#294437]">
                        {acc.label}
                        <span className="font-normal text-[#8b938a]">
                          {" "}
                          — {acc.name}
                        </span>
                      </p>

                      <p className="text-xs text-[#92998f] mt-1 truncate">
                        {acc.email}
                      </p>
                    </div>

                    <CheckCircle2
                      size={18}
                      className="shrink-0 text-[#b59a63] opacity-60 group-hover:opacity-100"
                    />
                  </button>
                ))}
              </div>

              <p className="text-[11px] text-[#92998f] mt-3 text-center">
                Select a demo account to automatically fill its credentials.
              </p>
            </div>

            {/* REGISTER LINK */}

            <div className="mt-8 pt-6 border-t border-[#eeeee8] text-center">
              <p className="text-sm text-[#7b827b]">
                New to GRUHASEVA?{" "}
                <Link
                  to="/register"
                  className="font-bold text-[#a17e43] hover:text-[#17392e] transition"
                >
                  Create an account
                </Link>
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
