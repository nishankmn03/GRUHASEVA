import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Bell, LogOut, Menu, X } from "lucide-react";
import { useAuth } from "../context/AuthContext";
import { useLanguage } from "../context/LanguageContext";
import { useWebSocket } from "../hooks/useWebSocket";
import api from "../services/api";
import ChatbotWidget from "../components/ChatbotWidget";
import LanguageSwitcher from "../components/LanguageSwitcher";

export default function DashboardLayout({ title, navItems, children }) {
  const { user, logout } = useAuth();
  const { t, formatRole } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();
  const [notifications, setNotifications] = useState([]);
  const [showNotifs, setShowNotifs] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);

  const loadNotifications = useCallback(() => {
    api
      .get("/notifications")
      .then((res) => setNotifications(res.data))
      .catch(() => {});
  }, []);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  useWebSocket(
    useCallback(
      (evt) => {
        if (evt?.type === "booking_created" || evt?.type === "booking_status_updated") {
          loadNotifications();
        }
      },
      [loadNotifications]
    )
  );

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markRead = async (id) => {
    await api.put(`/notifications/${id}/read`);
    loadNotifications();
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col">
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenu(!mobileMenu)}
              aria-label={t("nav.menu")}
              className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100"
            >
              {mobileMenu ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
            <Link to="/" className="flex items-center gap-2 min-w-0">
              <img src="/logo.png" alt="GRUHASEVA Logo" className="w-9 h-9 rounded-xl object-cover border border-slate-200 shrink-0" />
              <div className="truncate">
                <div className="text-sm font-extrabold tracking-tight text-slate-900">
                  {t("brand.name")} <span className="text-indigo-600">{t("brand.kannada")}</span>
                </div>
                <div className="text-[11px] text-slate-500 truncate">{title}</div>
              </div>
            </Link>
          </div>

          <nav className="hidden md:flex items-center gap-1">
            {navItems.map((item) => {
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold transition ${
                    active
                      ? "bg-indigo-50 text-indigo-700"
                      : "text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 sm:gap-3 relative shrink-0">
            <LanguageSwitcher />

            <button
              onClick={() => setShowNotifs(!showNotifs)}
              aria-label={t("nav.notifications")}
              className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 bg-rose-600 text-white text-[10px] font-bold w-4 h-4 rounded-full flex items-center justify-center">
                  {unreadCount}
                </span>
              )}
            </button>

            {showNotifs && (
              <div className="absolute right-0 top-12 w-80 bg-white rounded-xl border border-slate-200 shadow-xl p-3 z-50 max-h-80 overflow-y-auto">
                <div className="text-xs font-bold text-slate-800 mb-2">{t("nav.notifications")}</div>
                {notifications.length === 0 ? (
                  <div className="text-xs text-slate-500 py-4 text-center">{t("nav.noNotifications")}</div>
                ) : (
                  notifications.slice(0, 8).map((n) => (
                    <div
                      key={n.id}
                      onClick={() => markRead(n.id)}
                      className={`p-2 rounded-lg mb-1.5 cursor-pointer text-xs ${
                        n.is_read ? "bg-slate-50 text-slate-600" : "bg-indigo-50 text-slate-900"
                      }`}
                    >
                      <div className="font-semibold">{n.title}</div>
                      <div className="text-[11px] opacity-85">{n.message}</div>
                    </div>
                  ))
                )}
              </div>
            )}

            <div className="hidden sm:block text-right">
              <div className="text-xs font-semibold text-slate-800">{user?.full_name}</div>
              <div className="text-[10px] uppercase tracking-wider text-indigo-600 font-bold">
                {formatRole(user?.role)}
              </div>
            </div>

            <button
              onClick={handleLogout}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">{t("nav.logout")}</span>
            </button>
          </div>
        </div>

        {mobileMenu && (
          <div className="md:hidden border-t border-slate-200 px-4 py-2 space-y-1 bg-white">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenu(false)}
                className="block px-3 py-2 rounded-lg text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                {item.label}
              </Link>
            ))}
          </div>
        )}
      </header>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6">{children}</main>
      <ChatbotWidget />
    </div>
  );
}
