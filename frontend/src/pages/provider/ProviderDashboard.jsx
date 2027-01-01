import { useCallback, useEffect, useState } from "react";
import {
  Briefcase,
  Clock,
  ShieldCheck,
  Star,
  IndianRupee,
  Globe,
  MapPin,
  ExternalLink,
  AlertTriangle,
} from "lucide-react";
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
  const [svcAttach, setSvcAttach] = useState({
    service_id: "",
    custom_price: 450,
  });
  const [verDoc, setVerDoc] = useState({
    document_type: "Aadhaar",
    document_number_masked: "XXXX-XXXX-1234",
  });
  const [statusMsg, setStatusMsg] = useState(null);
  const [tab, setTab] = useState("workspace");
  const [complaints, setComplaints] = useState([]);
  const [complaintForm, setComplaintForm] = useState({
    booking_id: "",
    service_name: "",
    counterparty_name: "",
    severity: "medium",
    complaint_text: "",
  });
  const [complaintMsg, setComplaintMsg] = useState(null);

  const navItems = [{ to: "/provider", label: t("nav.providerDashboard") }];
  const dateLocale = language === "kn" ? "kn-IN" : "en-IN";

  const loadData = useCallback(async () => {
    const [dashRes, bkRes, availRes, svcRes, compRes] = await Promise.allSettled([
      api.get("/providers/me/dashboard"),
      api.get("/bookings"),
      api.get("/providers/availability"),
      api.get("/services"),
      api.get("/complaints"),
    ]);
    if (dashRes.status === "fulfilled") setDashboard(dashRes.value.data);
    if (bkRes.status === "fulfilled") setBookings(bkRes.value.data);
    if (availRes.status === "fulfilled") setAvailability(availRes.value.data);
    if (svcRes.status === "fulfilled") setServices(svcRes.value.data);
    if (compRes.status === "fulfilled") setComplaints(compRes.value.data || []);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  useWebSocket(
    useCallback(
      (evt) => {
        if (
          evt?.type === "booking_created" ||
          evt?.type === "review_submitted" ||
          evt?.type === "complaint_updated" ||
          evt?.type === "booking_status_updated"
        ) {
          loadData();
        }
      },
      [loadData],
    ),
  );

  const handleSubmitComplaint = async (e) => {
    e.preventDefault();
    setComplaintMsg(null);
    const chosenBooking = bookings.find(
      (b) => String(b.id) === String(complaintForm.booking_id),
    );
    const serviceName = chosenBooking?.service_name || complaintForm.service_name;
    const customerName = chosenBooking?.customer_name || complaintForm.counterparty_name.trim();
    if (!serviceName || !customerName) {
      setComplaintMsg("Please select a booking or enter both Service Name and Customer Name.");
      return;
    }
    try {
      await api.post("/complaints", {
        booking_id: complaintForm.booking_id ? Number(complaintForm.booking_id) : null,
        service_name: serviceName,
        counterparty_name: customerName,
        severity: complaintForm.severity,
        complaint_text: complaintForm.complaint_text,
      });
      setComplaintForm({
        booking_id: "",
        service_name: "",
        counterparty_name: "",
        severity: "medium",
        complaint_text: "",
      });
      setComplaintMsg("Complaint registered and sent to administrator.");
      window.dispatchEvent(new CustomEvent("gruhaseva:refresh-notifications"));
      loadData();
    } catch (err) {
      setComplaintMsg(err.response?.data?.detail || "Unable to submit complaint.");
    }
  };

  const updateBookingStatus = async (bookingId, status) => {
    try {
      const res = await api.put(`/bookings/${bookingId}/status`, { status });
      if (status === "confirmed" && res.data?.service_address) {
        setStatusMsg({
          raw: `Job ${res.data.booking_code} accepted! Customer location: ${res.data.service_address}, ${res.data.city}`,
          mapUrl: res.data.location_map_url,
        });
      }
      window.dispatchEvent(new CustomEvent("gruhaseva:refresh-notifications"));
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
        <div className="mb-4 p-3 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold flex flex-wrap items-center gap-3">
          <span>{statusMsg.raw || t(statusMsg.key)}</span>
          {statusMsg.mapUrl && (
            <a
              href={statusMsg.mapUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-700 text-white hover:bg-emerald-800"
            >
              <MapPin className="w-3.5 h-3.5" />
              Open Location Link
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>
      )}

      <div className="flex flex-wrap gap-2 mb-6">
        {[
          ["workspace", `Bookings & Services (${bookings.length})`],
          ["complaints", `Register Complaint (${complaints.length})`],
        ].map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
              tab === key
                ? "bg-emerald-600 text-white"
                : "bg-white text-slate-700 border border-slate-200"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "complaints" ? (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 h-fit">
            <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-3">
              <AlertTriangle className="w-4 h-4 text-rose-600" /> Provider Complaint Board
            </h2>
            <form onSubmit={handleSubmitComplaint} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Select Booking (Service &amp; Customer Name)
                </label>
                <select
                  value={complaintForm.booking_id}
                  onChange={(e) => {
                    const bid = e.target.value;
                    const bk = bookings.find((b) => String(b.id) === bid);
                    setComplaintForm({
                      ...complaintForm,
                      booking_id: bid,
                      service_name: bk?.service_name || "",
                      counterparty_name: bk?.customer_name || "",
                    });
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">Other — Enter Service &amp; Customer Name below</option>
                  {bookings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.booking_code} · {b.service_name} — Customer: {b.customer_name}
                    </option>
                  ))}
                </select>
              </div>
              {!complaintForm.booking_id ? (
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Service Name *
                    </label>
                    <select
                      required
                      value={complaintForm.service_name}
                      onChange={(e) =>
                        setComplaintForm({ ...complaintForm, service_name: e.target.value })
                      }
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    >
                      <option value="">Select service...</option>
                      {services.map((s) => (
                        <option key={s.id} value={s.name}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-xs font-semibold text-slate-700 block mb-1">
                      Customer Name *
                    </label>
                    <input
                      required
                      value={complaintForm.counterparty_name}
                      onChange={(e) =>
                        setComplaintForm({ ...complaintForm, counterparty_name: e.target.value })
                      }
                      placeholder="Enter customer full name"
                      className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                    />
                  </div>
                </div>
              ) : (
                <div className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-700">
                  Service: <b>{complaintForm.service_name}</b> · Customer:{" "}
                  <b>{complaintForm.counterparty_name}</b>
                </div>
              )}
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Severity
                </label>
                <select
                  value={complaintForm.severity}
                  onChange={(e) =>
                    setComplaintForm({ ...complaintForm, severity: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Complaint Details
                </label>
                <textarea
                  required
                  minLength={5}
                  rows={4}
                  value={complaintForm.complaint_text}
                  onChange={(e) =>
                    setComplaintForm({ ...complaintForm, complaint_text: e.target.value })
                  }
                  placeholder="Report a customer, payment, scheduling, or safety issue for admin action..."
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold cursor-pointer"
              >
                Submit Complaint to Admin
              </button>
              {complaintMsg && (
                <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 p-2.5 rounded-lg">
                  {complaintMsg}
                </div>
              )}
            </form>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="font-bold text-slate-900 mb-3">
              My Submitted Complaints ({complaints.length})
            </h3>
            {complaints.length === 0 ? (
              <div className="text-xs text-slate-500 py-4">No complaints submitted.</div>
            ) : (
              <div className="space-y-3 max-h-[28rem] overflow-y-auto">
                {complaints.map((c) => (
                  <div key={c.id} className="p-3.5 rounded-xl border border-slate-200 text-xs">
                    <div className="flex flex-wrap justify-between items-center gap-2">
                      <span className="font-bold text-slate-900">
                        #{c.id} · {c.predicted_category || "General"}
                        {c.booking_code ? ` (${c.booking_code})` : ""}
                      </span>
                      <div className="flex gap-1.5">
                        <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 font-semibold uppercase text-[10px]">
                          {c.severity}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 font-bold uppercase text-[10px]">
                          {c.status}
                        </span>
                      </div>
                    </div>
                    {(c.service_name || c.counterparty_name) && (
                      <div className="text-[11px] font-semibold text-emerald-700 mt-1">
                        {c.service_name ? `Service: ${c.service_name}` : ""}
                        {c.service_name && c.counterparty_name ? " · " : ""}
                        {c.counterparty_name ? `Customer: ${c.counterparty_name}` : ""}
                      </div>
                    )}
                    <div className="text-slate-600 mt-1.5">{c.complaint_text}</div>
                    {c.admin_resolution_notes && (
                      <div className="mt-2 p-2 rounded-lg bg-emerald-50 text-emerald-800 font-semibold">
                        Admin Action: {c.admin_resolution_notes}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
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
                        {b.service_address}, {b.city}
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-2">
                        <a
                          href={
                            b.location_map_url ||
                            `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                              `${b.service_address}, ${b.city}`,
                            )}`
                          }
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 underline"
                        >
                          <MapPin className="w-3.5 h-3.5" />
                          Customer Location Map
                          <ExternalLink className="w-3 h-3" />
                        </a>
                        {b.customer_phone && b.status !== "pending" && (
                          <span className="text-[11px] text-slate-600">
                            · Phone: {b.customer_phone}
                          </span>
                        )}
                      </div>
                      {b.issue_description && (
                        <div className="text-xs text-slate-600 mt-1">
                          {t("provider.issueLabel")}: {b.issue_description}
                        </div>
                      )}
                      {b.cancellation_reason && (
                        <div className="text-xs text-rose-700 bg-rose-50 px-2 py-0.5 rounded mt-1 inline-block">
                          {b.cancellation_reason}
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
      )}
    </DashboardLayout>
  );
}
