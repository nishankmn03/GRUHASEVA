import { useCallback, useEffect, useState } from "react";
import { Briefcase, Clock, ShieldCheck, Star, IndianRupee, Globe, MessageCircle } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import LanguageSwitcher from "../../components/LanguageSwitcher";
import { useLanguage } from "../../context/LanguageContext";
import { useWebSocket } from "../../hooks/useWebSocket";
import api from "../../services/api";

export default function ProviderDashboard() {
  const { t, formatStatus, language } = useLanguage();
  const [dashboard, setDashboard] = useState(null);
  const [bookings, setBookings] = useState([]);
  const [availability, setAvailability] = useState([]);
  const [services, setServices] = useState([]);
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");
  const [svcAttach, setSvcAttach] = useState({
    service_id: "",
    custom_price: 450,
  });
  const [verDoc, setVerDoc] = useState({
    document_type: "Aadhaar",
    document_number_masked: "XXXX-XXXX-1234",
  });
  const [statusMsg, setStatusMsg] = useState(null);

  const navItems = [{ to: "/provider", label: t("nav.providerDashboard") }];
  const dateLocale = language === "kn" ? "kn-IN" : "en-IN";

  const loadData = useCallback(async () => {
    try {
      const [dashRes, bkRes, availRes, svcRes, convRes] = await Promise.all([
        api.get("/providers/me/dashboard"),
        api.get("/bookings"),
        api.get("/providers/availability"),
        api.get("/services"),
        api.get("/conversations"),
      ]);
      setDashboard(dashRes.data);
      setBookings(bkRes.data);
      setAvailability(availRes.data);
      setServices(svcRes.data);
      setConversations(convRes.data || []);
      if (!activeConvId && (convRes.data || []).length > 0) {
        const firstId = convRes.data[0].id;
        setActiveConvId(firstId);
        const msgRes = await api.get(`/conversations/${firstId}/messages`);
        setChatMessages(msgRes.data || []);
      }
    } catch {
      // handled silently
    }
  }, [activeConvId]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useWebSocket(
    useCallback(
      (evt) => {
        if (evt?.type === "booking_created" || evt?.type === "review_submitted") {
          loadData();
        }
        if (evt?.type === "chat_message" && evt.payload?.conversation_id === activeConvId) {
          setChatMessages((prev) =>
            prev.some((m) => m.id === evt.payload.id) ? prev : [...prev, evt.payload],
          );
        }
      },
      [loadData, activeConvId],
    ),
  );

  const handleStartCustomerChat = async (customerId, bookingId = null) => {
    try {
      const res = await api.post("/conversations", { customer_id: Number(customerId), booking_id: bookingId });
      setActiveConvId(res.data.id);
      const msgs = await api.get(`/conversations/${res.data.id}/messages`);
      setChatMessages(msgs.data || []);
      loadData();
    } catch {
      setStatusMsg({ key: "provider.actionFailed" });
    }
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || !activeConvId) return;
    try {
      const res = await api.post(`/conversations/${activeConvId}/messages`, { content: chatInput });
      setChatMessages((prev) => (prev.some((m) => m.id === res.data.id) ? prev : [...prev, res.data]));
      setChatInput("");
    } catch {
      setStatusMsg({ key: "provider.actionFailed" });
    }
  };

  const updateBookingStatus = async (bookingId, status) => {
    try {
      await api.put(`/bookings/${bookingId}/status`, { status });
      loadData();
    } catch {
      setStatusMsg({ key: "provider.actionFailed" });
    }
  };

  const toggleOverallAvailability = async () => {
    if (!dashboard?.profile) return;
    try {
      await api.put("/providers/profile", {
        is_available: !dashboard.profile.is_available,
      });
      loadData();
    } catch {
      setStatusMsg({ key: "provider.actionFailed" });
    }
  };

  const handleAttachService = async (e) => {
    e.preventDefault();
    if (!svcAttach.service_id) return;
    try {
      await api.post("/providers/services", {
        service_id: Number(svcAttach.service_id),
        custom_price: Number(svcAttach.custom_price),
      });
      setStatusMsg({ key: "provider.serviceUpdated" });
      loadData();
    } catch {
      setStatusMsg({ key: "provider.actionFailed" });
    }
  };

  const handleSubmitVerification = async (e) => {
    e.preventDefault();
    try {
      await api.post("/providers/verification", null, { params: verDoc });
      setStatusMsg({ key: "provider.verificationSubmitted" });
      loadData();
    } catch {
      setStatusMsg({ key: "provider.actionFailed" });
    }
  };

  const prof = dashboard?.profile;
  const metrics = dashboard?.metrics;

  return (
    <DashboardLayout title={t("provider.portalTitle")} navItems={navItems}>
      {metrics && prof && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="text-xs text-slate-500">{t("provider.totalEarnings")}</div>
            <div className="text-2xl font-extrabold text-slate-900 flex items-center gap-1 mt-1">
              <IndianRupee className="w-5 h-5 text-emerald-600" />{" "}
              {metrics.total_earnings_inr}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="text-xs text-slate-500">{t("provider.completedJobs")}</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">
              {metrics.completed_bookings} / {metrics.total_bookings}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="text-xs text-slate-500">{t("provider.averageRating")}</div>
            <div className="text-2xl font-extrabold text-amber-600 flex items-center gap-1 mt-1">
              <Star className="w-5 h-5 fill-amber-400" /> {prof.average_rating}{" "}
              ({prof.total_reviews})
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between">
            <div className="text-xs text-slate-500">
              {t("provider.verification")}:{" "}
              <b>{formatStatus(prof.verification_status)}</b>
            </div>
            <button
              onClick={toggleOverallAvailability}
              className={`mt-2 px-3 py-1.5 rounded-xl text-xs font-bold cursor-pointer ${
                prof.is_available
                  ? "bg-emerald-600 text-white"
                  : "bg-slate-200 text-slate-700"
              }`}
            >
              {prof.is_available
                ? t("provider.onlineAvailable")
                : t("provider.currentlyUnavailable")}
            </button>
          </div>
        </div>
      )}

      {statusMsg && (
        <div className="mb-4 p-3 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold">
          {statusMsg.raw || t(statusMsg.key)}
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-4">
            <Briefcase className="w-4 h-4 text-emerald-600" />{" "}
            {t("provider.bookingRequests")}
          </h2>
          {bookings.length === 0 ? (
            <div className="text-xs text-slate-500 py-4">{t("provider.noBookings")}</div>
          ) : (
            <div className="space-y-3">
              {bookings.map((b) => (
                <div
                  key={b.id}
                  className="p-4 rounded-xl border border-slate-200"
                >
                  <div className="flex flex-wrap justify-between items-start gap-2">
                    <div>
                      <div className="text-xs font-bold text-emerald-600">
                        {b.booking_code}
                      </div>
                      <div className="font-bold text-sm text-slate-900">
                        {b.service_name} — {b.customer_name}
                      </div>
                      <div className="text-xs text-slate-500">
                        {new Date(b.scheduled_at).toLocaleString(dateLocale)} ·{" "}
                        {b.service_address}
                      </div>
                      {b.issue_description && (
                        <div className="text-xs text-slate-600 mt-1">
                          {t("provider.issueLabel")}: {b.issue_description}
                        </div>
                      )}
                    </div>
                    <div className="text-right">
                      <span className="px-2 py-0.5 rounded-full bg-slate-100 text-xs font-bold">
                        {formatStatus(b.status)}
                      </span>
                      <div className="font-bold text-sm mt-1">
                        ₹{b.quoted_price}
                      </div>
                    </div>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {b.status === "pending" && (
                      <>
                        <button
                          onClick={() => updateBookingStatus(b.id, "confirmed")}
                          className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          {t("provider.accept")}
                        </button>
                        <button
                          onClick={() => updateBookingStatus(b.id, "rejected")}
                          className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                        >
                          {t("provider.reject")}
                        </button>
                      </>
                    )}
                    {b.status === "confirmed" && (
                      <button
                        onClick={() => updateBookingStatus(b.id, "in_progress")}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        {t("provider.startJob")}
                      </button>
                    )}
                    {b.status === "in_progress" && (
                      <button
                        onClick={() => updateBookingStatus(b.id, "completed")}
                        className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        {t("provider.markCompleted")}
                      </button>
                    )}
                    <button
                      onClick={() => handleStartCustomerChat(b.customer_id, b.id)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-slate-700 text-xs font-semibold cursor-pointer"
                    >
                      {t("common.message")}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="font-bold text-slate-900 flex items-center gap-2 mb-3">
              <Clock className="w-4 h-4 text-emerald-600" />{" "}
              {t("provider.weeklyHours")}
            </h3>
            <div className="space-y-1.5 text-xs">
              {availability.map((a) => (
                <div
                  key={a.id}
                  className="flex justify-between py-1 border-b border-slate-100"
                >
                  <span className="font-semibold">{t(`days.${a.day_of_week}`)}</span>
                  <span>
                    {a.is_available
                      ? `${a.start_time.slice(0, 5)} – ${a.end_time.slice(0, 5)}`
                      : t("common.off")}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <form
            onSubmit={handleAttachService}
            className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3"
          >
            <h3 className="font-bold text-slate-900 text-sm">
              {t("provider.addPriceService")}
            </h3>
            <select
              required
              value={svcAttach.service_id}
              onChange={(e) =>
                setSvcAttach({ ...svcAttach, service_id: e.target.value })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="">{t("provider.chooseService")}</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <div>
              <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                {t("provider.customPrice")}
              </label>
              <input
                type="number"
                min="50"
                value={svcAttach.custom_price}
                onChange={(e) =>
                  setSvcAttach({ ...svcAttach, custom_price: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
            </div>
            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
            >
              {t("provider.saveServiceCharge")}
            </button>
          </form>

          <form
            onSubmit={handleSubmitVerification}
            className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3"
          >
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" />{" "}
              {t("provider.kycTitle")}
            </h3>
            <input
              value={verDoc.document_type}
              onChange={(e) =>
                setVerDoc({ ...verDoc, document_type: e.target.value })
              }
              placeholder={t("provider.docTypePlaceholder")}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={verDoc.document_number_masked}
              onChange={(e) =>
                setVerDoc({ ...verDoc, document_number_masked: e.target.value })
              }
              placeholder={t("provider.docIdPlaceholder")}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
            >
              {t("provider.submitVerification")}
            </button>
          </form>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 flex items-center justify-between">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Globe className="w-4 h-4 text-emerald-600" /> {t("provider.preferencesTitle")}
            </h3>
            <LanguageSwitcher />
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-2.5">
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <Star className="w-4 h-4 text-amber-500" /> Customer Reviews
            </h3>
            {(dashboard?.recent_reviews || []).length === 0 ? (
              <div className="text-xs text-slate-500">No reviews yet.</div>
            ) : (
              (dashboard?.recent_reviews || []).slice(0, 5).map((r) => (
                <div key={r.id} className="py-1.5 border-b border-slate-100 last:border-0 text-xs">
                  <div className="font-bold text-amber-600">★ {r.rating}/5</div>
                  <div className="text-slate-600">{r.comment || "Rated"}</div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      <div className="mt-6 bg-white rounded-2xl border border-slate-200 grid md:grid-cols-3 overflow-hidden min-h-[340px]">
        <div className="border-r border-slate-200 p-4 space-y-2">
          <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2 mb-3">
            <MessageCircle className="w-4 h-4 text-emerald-600" /> Customer Chat
          </h3>
          {conversations.length === 0 ? (
            <div className="text-xs text-slate-500">No conversations yet. Click Message on any booking.</div>
          ) : (
            conversations.map((c) => (
              <div
                key={c.id}
                onClick={async () => {
                  setActiveConvId(c.id);
                  const res = await api.get(`/conversations/${c.id}/messages`);
                  setChatMessages(res.data || []);
                }}
                className={`p-3 rounded-xl cursor-pointer text-xs ${
                  activeConvId === c.id ? "bg-emerald-50 text-emerald-900 font-bold" : "hover:bg-slate-50"
                }`}
              >
                {c.other_party_name}
              </div>
            ))
          )}
        </div>
        <div className="md:col-span-2 flex flex-col">
          <div className="flex-1 p-4 space-y-2 overflow-y-auto max-h-72">
            {!activeConvId ? (
              <div className="text-xs text-slate-500 text-center py-8">Select a conversation</div>
            ) : (
              chatMessages.map((m) => (
                <div key={m.id} className="p-2.5 rounded-xl bg-slate-100 text-xs">
                  <span className="font-bold">{m.sender_name}: </span>
                  {m.content}
                </div>
              ))
            )}
          </div>
          <form onSubmit={handleSendChat} className="p-3 pr-40 border-t border-slate-200 flex gap-2 bg-white">
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Reply to customer..."
              className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
            >
              {t("common.send")}
            </button>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
