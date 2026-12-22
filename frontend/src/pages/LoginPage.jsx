import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const DEMO_ACCOUNTS = [
  { label: "Customer (Ananya)", email: "ananya@gruhaseva.in", pass: "Customer@123" },
  { label: "Provider (Ramesh)", email: "ramesh.plumbing@gruhaseva.in", pass: "Provider@123" },
  { label: "Admin (Operations)", email: "admin@gruhaseva.in", pass: "Admin@123" },
];

export default function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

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
            : "/customer"
      );
    } catch (err) {
      setError(err.response?.data?.detail || "Login failed");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center px-4">
      <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 shadow-lg p-7">
        <div className="text-center mb-6">
          <Link to="/" className="text-xl font-extrabold text-slate-900">
            GRUHASEVA <span className="text-indigo-600">ಗೃಹಸೇವೆ</span>
          </Link>
          <p className="text-xs text-slate-500 mt-1">Sign in to your account</p>
        </div>

        {error && (
          <div className="mb-4 p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium">
            {error}
          </div>
        )}

        <form onSubmit={doLogin} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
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
            className="w-full py-2.5 rounded-xl bg-indigo-600 text-white text-sm font-semibold hover:bg-indigo-700 cursor-pointer"
          >
            {loading ? "Signing in..." : "Sign In"}
          </button>
        </form>

        <div className="mt-6 pt-4 border-t border-slate-200">
          <div className="text-[11px] font-bold uppercase text-slate-400 mb-2">
            Quick Fill Demo Credentials
          </div>
          <div className="grid gap-1.5">
            {DEMO_ACCOUNTS.map((acc) => (
              <button
                key={acc.email}
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword(acc.pass);
                }}
                className="text-left px-3 py-1.5 rounded-lg bg-slate-50 hover:bg-indigo-50 text-xs text-slate-700 cursor-pointer"
              >
                <span className="font-semibold">{acc.label}</span> — {acc.email}
              </button>
            ))}
          </div>
        </div>

        <p className="text-center text-xs text-slate-500 mt-5">
          New to GRUHASEVA?{" "}
          <Link to="/register" className="text-indigo-600 font-semibold">
            Create an account
          </Link>
        </p>
      </div>
    </div>
  );
}
