import { useCallback, useEffect, useState } from "react";
import {
  Sparkles,
  Camera,
  Calendar,
  MapPin,
  Wrench,
  CreditCard,
  Star,
  MessageCircle,
  Cpu,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import api from "../../services/api";
import { useWebSocket } from "../../hooks/useWebSocket";

const NAV_ITEMS = [{ to: "/customer", label: "Customer Workspace" }];

export default function CustomerDashboard() {
  const [tab, setTab] = useState("discover");
  const [categories, setCategories] = useState([]);
  const [services, setServices] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  // AI Complaint & Damage Classifier
  const [issueText, setIssueText] = useState("");
  const [nlpResult, setNlpResult] = useState(null);
  const [cvResult, setCvResult] = useState(null);
  const [uploadedDamagePath, setUploadedDamagePath] = useState(null);

  // Recommendations & Scheduling
  const [providers, setProviders] = useState([]);
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [selectedProviderId, setSelectedProviderId] = useState("");
  const [scheduledDate, setScheduledDate] = useState("2026-12-15");
  const [scheduledHour, setScheduledHour] = useState("10");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [scheduleSuggestion, setScheduleSuggestion] = useState(null);
  const [bookingMsg, setBookingMsg] = useState("");

  // Bookings, Reviews, Chat, Appliances, Profile
  const [bookings, setBookings] = useState([]);
  const [appliances, setAppliances] = useState([]);
  const [predictions, setPredictions] = useState([]);
  const [records, setRecords] = useState([]);
  const [profile, setProfile] = useState(null);
  const [conversations, setConversations] = useState([]);
  const [activeConvId, setActiveConvId] = useState(null);
  const [chatMessages, setChatMessages] = useState([]);
  const [chatInput, setChatInput] = useState("");

  const [newAppliance, setNewAppliance] = useState({
    name: "",
    appliance_type: "air_conditioner",
    brand: "",
    installation_date: "2024-06-01",
    usage_hours_per_day: 5,
  });

  const [reviewForm, setReviewForm] = useState({
    booking_id: null,
    rating: 5,
    comment: "",
  });

  const loadAll = useCallback(async () => {
    try {
      const [catRes, svcRes, bkRes, profRes, appRes, predRes, recRes, convRes] =
        await Promise.all([
          api.get("/services/categories"),
          api.get("/services"),
          api.get("/bookings"),
          api.get("/customers/profile"),
          api.get("/customers/appliances"),
          api.get("/ai/maintenance-prediction"),
          api.get("/customers/maintenance-records"),
          api.get("/conversations"),
        ]);
      setCategories(catRes.data);
      setServices(svcRes.data);
      setBookings(bkRes.data);
      setProfile(profRes.data);
      if (profRes.data?.default_address && !address) {
        setAddress(profRes.data.default_address);
      }
      if (profRes.data?.city) setCity(profRes.data.city);
      setAppliances(appRes.data);
      setPredictions(predRes.data);
      setRecords(recRes.data);
      setConversations(convRes.data);
    } catch {
      // handled per section
    }
  }, [address]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useWebSocket(
    useCallback(
      (evt) => {
        if (evt?.type === "booking_status_updated") {
          loadAll();
        }
        if (
          evt?.type === "chat_message" &&
          evt.payload?.conversation_id === activeConvId
        ) {
          setChatMessages((prev) => [...prev, evt.payload]);
        }
      },
      [loadAll, activeConvId],
    ),
  );

  const loadRecommendations = async (catSlug) => {
    const res = await api.get("/ai/recommend-providers", {
      params: {
        category_slug: catSlug || undefined,
        city,
        mode: "ml",
        limit: 6,
      },
    });
    setProviders(res.data.recommendations || []);
  };

  useEffect(() => {
    loadRecommendations(selectedCategory);
  }, [selectedCategory, city]);

  const handleClassifyIssue = async () => {
    if (!issueText.trim()) return;
    const res = await api.post("/ai/classify-complaint", { text: issueText });
    setNlpResult(res.data);
    if (!res.data.requires_manual_selection) {
      setSelectedCategory(res.data.category_slug);
    }
  };

  const handleDamageUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const fd = new FormData();
    fd.append("file", file);
    const [cvResData, uploadRes] = await Promise.all([
      api.post("/ai/classify-damage", fd),
      api.post("/bookings/upload-damage", fd),
    ]);
    setCvResult(cvResData.data);
    setUploadedDamagePath(uploadRes.data.image_path);
    if (!cvResData.data.requires_manual_selection) {
      setSelectedCategory(cvResData.data.category_slug);
    }
  };

  const handleSmartSchedule = async () => {
    if (!selectedServiceId) return;
    const res = await api.post("/ai/schedule", {
      service_id: Number(selectedServiceId),
      preferred_date: scheduledDate,
      preferred_hour: Number(scheduledHour),
      city,
    });
    setScheduleSuggestion(res.data);
    if (res.data.suggested_provider_id) {
      setSelectedProviderId(String(res.data.suggested_provider_id));
    }
  };

  const handleCreateBooking = async (e) => {
    e.preventDefault();
    setBookingMsg("");
    try {
      const iso = `${scheduledDate}T${String(scheduledHour).padStart(2, "0")}:00:00Z`;
      const res = await api.post("/bookings", {
        service_id: Number(selectedServiceId),
        provider_id: selectedProviderId ? Number(selectedProviderId) : null,
        service_address: address || "Bengaluru",
        city,
        scheduled_at: iso,
        issue_description: issueText || null,
        predicted_category:
          nlpResult?.predicted_category ||
          cvResult?.suggested_service_category ||
          null,
        damage_image_path: uploadedDamagePath,
      });
      setBookingMsg(`Booking ${res.data.booking_code} created successfully!`);
      loadAll();
      setTab("bookings");
    } catch (err) {
      setBookingMsg(err.response?.data?.detail || "Unable to create booking");
    }
  };

  const handlePay = async (bookingId) => {
    await api.post(`/bookings/${bookingId}/pay`, {
      booking_id: bookingId,
      payment_method: "upi",
    });
    loadAll();
  };

  const handleCancel = async (bookingId) => {
    const reason = window.prompt("Enter cancellation reason:");
    if (!reason) return;
    await api.post(`/bookings/${bookingId}/cancel`, { reason });
    loadAll();
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    await api.post("/reviews", reviewForm);
    setReviewForm({ booking_id: null, rating: 5, comment: "" });
    loadAll();
  };

  const handleStartChat = async (providerId) => {
    const res = await api.post("/conversations", {
      provider_user_id: providerId,
    });
    setActiveConvId(res.data.id);
    const msgs = await api.get(`/conversations/${res.data.id}/messages`);
    setChatMessages(msgs.data);
    setTab("messages");
    loadAll();
  };

  const handleSendChat = async (e) => {
    e.preventDefault();
    if (!chatInput.trim() || !activeConvId) return;
    const res = await api.post(`/conversations/${activeConvId}/messages`, {
      content: chatInput,
    });
    setChatMessages((prev) => [...prev, res.data]);
    setChatInput("");
  };

  const handleAddAppliance = async (e) => {
    e.preventDefault();
    await api.post("/customers/appliances", newAppliance);
    setNewAppliance({
      name: "",
      appliance_type: "air_conditioner",
      brand: "",
      installation_date: "2024-06-01",
      usage_hours_per_day: 5,
    });
    loadAll();
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    await api.put("/customers/profile", profile);
    loadAll();
  };

  const filteredServices = services.filter((s) => {
    const matchCat = !selectedCategory || s.category_slug === selectedCategory;
    const matchQ =
      !searchQuery ||
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.description || "").toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchQ;
  });

  return (
    <DashboardLayout title="Customer Portal" navItems={NAV_ITEMS}>
      <div className="flex flex-wrap gap-2 mb-6">
        {[
          ["discover", "Discover & Book (AI)"],
          ["bookings", `My Bookings (${bookings.length})`],
          ["maintenance", "Predictive Maintenance"],
          ["messages", "Messages"],
          ["profile", "Profile & Addresses"],
        ].map(([key, label]) => (
          <button
            key={key}
            onClick={() => setTab(key)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
              tab === key
                ? "bg-emerald-600 text-white shadow-sm"
                : "bg-white text-slate-700 border border-slate-200 hover:bg-slate-100"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "discover" && (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-3">
                <Sparkles className="w-4 h-4 text-emerald-600" /> AI Issue &amp;
                Damage Analyzer
              </h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">
                    Describe your household problem (NLP)
                  </label>
                  <textarea
                    rows={3}
                    value={issueText}
                    onChange={(e) => setIssueText(e.target.value)}
                    placeholder="e.g., Ceiling fan humming and MCB tripping..."
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleClassifyIssue}
                    className="mt-2 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    Detect Category (NLP)
                  </button>
                  {nlpResult && (
                    <div className="mt-2 p-2.5 rounded-lg bg-emerald-50 text-xs text-emerald-900">
                      <b>{nlpResult.predicted_category}</b> (
                      {(nlpResult.confidence * 100).toFixed(1)}%)
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">
                    Upload damage photo (Computer Vision)
                  </label>
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-4 cursor-pointer hover:bg-slate-50">
                    <Camera className="w-5 h-5 text-slate-500 mb-1" />
                    <span className="text-xs text-slate-600">
                      Select image (PNG/JPG)
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleDamageUpload}
                      className="hidden"
                    />
                  </label>
                  {cvResult && (
                    <div className="mt-2 p-2.5 rounded-lg bg-amber-50 text-xs text-amber-900">
                      <b>{cvResult.predicted_damage}</b> →{" "}
                      {cvResult.suggested_service_category} (
                      {(cvResult.confidence * 100).toFixed(1)}%)
                      <div className="text-[10px] opacity-80 mt-1">
                        {cvResult.disclaimer}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h2 className="font-bold text-slate-900 flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-emerald-600" /> Household
                  Services
                </h2>
                <div className="flex gap-2">
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  >
                    <option value="">All Categories</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search services..."
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="grid sm:grid-cols-2 gap-3">
                {filteredServices.map((s) => (
                  <div
                    key={s.id}
                    onClick={() => setSelectedServiceId(String(s.id))}
                    className={`p-3.5 rounded-xl border cursor-pointer transition ${
                      selectedServiceId === String(s.id)
                        ? "border-emerald-600 bg-emerald-50/60"
                        : "border-slate-200 hover:border-emerald-300"
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div className="font-bold text-sm text-slate-900">
                        {s.name}
                      </div>
                      <span className="text-xs font-bold text-emerald-700">
                        ₹{s.base_price}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-500 mt-1">
                      {s.description}
                    </div>
                    <div className="text-[10px] text-slate-400 mt-1.5">
                      {s.category_name} · ~{s.estimated_duration_minutes} mins
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h2 className="font-bold text-slate-900 mb-3">
                ML-Recommended Verified Providers
              </h2>
              <div className="grid sm:grid-cols-2 gap-3">
                {providers.map((p) => (
                  <div
                    key={p.provider_id}
                    className={`p-3.5 rounded-xl border ${
                      selectedProviderId === String(p.provider_id)
                        ? "border-emerald-600 bg-emerald-50/50"
                        : "border-slate-200"
                    }`}
                  >
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="font-bold text-sm text-slate-900">
                          {p.provider_name}
                        </div>
                        <div className="text-[11px] text-slate-500">
                          {p.business_name}
                        </div>
                      </div>
                      <span className="text-xs font-bold text-amber-600 flex items-center gap-0.5">
                        <Star className="w-3.5 h-3.5 fill-amber-400" />{" "}
                        {p.average_rating}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 mt-2">
                      ₹{p.base_hourly_rate}/hr · {p.completed_jobs} jobs · ~
                      {p.estimated_distance_km} km
                    </div>
                    <div className="mt-2.5 flex gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedProviderId(String(p.provider_id))
                        }
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Select
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStartChat(p.provider_id)}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 text-[11px] font-semibold text-slate-700 cursor-pointer"
                      >
                        Message
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 h-fit sticky top-20">
            <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-4">
              <Calendar className="w-4 h-4 text-emerald-600" /> Schedule &amp;
              Book Service
            </h2>
            <form onSubmit={handleCreateBooking} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-700">
                  Selected Service
                </label>
                <select
                  required
                  value={selectedServiceId}
                  onChange={(e) => setSelectedServiceId(e.target.value)}
                  className="w-full mt-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">Choose service...</option>
                  {services.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (₹{s.base_price})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    Date
                  </label>
                  <input
                    type="date"
                    required
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full mt-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700">
                    Hour
                  </label>
                  <select
                    value={scheduledHour}
                    onChange={(e) => setScheduledHour(e.target.value)}
                    className="w-full mt-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    {[9, 10, 11, 12, 14, 15, 16, 17, 18].map((h) => (
                      <option key={h} value={h}>
                        {h}:00
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="button"
                onClick={handleSmartSchedule}
                className="w-full py-2 rounded-xl bg-amber-50 border border-amber-300 text-amber-900 text-xs font-bold cursor-pointer"
              >
                Auto-Find Optimal Slot &amp; Provider (AI)
              </button>

              {scheduleSuggestion && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                  Suggested:{" "}
                  <b>
                    {scheduleSuggestion.suggested_provider_name || "No match"}
                  </b>{" "}
                  · {scheduleSuggestion.estimated_travel_km ?? "-"} km ·
                  Conflicts avoided: {scheduleSuggestion.conflict_count}
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-slate-700">
                  Provider (Optional)
                </label>
                <select
                  value={selectedProviderId}
                  onChange={(e) => setSelectedProviderId(e.target.value)}
                  className="w-full mt-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">Auto-assign / Any verified</option>
                  {providers.map((p) => (
                    <option key={p.provider_id} value={p.provider_id}>
                      {p.provider_name} (★{p.average_rating})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">
                  Service Address
                </label>
                <input
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="House/Flat, Street, Locality"
                  className="w-full mt-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">
                  City
                </label>
                <input
                  required
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  className="w-full mt-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-bold hover:bg-emerald-700 cursor-pointer"
              >
                Confirm Booking
              </button>
              {bookingMsg && (
                <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 p-2 rounded-lg">
                  {bookingMsg}
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {tab === "bookings" && (
        <div className="space-y-4">
          {bookings.map((b) => (
            <div
              key={b.id}
              className="bg-white rounded-2xl border border-slate-200 p-5"
            >
              <div className="flex flex-wrap justify-between items-start gap-3">
                <div>
                  <div className="text-xs font-bold text-emerald-600">
                    {b.booking_code}
                  </div>
                  <h3 className="font-bold text-slate-900">{b.service_name}</h3>
                  <div className="text-xs text-slate-500 mt-0.5">
                    Provider: {b.provider_name || "Pending assignment"} ·
                    Scheduled: {new Date(b.scheduled_at).toLocaleString()}
                  </div>
                  <div className="text-xs text-slate-500">
                    Address: {b.service_address}
                  </div>
                </div>
                <div className="text-right">
                  <span className="inline-block px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 uppercase">
                    {b.status}
                  </span>
                  <div className="text-sm font-extrabold text-slate-900 mt-1">
                    ₹{b.final_price ?? b.quoted_price}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Payment: {b.payment_status}
                  </div>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                {b.payment_status !== "paid" &&
                  b.status !== "cancelled" &&
                  b.status !== "rejected" && (
                    <button
                      onClick={() => handlePay(b.id)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      <CreditCard className="w-3.5 h-3.5" /> Pay Now (UPI)
                    </button>
                  )}
                {["pending", "confirmed", "in_progress"].includes(b.status) && (
                  <button
                    onClick={() => handleCancel(b.id)}
                    className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 text-xs font-semibold cursor-pointer"
                  >
                    Cancel Booking
                  </button>
                )}
                {b.status === "completed" && (
                  <button
                    onClick={() =>
                      setReviewForm({
                        booking_id: b.id,
                        rating: 5,
                        comment: "",
                      })
                    }
                    className="px-3 py-1.5 rounded-lg bg-amber-100 text-amber-900 text-xs font-semibold cursor-pointer"
                  >
                    Submit Review
                  </button>
                )}
              </div>

              {reviewForm.booking_id === b.id && (
                <form
                  onSubmit={handleSubmitReview}
                  className="mt-3 p-3 rounded-xl bg-slate-50 flex flex-wrap gap-2 items-center"
                >
                  <select
                    value={reviewForm.rating}
                    onChange={(e) =>
                      setReviewForm({
                        ...reviewForm,
                        rating: Number(e.target.value),
                      })
                    }
                    className="rounded-lg border border-slate-300 px-2 py-1 text-xs"
                  >
                    {[5, 4, 3, 2, 1].map((r) => (
                      <option key={r} value={r}>
                        {r} Stars
                      </option>
                    ))}
                  </select>
                  <input
                    placeholder="Write review comment..."
                    value={reviewForm.comment}
                    onChange={(e) =>
                      setReviewForm({ ...reviewForm, comment: e.target.value })
                    }
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-1 text-xs"
                  />
                  <button
                    type="submit"
                    className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                  >
                    Post
                  </button>
                </form>
              )}
            </div>
          ))}
        </div>
      )}

      {tab === "maintenance" && (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-4">
                <Cpu className="w-4 h-4 text-emerald-600" /> ML Predictive
                Maintenance Alerts
              </h2>
              <div className="space-y-3">
                {predictions.map((p) => (
                  <div
                    key={p.appliance_id}
                    className="p-4 rounded-xl border border-slate-200 flex justify-between items-start gap-3"
                  >
                    <div>
                      <div className="font-bold text-sm text-slate-900">
                        {p.appliance_name}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5">
                        {p.recommendation}
                      </div>
                      <div className="text-[11px] text-slate-400 mt-1">
                        Suggested date: {p.suggested_maintenance_date} · Model:{" "}
                        {p.model_used}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-xs font-bold uppercase flex items-center gap-1 ${
                        p.risk_level === "high"
                          ? "bg-rose-100 text-rose-700"
                          : p.risk_level === "medium"
                            ? "bg-amber-100 text-amber-800"
                            : "bg-emerald-100 text-emerald-700"
                      }`}
                    >
                      {p.risk_level === "high" ? (
                        <AlertTriangle className="w-3 h-3" />
                      ) : (
                        <CheckCircle2 className="w-3 h-3" />
                      )}
                      {p.risk_level} ({(p.failure_risk_score * 100).toFixed(0)}
                      %)
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="font-bold text-slate-900 mb-3">
                Digital Household Maintenance Records
              </h3>
              {records.map((r) => (
                <div
                  key={r.id}
                  className="py-2.5 border-b border-slate-100 last:border-0 text-xs"
                >
                  <div className="font-semibold text-slate-800">
                    {r.service_type} — {r.performed_date} (₹{r.cost})
                  </div>
                  <div className="text-slate-500">{r.technician_notes}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 h-fit">
            <h3 className="font-bold text-slate-900 mb-3">
              Register Household Appliance
            </h3>
            <form onSubmit={handleAddAppliance} className="space-y-3">
              <input
                required
                placeholder="Appliance name (e.g., Master Bedroom AC)"
                value={newAppliance.name}
                onChange={(e) =>
                  setNewAppliance({ ...newAppliance, name: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <select
                value={newAppliance.appliance_type}
                onChange={(e) =>
                  setNewAppliance({
                    ...newAppliance,
                    appliance_type: e.target.value,
                  })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              >
                <option value="air_conditioner">Air Conditioner</option>
                <option value="washing_machine">Washing Machine</option>
                <option value="refrigerator">Refrigerator</option>
                <option value="water_heater">Water Heater / Geyser</option>
                <option value="water_purifier">RO Water Purifier</option>
              </select>
              <input
                placeholder="Brand (e.g., LG, Daikin)"
                value={newAppliance.brand}
                onChange={(e) =>
                  setNewAppliance({ ...newAppliance, brand: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="date"
                value={newAppliance.installation_date}
                onChange={(e) =>
                  setNewAppliance({
                    ...newAppliance,
                    installation_date: e.target.value,
                  })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <input
                type="number"
                step="0.5"
                min="0.5"
                max="24"
                value={newAppliance.usage_hours_per_day}
                onChange={(e) =>
                  setNewAppliance({
                    ...newAppliance,
                    usage_hours_per_day: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                Add Appliance
              </button>
            </form>
            <div className="mt-4 text-xs text-slate-500">
              Registered appliances: {appliances.length}
            </div>
          </div>
        </div>
      )}

      {tab === "messages" && (
        <div className="bg-white rounded-2xl border border-slate-200 grid md:grid-cols-3 overflow-hidden min-h-[420px]">
          <div className="border-r border-slate-200 p-4 space-y-2">
            <h3 className="font-bold text-sm text-slate-900 flex items-center gap-2 mb-3">
              <MessageCircle className="w-4 h-4 text-emerald-600" />{" "}
              Conversations
            </h3>
            {conversations.map((c) => (
              <div
                key={c.id}
                onClick={async () => {
                  setActiveConvId(c.id);
                  const res = await api.get(`/conversations/${c.id}/messages`);
                  setChatMessages(res.data);
                }}
                className={`p-3 rounded-xl cursor-pointer text-xs ${
                  activeConvId === c.id
                    ? "bg-emerald-50 text-emerald-900 font-bold"
                    : "hover:bg-slate-50"
                }`}
              >
                {c.other_party_name}
              </div>
            ))}
          </div>
          <div className="md:col-span-2 flex flex-col">
            <div className="flex-1 p-4 space-y-2 overflow-y-auto max-h-96">
              {chatMessages.map((m) => (
                <div
                  key={m.id}
                  className="p-2.5 rounded-xl bg-slate-100 text-xs"
                >
                  <span className="font-bold">{m.sender_name}: </span>
                  {m.content}
                </div>
              ))}
            </div>
            <form
              onSubmit={handleSendChat}
              className="p-3 border-t border-slate-200 flex gap-2"
            >
              <input
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                placeholder="Type message to provider..."
                className="flex-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
              >
                Send
              </button>
            </form>
          </div>
        </div>
      )}

      {tab === "profile" && profile && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white rounded-2xl border border-slate-200 p-6 max-w-xl space-y-4"
        >
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-600" /> Customer Profile
            &amp; Address
          </h2>
          <input
            value={profile.full_name || ""}
            onChange={(e) =>
              setProfile({ ...profile, full_name: e.target.value })
            }
            placeholder="Full name"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            value={profile.phone || ""}
            onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
            placeholder="Phone"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <textarea
            rows={2}
            value={profile.default_address || ""}
            onChange={(e) =>
              setProfile({ ...profile, default_address: e.target.value })
            }
            placeholder="Default street address"
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <input
              value={profile.city || ""}
              onChange={(e) => setProfile({ ...profile, city: e.target.value })}
              placeholder="City"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              value={profile.postal_code || ""}
              onChange={(e) =>
                setProfile({ ...profile, postal_code: e.target.value })
              }
              placeholder="Postal Code"
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold"
          >
            Save Profile
          </button>
        </form>
      )}
    </DashboardLayout>
  );
}
