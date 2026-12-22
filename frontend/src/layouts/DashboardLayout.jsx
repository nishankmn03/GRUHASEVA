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
} from "lucide-react";

import { useAuth } from "../context/AuthContext";
import { useWebSocket } from "../hooks/useWebSocket";
import api from "../services/api";
import ChatbotWidget from "../components/ChatbotWidget";

export default function DashboardLayout({ title, navItems, children }) {
  const { user, logout } = useAuth();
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
        if (
          evt?.type === "booking_created" ||
          evt?.type === "booking_status_updated"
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
          <div className="h-[78px] flex items-center justify-between">
            {/* Brand */}
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileMenu(!mobileMenu)}
                className="lg:hidden p-2 rounded-xl hover:bg-white/10"
                aria-label="Toggle navigation"
              >
                {mobileMenu ? <X size={21} /> : <Menu size={21} />}
              </button>

              <Link to="/" className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-2xl bg-[#e8c98c] flex items-center justify-center shadow-md">
                  <House className="w-6 h-6 text-[#123c2d]" />
                </div>

                <div>
                  <h1 className="text-lg sm:text-xl font-extrabold tracking-tight">
                    GRUHASEVA
                    <span className="text-[#e8c98c] ml-1.5">ಗೃಹಸೇವೆ</span>
                  </h1>

                  <p className="text-[10px] uppercase tracking-[2.5px] text-emerald-100/70">
                    Smart Home Services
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
            <div className="flex items-center gap-3 relative">
              {/* Notifications */}
              <button
                onClick={() => setShowNotifs(!showNotifs)}
                className="relative p-3 rounded-xl hover:bg-white/10 transition"
                aria-label="Notifications"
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
                <div className="absolute right-0 top-14 w-[320px] max-w-[90vw] bg-white text-[#202c25] rounded-2xl border border-[#e9e5da] shadow-2xl p-4 z-50">
                  <div className="flex justify-between items-center mb-4">
                    <h3 className="font-bold text-sm">Notifications</h3>

                    <span className="text-[11px] text-[#8b927f]">
                      {unreadCount} unread
                    </span>
                  </div>

                  {notifications.length === 0 ? (
                    <div className="py-8 text-center">
                      <Bell className="mx-auto mb-2 text-[#a6ad9f]" />
                      <p className="text-sm text-slate-500">
                        You're all caught up!
                      </p>
                    </div>
                  ) : (
                    notifications.slice(0, 8).map((n) => (
                      <button
                        key={n.id}
                        onClick={() => markRead(n.id)}
                        className={`w-full text-left p-3 rounded-xl mb-2 transition ${
                          n.is_read
                            ? "bg-[#f7f7f2]"
                            : "bg-[#edf4ed] border border-[#dce9dc]"
                        }`}
                      >
                        <p className="font-bold text-xs">{n.title}</p>

                        <p className="text-[11px] text-slate-600 mt-1">
                          {n.message}
                        </p>
                      </button>
                    ))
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
                    {user?.role}
                  </p>
                </div>
              </div>

              {/* Logout */}
              <button
                onClick={handleLogout}
                className="flex items-center gap-2 px-3 sm:px-4 py-2.5 rounded-xl bg-white/10 hover:bg-[#e8c98c] hover:text-[#123c2d] transition font-semibold text-xs"
              >
                <LogOut size={16} />
                <span className="hidden sm:inline">Logout</span>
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
      <main className="max-w-[1600px] mx-auto w-full px-4 sm:px-6 lg:px-10 py-8">
        {/* Page Heading */}
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs text-[#849084] mb-2">
              <span>GRUHASEVA</span>
              <ChevronRight size={13} />
              <span className="text-[#397252] font-semibold">Dashboard</span>
            </div>

            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-[#183c2d]">
              {title}
            </h2>

            <p className="text-sm text-[#7b867a] mt-1">
              Manage your home service activities with intelligence.
            </p>
          </div>

          <div className="hidden md:flex items-center gap-2 px-4 py-3 bg-white border border-[#e9e5da] rounded-2xl shadow-sm">
            <Sparkles size={17} className="text-[#b58c43]" />

            <span className="text-xs font-semibold text-[#48634e]">
              Intelligent Home Services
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
