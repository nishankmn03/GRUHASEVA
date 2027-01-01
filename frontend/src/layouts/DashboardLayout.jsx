import { useCallback, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import {
  Bell,
  LogOut,
  Menu,
  X,
  House,
  ChevronRight,
  Sparkles,
  CircleUserRound,
  MapPin,
  ExternalLink,
} from "lucide-react";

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
    const onRefresh = () => loadNotifications();
    window.addEventListener("gruhaseva:refresh-notifications", onRefresh);
    return () => window.removeEventListener("gruhaseva:refresh-notifications", onRefresh);
  }, [loadNotifications]);

  useWebSocket(
    useCallback(
      (evt) => {
        if (
          evt?.type === "booking_created" ||
          evt?.type === "booking_status_updated" ||
          evt?.type === "review_submitted" ||
          evt?.type === "chat_message" ||
          evt?.type === "complaint_created" ||
          evt?.type === "complaint_updated"
        ) {
          loadNotifications();
        }
      },
      [loadNotifications],
    ),
  );

  const unreadCount = notifications.filter((n) => !n.is_read).length;

  const markRead = async (id) => {
    try {
      await api.put(`/notifications/${id}/read`);
      loadNotifications();
    } catch {
      // Notification update failed.
    }
  };

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="min-h-screen bg-[#f7f7f2] text-[#202c25]">
      {/* Premium Header */}
      <header className="sticky top-0 z-40 bg-[#123c2d] text-white shadow-lg shadow-emerald-950/10">
        <div className="max-w-[1600px] mx-auto px-5 lg:px-10">
          <div className="h-[78px] flex items-center justify-between gap-2">
            {/* Brand */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => setMobileMenu(!mobileMenu)}
                className="lg:hidden p-2 rounded-xl hover:bg-white/10"
                aria-label={t("nav.toggleNav")}
              >
                {mobileMenu ? <X size={21} /> : <Menu size={21} />}
              </button>

              <Link to="/" className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-2xl bg-[#e8c98c] flex items-center justify-center shadow-md shrink-0">
                  <House className="w-6 h-6 text-[#123c2d]" />
                </div>

                <div className="truncate">
                  <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">
                    {t("brand.name")}
                    <span className="text-[#e8c98c] ml-1.5">{t("brand.kannada")}</span>
                  </h1>

                  <p className="text-[10px] uppercase tracking-[2.5px] text-emerald-100/70">
                    {t("nav.smartHomeServices")}
                  </p>
                </div>
              </Link>
            </div>

            {/* Desktop Navigation */}
            <nav className="hidden lg:flex items-center gap-2">
              {navItems.map((item) => {
                const active = location.pathname === item.to;

                return (
                  <Link
                    key={item.to}
                    to={item.to}
                    className={`px-5 py-3 rounded-xl text-sm font-semibold transition-all ${
                      active
                        ? "bg-white/15 text-[#e8c98c]"
                        : "text-emerald-50/80 hover:bg-white/10 hover:text-white"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            {/* User Actions */}
            <div className="flex items-center gap-2 sm:gap-3 relative shrink-0">
              <LanguageSwitcher variant="dark" />

              {/* Notifications */}
              <button
                onClick={() => setShowNotifs(!showNotifs)}
                className="relative p-3 rounded-xl hover:bg-white/10 transition cursor-pointer"
                aria-label={t("nav.notifications")}
              >
                <Bell size={20} />

                {unreadCount > 0 && (
                  <span className="absolute top-1 right-1 min-w-4 h-4 px-1 rounded-full bg-[#e8c98c] text-[#123c2d] text-[10px] font-extrabold flex items-center justify-center">
                    {unreadCount}
                  </span>
                )}
              </button>

              {/* Notification Panel */}
              {showNotifs && (
                <div className="absolute right-0 top-14 w-[350px] max-w-[92vw] max-h-96 overflow-y-auto bg-white text-[#202c25] rounded-2xl border border-[#e9e5da] shadow-2xl p-4 z-50">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="font-bold text-sm">{t("nav.notifications")}</h3>

                    <span className="text-[11px] text-[#8b927f]">
                      {t("nav.unreadCount", { count: unreadCount })}
                    </span>
                  </div>

                  {notifications.length === 0 ? (
                    <div className="py-8 text-center">
                      <Bell className="mx-auto mb-2 text-[#a6ad9f]" />
                      <p className="text-sm text-slate-500">
                        {t("nav.allCaughtUp")}
                      </p>
                    </div>
                  ) : (
                    notifications.slice(0, 10).map((n) => {
                      const urlMatch = (n.message || "").match(/https?:\/\/\S+/);
                      const mapUrl = urlMatch ? urlMatch[0] : null;
                      const cleanText = mapUrl
                        ? n.message.replace(/\s*\|\s*Map:\s*https?:\/\/\S+/i, "").replace(mapUrl, "").trim()
                        : n.message;
                      return (
                        <div
                          key={n.id}
                          role="button"
                          tabIndex={0}
                          onClick={() => markRead(n.id)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") markRead(n.id);
                          }}
                          className={`w-full text-left p-3 rounded-xl mb-2 transition cursor-pointer ${
                            n.is_read
                              ? "bg-[#f7f7f2]"
                              : "bg-[#edf4ed] border border-[#dce9dc]"
                          }`}
                        >
                          <p className="font-bold text-xs">{n.title}</p>

                          <p className="text-[11px] text-slate-600 mt-1 break-words">
                            {cleanText}
                          </p>

                          {mapUrl && (
                            <a
                              href={mapUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              onClick={(e) => e.stopPropagation()}
                              className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[#123c2d] text-white hover:bg-[#1a523e] text-[11px] font-semibold"
                            >
                              <MapPin size={12} />
                              Open Location Link
                              <ExternalLink size={11} />
                            </a>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              )}

              {/* User Profile */}
              <div className="hidden sm:flex items-center gap-2 pl-3 border-l border-white/20">
                <div className="w-9 h-9 rounded-full bg-[#e8c98c] flex items-center justify-center">
                  <CircleUserRound className="text-[#123c2d]" size={21} />
                </div>

                <div className="text-left">
                  <p className="text-xs font-bold max-w-28 truncate">
                    {user?.full_name}
                  </p>

                  <p className="text-[10px] text-[#e8c98c] uppercase tracking-wider">
                    {formatRole(user?.role)}
                  </p>
                </div>
              </div>

              {/* Logout */}
              <button
                onClick={handleLogout}
                className="flex items-center gap-2 px-3 sm:px-4 py-2.5 rounded-xl bg-white/10 hover:bg-[#e8c98c] hover:text-[#123c2d] transition font-semibold text-xs cursor-pointer"
              >
                <LogOut size={16} />
                <span className="hidden sm:inline">{t("nav.logout")}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Mobile Navigation */}
        {mobileMenu && (
          <div className="lg:hidden bg-[#0e3024] border-t border-white/10 px-5 py-4 space-y-2">
            {navItems.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileMenu(false)}
                className="flex items-center justify-between p-3 rounded-xl hover:bg-white/10 text-sm font-semibold"
              >
                {item.label}
                <ChevronRight size={17} />
              </Link>
            ))}
          </div>
        )}
      </header>

      {/* Dashboard Content */}
      <main className="max-w-6xl mx-auto w-full px-4 sm:px-6 py-6 pb-24">
        {/* Page Heading */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#849084] mb-2">
              <span>{t("brand.name")}</span>
              <ChevronRight size={13} />
              <span className="text-[#397252] font-semibold">{t("nav.dashboard")}</span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#183c2d]">
              {title}
            </h2>

            <p className="text-sm text-[#7b867a] mt-1">
              {t("nav.manageSub")}
            </p>
          </div>

          <div className="hidden md:flex items-center gap-2 px-4 py-3 bg-white border border-[#e9e5da] rounded-2xl shadow-sm">
            <Sparkles size={17} className="text-[#b58c43]" />

            <span className="text-xs font-semibold text-[#48634e]">
              {t("nav.intelligentServices")}
            </span>
          </div>
        </div>

        {children}
      </main>

      {/* AI Assistant */}
      <ChatbotWidget />
    </div>
  );
}
