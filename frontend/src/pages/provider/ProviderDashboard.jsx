import { useCallback, useEffect, useState } from "react";
import { Briefcase, Clock, ShieldCheck, Star, IndianRupee } from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import api from "../../services/api";

const NAV_ITEMS = [{ to: "/provider", label: "Provider Dashboard" }];
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

export default function ProviderDashboard() {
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
  const [statusMsg, setStatusMsg] = useState("");

  const loadData = useCallback(async () => {
    try {
      const [dashRes, bkRes, availRes, svcRes] = await Promise.all([
        api.get("/providers/me/dashboard"),
        api.get("/bookings"),
        api.get("/providers/availability"),
        api.get("/services"),
      ]);
      setDashboard(dashRes.data);
      setBookings(bkRes.data);
      setAvailability(availRes.data);
      setServices(svcRes.data);
    } catch {
      // handled silently
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const updateBookingStatus = async (bookingId, status) => {
    await api.put(`/bookings/${bookingId}/status`, { status });
    loadData();
  };

  const toggleOverallAvailability = async () => {
    if (!dashboard?.profile) return;
    await api.put("/providers/profile", {
      is_available: !dashboard.profile.is_available,
    });
    loadData();
  };

  const handleAttachService = async (e) => {
    e.preventDefault();
    if (!svcAttach.service_id) return;
    await api.post("/providers/services", {
      service_id: Number(svcAttach.service_id),
      custom_price: Number(svcAttach.custom_price),
    });
    setStatusMsg("Service offering updated.");
    loadData();
  };

  const handleSubmitVerification = async (e) => {
    e.preventDefault();
    await api.post("/providers/verification", null, { params: verDoc });
    setStatusMsg("Verification document submitted for admin review.");
    loadData();
  };

  const prof = dashboard?.profile;
  const metrics = dashboard?.metrics;

  return (
    <DashboardLayout title="Service Provider Portal" navItems={NAV_ITEMS}>
      {metrics && prof && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="text-xs text-slate-500">Total Earnings</div>
            <div className="text-2xl font-extrabold text-slate-900 flex items-center gap-1 mt-1">
              <IndianRupee className="w-5 h-5 text-emerald-600" />{" "}
              {metrics.total_earnings_inr}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="text-xs text-slate-500">Completed Jobs</div>
            <div className="text-2xl font-extrabold text-slate-900 mt-1">
              {metrics.completed_bookings} / {metrics.total_bookings}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <div className="text-xs text-slate-500">Average Rating</div>
            <div className="text-2xl font-extrabold text-amber-600 flex items-center gap-1 mt-1">
              <Star className="w-5 h-5 fill-amber-400" /> {prof.average_rating}{" "}
              ({prof.total_reviews})
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-5 flex flex-col justify-between">
            <div className="text-xs text-slate-500">
              Verification:{" "}
              <b className="uppercase">{prof.verification_status}</b>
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
                ? "Online & Available"
                : "Currently Unavailable"}
            </button>
          </div>
        </div>
      )}

      {statusMsg && (
        <div className="mb-4 p-3 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold">
          {statusMsg}
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5">
          <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-4">
            <Briefcase className="w-4 h-4 text-emerald-600" /> Booking Requests
            &amp; Appointments
          </h2>
          <div className="space-y-3">
            {bookings.map((b) => (
              <div
                key={b.id}
                className="p-4 rounded-xl border border-slate-200"
              >
                <div className="flex justify-between items-start">
                  <div>
                    <div className="text-xs font-bold text-emerald-600">
                      {b.booking_code}
                    </div>
                    <div className="font-bold text-sm text-slate-900">
                      {b.service_name} — {b.customer_name}
                    </div>
                    <div className="text-xs text-slate-500">
                      {new Date(b.scheduled_at).toLocaleString()} ·{" "}
                      {b.service_address}
                    </div>
                    {b.issue_description && (
                      <div className="text-xs text-slate-600 mt-1">
                        Issue: {b.issue_description}
                      </div>
                    )}
                  </div>
                  <div className="text-right">
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 text-xs font-bold uppercase">
                      {b.status}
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
                        Accept
                      </button>
                      <button
                        onClick={() => updateBookingStatus(b.id, "rejected")}
                        className="px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Reject
                      </button>
                    </>
                  )}
                  {b.status === "confirmed" && (
                    <button
                      onClick={() => updateBookingStatus(b.id, "in_progress")}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Start Job
                    </button>
                  )}
                  {b.status === "in_progress" && (
                    <button
                      onClick={() => updateBookingStatus(b.id, "completed")}
                      className="px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Mark Completed
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="font-bold text-slate-900 flex items-center gap-2 mb-3">
              <Clock className="w-4 h-4 text-emerald-600" /> Weekly Working
              Hours
            </h3>
            <div className="space-y-1.5 text-xs">
              {availability.map((a) => (
                <div
                  key={a.id}
                  className="flex justify-between py-1 border-b border-slate-100"
                >
                  <span className="font-semibold">{DAYS[a.day_of_week]}</span>
                  <span>
                    {a.is_available
                      ? `${a.start_time.slice(0, 5)} – ${a.end_time.slice(0, 5)}`
                      : "Off"}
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
              Add / Price Service
            </h3>
            <select
              required
              value={svcAttach.service_id}
              onChange={(e) =>
                setSvcAttach({ ...svcAttach, service_id: e.target.value })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            >
              <option value="">Choose service...</option>
              {services.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              type="number"
              min="50"
              value={svcAttach.custom_price}
              onChange={(e) =>
                setSvcAttach({ ...svcAttach, custom_price: e.target.value })
              }
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
            >
              Save Service Charge
            </button>
          </form>

          <form
            onSubmit={handleSubmitVerification}
            className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3"
          >
            <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-600" /> KYC &amp;
              Verification
            </h3>
            <input
              value={verDoc.document_type}
              onChange={(e) =>
                setVerDoc({ ...verDoc, document_type: e.target.value })
              }
              placeholder="Document type"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <input
              value={verDoc.document_number_masked}
              onChange={(e) =>
                setVerDoc({ ...verDoc, document_number_masked: e.target.value })
              }
              placeholder="Masked document ID"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
            />
            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
            >
              Submit Verification
            </button>
          </form>
        </div>
      </div>
    </DashboardLayout>
  );
}
