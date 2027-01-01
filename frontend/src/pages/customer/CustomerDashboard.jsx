import { useCallback, useEffect, useState } from "react";
import {
  Sparkles,
  Camera,
  Calendar,
  MapPin,
  Wrench,
  CreditCard,
  Star,
  Cpu,
  CheckCircle2,
  AlertTriangle,
  Trash2,
} from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import LanguageSwitcher from "../../components/LanguageSwitcher";
import { useLanguage } from "../../context/LanguageContext";
import api, { resolveUploadUrl } from "../../services/api";
import { useWebSocket } from "../../hooks/useWebSocket";

export default function CustomerDashboard() {
  const { t, formatStatus, formatCategory, language } = useLanguage();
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
  const [uploadedDamageId, setUploadedDamageId] = useState(null);
  const [damageImages, setDamageImages] = useState([]);
  const [uploadError, setUploadError] = useState("");
  const [deletingImageId, setDeletingImageId] = useState(null);

  // Recommendations & Scheduling
  const [providers, setProviders] = useState([]);
  const [selectedServiceId, setSelectedServiceId] = useState("");
  const [selectedProviderId, setSelectedProviderId] = useState("");
  const [scheduledDate, setScheduledDate] = useState("2026-12-15");
  const [scheduledHour, setScheduledHour] = useState("10");
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [scheduleSuggestion, setScheduleSuggestion] = useState(null);
  const [bookingMsg, setBookingMsg] = useState(null);
  const [initialLoading, setInitialLoading] = useState(true);

  // Bookings, Reviews, Chat, Appliances, Profile
  const [bookings, setBookings] = useState([]);
  const [appliances, setAppliances] = useState([]);
  const [predictions, setPredictions] = useState([]);
  const [records, setRecords] = useState([]);
  const [profile, setProfile] = useState(null);
  const [profileMsg, setProfileMsg] = useState(null);
  const [applianceMsg, setApplianceMsg] = useState(null);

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
  const [complaints, setComplaints] = useState([]);
  const [complaintForm, setComplaintForm] = useState({
    booking_id: "",
    severity: "medium",
    complaint_text: "",
  });
  const [complaintMsg, setComplaintMsg] = useState(null);
  const [dedicatedReviewForm, setDedicatedReviewForm] = useState({
    booking_id: "",
    rating: 5,
    comment: "",
  });
  const [reviewTabMsg, setReviewTabMsg] = useState(null);

  const navItems = [{ to: "/customer", label: t("nav.customerWorkspace") }];

  const loadAll = useCallback(async () => {
    try {
      const [catRes, svcRes, bkRes, profRes, appRes, predRes, recRes, dmgRes, compRes] =
        await Promise.allSettled([
          api.get("/services/categories"),
          api.get("/services"),
          api.get("/bookings"),
          api.get("/customers/profile"),
          api.get("/customers/appliances"),
          api.get("/ai/maintenance-prediction"),
          api.get("/customers/maintenance-records"),
          api.get("/ai/damage-images"),
          api.get("/complaints"),
        ]);
      if (dmgRes.status === "fulfilled") {
        setDamageImages(dmgRes.value.data || []);
      }
      if (compRes.status === "fulfilled") {
        setComplaints(compRes.value.data || []);
      }
      if (catRes.status === "fulfilled") setCategories(catRes.value.data);
      if (svcRes.status === "fulfilled") setServices(svcRes.value.data);
      if (bkRes.status === "fulfilled") setBookings(bkRes.value.data);
      if (profRes.status === "fulfilled") {
        setProfile(profRes.value.data);
        if (profRes.value.data?.default_address) {
          setAddress((prev) => prev || profRes.value.data.default_address);
        }
        if (profRes.value.data?.city) setCity(profRes.value.data.city);
      }
      if (appRes.status === "fulfilled") setAppliances(appRes.value.data);
      if (predRes.status === "fulfilled") setPredictions(predRes.value.data);
      if (recRes.status === "fulfilled") setRecords(recRes.value.data);
    } finally {
      setInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useWebSocket(
    useCallback(
      (evt) => {
        if (evt?.type === "booking_status_updated" || evt?.type === "complaint_updated") {
          loadAll();
        }
      },
      [loadAll],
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
    e.target.value = "";
    if (!file) return;
    setUploadError("");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const cvRes = await api.post("/ai/classify-damage", fd);
      setCvResult(cvRes.data);
      setUploadedDamagePath(cvRes.data.image_path || null);
      setUploadedDamageId(cvRes.data.image_id || null);
      if (!cvRes.data.requires_manual_selection) {
        setSelectedCategory(cvRes.data.category_slug);
      }
      loadAll();
    } catch (err) {
      setCvResult(null);
      setUploadedDamagePath(null);
      setUploadedDamageId(null);
      setUploadError(err.response?.data?.detail || t("customer.uploadFailed"));
    }
  };

  const handleDeleteDamageImage = async (imageId) => {
    if (!imageId || deletingImageId === imageId) return;
    setDeletingImageId(imageId);
    setUploadError("");
    try {
      await api.delete(`/ai/damage-images/${imageId}`);
      setDamageImages((prev) => prev.filter((img) => img.id !== imageId));
      if (uploadedDamageId === imageId) {
        setUploadedDamagePath(null);
        setUploadedDamageId(null);
        setCvResult(null);
      }
    } catch (err) {
      setUploadError(err.response?.data?.detail || "Unable to delete uploaded image.");
    } finally {
      setDeletingImageId(null);
    }
  };

  const handleSmartSchedule = async () => {
    if (!selectedServiceId) {
      setBookingMsg({ key: "customer.selectServiceRequired" });
      return;
    }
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
    setBookingMsg(null);
    if (!selectedServiceId) {
      setBookingMsg({ key: "customer.selectServiceRequired" });
      return;
    }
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
      setBookingMsg({ key: "customer.bookingCreated", vars: { code: res.data.booking_code } });
      loadAll();
      setTab("bookings");
    } catch (err) {
      const detail = err.response?.data?.detail;
      setBookingMsg(detail ? { raw: detail } : { key: "customer.bookingFailed" });
    }
  };

  const handlePay = async (bookingId) => {
    await api.post(`/bookings/${bookingId}/pay`, {
      booking_id: bookingId,
      payment_method: "upi",
    });
    setBookingMsg({ key: "customer.paymentSuccess" });
    loadAll();
  };

  const handleCancel = async (bookingId) => {
    const reason = window.prompt(t("customer.cancelReasonPrompt"));
    if (!reason) return;
    await api.post(`/bookings/${bookingId}/cancel`, { reason });
    loadAll();
  };

  const handleSubmitReview = async (e) => {
    e.preventDefault();
    try {
      await api.post("/reviews", reviewForm);
      setReviewForm({ booking_id: null, rating: 5, comment: "" });
      setBookingMsg({ key: "customer.reviewSaved" });
      loadAll();
    } catch (err) {
      const detail = err.response?.data?.detail;
      setBookingMsg(detail ? { raw: detail } : { key: "customer.bookingFailed" });
    }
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
    setApplianceMsg({ key: "customer.applianceAdded" });
    loadAll();
  };

  const handleSubmitDedicatedReview = async (e) => {
    e.preventDefault();
    if (!dedicatedReviewForm.booking_id) return;
    setReviewTabMsg(null);
    try {
      await api.post("/reviews", {
        booking_id: Number(dedicatedReviewForm.booking_id),
        rating: Number(dedicatedReviewForm.rating),
        comment: dedicatedReviewForm.comment,
      });
      setDedicatedReviewForm({ booking_id: "", rating: 5, comment: "" });
      setReviewTabMsg({ key: "customer.reviewSaved" });
      loadAll();
    } catch (err) {
      const detail = err.response?.data?.detail;
      setReviewTabMsg(detail ? { raw: detail } : { key: "customer.bookingFailed" });
    }
  };

  const handleSubmitComplaint = async (e) => {
    e.preventDefault();
    setComplaintMsg(null);
    try {
      await api.post("/complaints", {
        booking_id: complaintForm.booking_id ? Number(complaintForm.booking_id) : null,
        severity: complaintForm.severity,
        complaint_text: complaintForm.complaint_text,
      });
      setComplaintForm({ booking_id: "", severity: "medium", complaint_text: "" });
      setComplaintMsg({ raw: "Complaint registered and sent to administrator." });
      window.dispatchEvent(new CustomEvent("gruhaseva:refresh-notifications"));
      loadAll();
    } catch (err) {
      const detail = err.response?.data?.detail;
      setComplaintMsg(detail ? { raw: detail } : { raw: "Unable to submit complaint." });
    }
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    await api.put("/customers/profile", profile);
    setProfileMsg({ key: "customer.profileSaved" });
    loadAll();
  };

  const renderMsg = (msg) => {
    if (!msg) return null;
    return msg.raw || t(msg.key, msg.vars);
  };

  const filteredServices = services.filter((s) => {
    const matchCat = !selectedCategory || s.category_slug === selectedCategory;
    const matchQ =
      !searchQuery ||
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      (s.description || "").toLowerCase().includes(searchQuery.toLowerCase());
    return matchCat && matchQ;
  });

  const dateLocale = language === "kn" ? "kn-IN" : "en-IN";
  const reviewableBookings = bookings.filter(
    (b) => ["completed", "in_progress", "confirmed"].includes(b.status) && b.provider_id && !b.has_review,
  );
  const reviewedBookings = bookings.filter((b) => b.has_review);

  return (
    <DashboardLayout title={t("customer.portalTitle")} navItems={navItems}>
      <div className="flex flex-wrap gap-2 mb-6">
        {[
          ["discover", t("customer.tabDiscover")],
          ["bookings", t("customer.tabBookings", { count: bookings.length })],
          ["reviews", `Submit Review (${reviewableBookings.length})`],
          ["complaints", `Complaints (${complaints.length})`],
          ["maintenance", t("customer.tabMaintenance")],
          ["profile", t("customer.tabProfile")],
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
                <Sparkles className="w-4 h-4 text-emerald-600" />{" "}
                {t("customer.aiAnalyzerTitle")}
              </h2>
              <div className="grid sm:grid-cols-2 gap-4">
                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">
                    {t("customer.nlpLabel")}
                  </label>
                  <textarea
                    rows={3}
                    value={issueText}
                    onChange={(e) => setIssueText(e.target.value)}
                    placeholder={t("customer.nlpPlaceholder")}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={handleClassifyIssue}
                    className="mt-2 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                  >
                    {t("customer.detectCategory")}
                  </button>
                  {nlpResult && (
                    <div className="mt-2 p-2.5 rounded-lg bg-emerald-50 text-xs text-emerald-900">
                      <b>{formatCategory(nlpResult.category_slug, nlpResult.predicted_category)}</b> (
                      {(nlpResult.confidence * 100).toFixed(1)}%)
                    </div>
                  )}
                </div>

                <div>
                  <label className="text-xs font-semibold text-slate-600 block mb-1">
                    {t("customer.cvLabel")}
                  </label>
                  <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 rounded-xl p-4 cursor-pointer hover:bg-slate-50">
                    <Camera className="w-5 h-5 text-slate-500 mb-1" />
                    <span className="text-xs text-slate-600">
                      {t("customer.selectImage")}
                    </span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleDamageUpload}
                      className="hidden"
                    />
                  </label>
                  {uploadError && (
                    <div className="mt-2 p-2.5 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 font-medium">
                      {uploadError}
                    </div>
                  )}
                  {uploadedDamagePath && (
                    <div className="relative inline-block mt-2">
                      <img
                        src={resolveUploadUrl(uploadedDamagePath)}
                        alt="Uploaded damage preview"
                        className="w-44 h-28 object-cover rounded-xl border border-slate-200"
                      />
                      {uploadedDamageId && (
                        <button
                          type="button"
                          onClick={() => handleDeleteDamageImage(uploadedDamageId)}
                          disabled={deletingImageId === uploadedDamageId}
                          title="Delete uploaded image"
                          aria-label="Delete uploaded image"
                          className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-rose-600/90 hover:bg-rose-700 text-white flex items-center justify-center shadow cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                  {cvResult && (
                    <div className="mt-2 p-2.5 rounded-lg bg-amber-50 text-xs text-amber-900">
                      <b>{cvResult.predicted_damage}</b> →{" "}
                      {formatCategory(cvResult.category_slug, cvResult.suggested_service_category)} (
                      {(cvResult.confidence * 100).toFixed(1)}%)
                      {cvResult.warning && (
                        <div className="text-[11px] font-semibold text-amber-800 mt-1">
                          {cvResult.warning}
                        </div>
                      )}
                      <div className="text-[10px] opacity-80 mt-1">
                        {cvResult.disclaimer}
                      </div>
                    </div>
                  )}
                </div>
              </div>
              {damageImages.length > 0 && (
                <div className="mt-4 pt-3 border-t border-slate-200">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Stored Damage Photos ({damageImages.length})
                  </div>
                  <div className="flex flex-wrap gap-2.5">
                    {damageImages.slice(0, 12).map((img) => (
                      <div key={img.id} className="relative w-24 text-center group">
                        <img
                          src={resolveUploadUrl(img.image_path)}
                          alt={img.predicted_damage || "Damage"}
                          className="w-24 h-16 object-cover rounded-lg border border-slate-200"
                        />
                        <button
                          type="button"
                          onClick={() => handleDeleteDamageImage(img.id)}
                          disabled={deletingImageId === img.id}
                          title="Delete photo"
                          aria-label={`Delete ${img.predicted_damage || "damage"} photo`}
                          className="absolute top-1 right-1 w-6 h-6 rounded-full bg-rose-600/90 hover:bg-rose-700 text-white flex items-center justify-center shadow cursor-pointer disabled:opacity-50"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                        <div className="text-[10px] text-slate-600 truncate mt-1">
                          {img.suggested_category || "Saved"}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                <h2 className="font-bold text-slate-900 flex items-center gap-2">
                  <Wrench className="w-4 h-4 text-emerald-600" />{" "}
                  {t("customer.servicesTitle")}
                </h2>
                <div className="flex flex-wrap gap-2">
                  <select
                    value={selectedCategory}
                    onChange={(e) => setSelectedCategory(e.target.value)}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  >
                    <option value="">{t("customer.allCategories")}</option>
                    {categories.map((c) => (
                      <option key={c.id} value={c.slug}>
                        {formatCategory(c.slug, c.name)}
                      </option>
                    ))}
                  </select>
                  <input
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder={t("customer.searchServices")}
                    className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              {initialLoading && services.length === 0 ? (
                <div className="text-xs text-slate-500 py-4 text-center">{t("brand.loading")}</div>
              ) : filteredServices.length === 0 ? (
                <div className="text-xs text-slate-500 py-4 text-center">{t("customer.noServices")}</div>
              ) : (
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
                      <div className="flex justify-between items-start gap-2">
                        <div className="font-bold text-sm text-slate-900">
                          {s.name}
                        </div>
                        <span className="text-xs font-bold text-emerald-700 shrink-0">
                          ₹{s.base_price}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 mt-1">
                        {s.description}
                      </div>
                      <div className="text-[10px] text-slate-400 mt-1.5">
                        {formatCategory(s.category_slug, s.category_name)} ·{" "}
                        {t("common.mins", { count: s.estimated_duration_minutes })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h2 className="font-bold text-slate-900 mb-3">
                {t("customer.recommendedProviders")}
              </h2>
              {providers.length === 0 ? (
                <div className="text-xs text-slate-500 py-3">{t("customer.noProviders")}</div>
              ) : (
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
                        {t("common.perHour", { rate: p.base_hourly_rate })} ·{" "}
                        {t("common.jobs", { count: p.completed_jobs })} ·{" "}
                        {t("common.km", { count: p.estimated_distance_km })}
                      </div>
                      <div className="mt-2.5 flex gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedProviderId(String(p.provider_id))
                          }
                          className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          {t("common.select")}
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 h-fit sticky top-24">
            <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-4">
              <Calendar className="w-4 h-4 text-emerald-600" />{" "}
              {t("customer.scheduleTitle")}
            </h2>
            <form onSubmit={handleCreateBooking} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-700">
                  {t("customer.selectedService")}
                </label>
                <select
                  required
                  value={selectedServiceId}
                  onChange={(e) => setSelectedServiceId(e.target.value)}
                  className="w-full mt-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">{t("customer.chooseService")}</option>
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
                    {t("common.date")}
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
                    {t("common.hour")}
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
                {t("customer.autoFindSlot")}
              </button>

              {scheduleSuggestion && (
                <div className="p-2.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-900">
                  {t("customer.suggested")}:{" "}
                  <b>
                    {scheduleSuggestion.suggested_provider_name || t("customer.noMatch")}
                  </b>{" "}
                  · {scheduleSuggestion.estimated_travel_km ?? "-"} km ·{" "}
                  {t("customer.conflictsAvoided")}: {scheduleSuggestion.conflict_count}
                </div>
              )}

              <div>
                <label className="text-xs font-semibold text-slate-700">
                  {t("customer.providerOptional")}
                </label>
                <select
                  value={selectedProviderId}
                  onChange={(e) => setSelectedProviderId(e.target.value)}
                  className="w-full mt-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">{t("customer.autoAssign")}</option>
                  {providers.map((p) => (
                    <option key={p.provider_id} value={p.provider_id}>
                      {p.provider_name} (★{p.average_rating})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">
                  {t("customer.serviceAddress")}
                </label>
                <input
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={t("customer.serviceAddressPlaceholder")}
                  className="w-full mt-1 rounded-xl border border-slate-300 px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700">
                  {t("common.city")}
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
                {t("customer.confirmBooking")}
              </button>
              {bookingMsg && (
                <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 p-2 rounded-lg">
                  {renderMsg(bookingMsg)}
                </div>
              )}
            </form>
          </div>
        </div>
      )}

      {tab === "bookings" && (
        <div className="space-y-4">
          {bookingMsg && (
            <div className="p-3 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold">
              {renderMsg(bookingMsg)}
            </div>
          )}
          {bookings.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200 p-6 text-xs text-slate-500 text-center">
              {t("customer.noBookings")}
            </div>
          ) : (
            bookings.map((b) => (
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
                      {t("customer.providerLabel")}: {b.provider_name || t("customer.pendingAssignment")} ·{" "}
                      {t("customer.scheduledLabel")}: {new Date(b.scheduled_at).toLocaleString(dateLocale)}
                    </div>
                    <div className="text-xs text-slate-500">
                      {t("common.address")}: {b.service_address}
                    </div>
                    {b.cancellation_reason && (
                      <div className="text-xs text-rose-700 bg-rose-50 px-2.5 py-1 rounded-lg mt-1.5 inline-block">
                        {b.cancellation_reason}
                      </div>
                    )}
                  </div>
                  <div className="text-right">
                    <span
                      className={`inline-block px-2.5 py-1 rounded-full text-xs font-bold ${
                        b.status === "cancelled" || b.status === "rejected"
                          ? "bg-rose-50 text-rose-700"
                          : "bg-emerald-50 text-emerald-700"
                      }`}
                    >
                      {formatStatus(b.status)}
                    </span>
                    <div className="text-sm font-extrabold text-slate-900 mt-1">
                      ₹{b.final_price ?? b.quoted_price}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      {t("customer.paymentLabel")}: {formatStatus(b.payment_status)}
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
                        <CreditCard className="w-3.5 h-3.5" /> {t("customer.payNow")}
                      </button>
                    )}
                  {["pending", "confirmed", "in_progress"].includes(b.status) && (
                    <button
                      onClick={() => handleCancel(b.id)}
                      className="px-3 py-1.5 rounded-lg border border-rose-300 text-rose-700 text-xs font-semibold cursor-pointer"
                    >
                      {t("customer.cancelBooking")}
                    </button>
                  )}
                  {["completed", "in_progress", "confirmed"].includes(b.status) &&
                    b.provider_id &&
                    !b.has_review && (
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
                        {t("customer.submitReview")}
                      </button>
                    )}
                  {b.has_review && (
                    <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 text-xs font-bold">
                      ★ {b.review_rating}/5
                    </span>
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
                          {t("common.stars", { count: r })}
                        </option>
                      ))}
                    </select>
                    <input
                      placeholder={t("customer.reviewPlaceholder")}
                      value={reviewForm.comment}
                      onChange={(e) =>
                        setReviewForm({ ...reviewForm, comment: e.target.value })
                      }
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1 text-xs"
                    />
                    <button
                      type="submit"
                      className="px-3 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      {t("common.post")}
                    </button>
                  </form>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {tab === "reviews" && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-3">
              <Star className="w-4 h-4 text-amber-500" /> Submit Review & Rating for Provider
            </h2>
            {reviewableBookings.length === 0 ? (
              <div className="text-xs text-slate-500 py-4 space-y-2">
                <p>No pending bookings awaiting your review right now.</p>
                <button
                  type="button"
                  onClick={() => setTab("discover")}
                  className="px-3.5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
                >
                  Book a Service Provider
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmitDedicatedReview} className="space-y-3">
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Select Booking / Provider Work
                  </label>
                  <select
                    required
                    value={dedicatedReviewForm.booking_id}
                    onChange={(e) =>
                      setDedicatedReviewForm({
                        ...dedicatedReviewForm,
                        booking_id: e.target.value,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    <option value="">Choose a provider job...</option>
                    {reviewableBookings.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.booking_code} · {b.service_name} — {b.provider_name} ({formatStatus(b.status)})
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Rating
                  </label>
                  <select
                    value={dedicatedReviewForm.rating}
                    onChange={(e) =>
                      setDedicatedReviewForm({
                        ...dedicatedReviewForm,
                        rating: Number(e.target.value),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  >
                    {[5, 4, 3, 2, 1].map((r) => (
                      <option key={r} value={r}>
                        {t("common.stars", { count: r })}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="text-xs font-semibold text-slate-700 block mb-1">
                    Review Feedback
                  </label>
                  <textarea
                    rows={3}
                    value={dedicatedReviewForm.comment}
                    onChange={(e) =>
                      setDedicatedReviewForm({
                        ...dedicatedReviewForm,
                        comment: e.target.value,
                      })
                    }
                    placeholder={t("customer.reviewPlaceholder")}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                  />
                </div>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold cursor-pointer"
                >
                  {t("customer.submitReview")}
                </button>
              </form>
            )}
            {reviewTabMsg && (
              <div className="mt-3 text-xs font-semibold text-emerald-700 bg-emerald-50 p-2.5 rounded-lg">
                {renderMsg(reviewTabMsg)}
              </div>
            )}
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="font-bold text-slate-900 mb-3">
              My Submitted Reviews ({reviewedBookings.length})
            </h3>
            {reviewedBookings.length === 0 ? (
              <div className="text-xs text-slate-500 py-4">No reviews submitted yet.</div>
            ) : (
              <div className="space-y-2.5 max-h-96 overflow-y-auto">
                {reviewedBookings.map((b) => (
                  <div key={b.id} className="p-3 rounded-xl border border-slate-200 text-xs">
                    <div className="flex justify-between items-center">
                      <b>{b.service_name}</b>
                      <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 font-bold">
                        ★ {b.review_rating}/5
                      </span>
                    </div>
                    <div className="text-slate-500 mt-0.5">
                      {b.booking_code} · Provider: {b.provider_name}
                    </div>
                    {b.review_comment && (
                      <div className="text-slate-700 mt-1">{b.review_comment}</div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === "complaints" && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 h-fit">
            <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-3">
              <AlertTriangle className="w-4 h-4 text-rose-600" /> Register a Complaint
            </h2>
            <form onSubmit={handleSubmitComplaint} className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  Related Booking (Optional)
                </label>
                <select
                  value={complaintForm.booking_id}
                  onChange={(e) =>
                    setComplaintForm({ ...complaintForm, booking_id: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
                >
                  <option value="">General platform / service issue</option>
                  {bookings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.booking_code} · {b.service_name} ({formatStatus(b.status)})
                    </option>
                  ))}
                </select>
              </div>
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
                  placeholder="Describe the issue clearly for administrator review..."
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
                  {renderMsg(complaintMsg)}
                </div>
              )}
            </form>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h3 className="font-bold text-slate-900 mb-3">
              My Registered Complaints ({complaints.length})
            </h3>
            {complaints.length === 0 ? (
              <div className="text-xs text-slate-500 py-4">No complaints registered.</div>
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
      )}

      {tab === "maintenance" && (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-4">
            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-4">
                <Cpu className="w-4 h-4 text-emerald-600" />{" "}
                {t("customer.maintenanceAlerts")}
              </h2>
              {predictions.length === 0 ? (
                <div className="text-xs text-slate-500">{t("customer.noAppliances")}</div>
              ) : (
                <div className="space-y-3">
                  {predictions.map((p) => (
                    <div
                      key={p.appliance_id}
                      className="p-4 rounded-xl border border-slate-200 flex flex-wrap justify-between items-start gap-3"
                    >
                      <div>
                        <div className="font-bold text-sm text-slate-900">
                          {p.appliance_name}
                        </div>
                        <div className="text-xs text-slate-500 mt-0.5">
                          {p.recommendation}
                        </div>
                        <div className="text-[11px] text-slate-400 mt-1">
                          {t("customer.suggestedDate")}: {p.suggested_maintenance_date} ·{" "}
                          {t("common.model")}: {p.model_used}
                        </div>
                      </div>
                      <span
                        className={`px-2.5 py-1 rounded-full text-xs font-bold flex items-center gap-1 ${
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
                        {formatStatus(p.risk_level)} ({(p.failure_risk_score * 100).toFixed(0)}%)
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200 p-5">
              <h3 className="font-bold text-slate-900 mb-3">
                {t("customer.maintenanceRecords")}
              </h3>
              {records.length === 0 ? (
                <div className="text-xs text-slate-500">{t("customer.noRecords")}</div>
              ) : (
                records.map((r) => (
                  <div
                    key={r.id}
                    className="py-2.5 border-b border-slate-100 last:border-0 text-xs"
                  >
                    <div className="font-semibold text-slate-800">
                      {r.service_type} — {r.performed_date} (₹{r.cost})
                    </div>
                    <div className="text-slate-500">{r.technician_notes}</div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 h-fit">
            <h3 className="font-bold text-slate-900 mb-3">
              {t("customer.registerAppliance")}
            </h3>
            <form onSubmit={handleAddAppliance} className="space-y-3">
              <input
                required
                placeholder={t("customer.applianceNamePlaceholder")}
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
                {["air_conditioner", "washing_machine", "refrigerator", "water_heater", "water_purifier"].map((k) => (
                  <option key={k} value={k}>
                    {t(`applianceTypes.${k}`)}
                  </option>
                ))}
              </select>
              <input
                placeholder={t("customer.brandPlaceholder")}
                value={newAppliance.brand}
                onChange={(e) =>
                  setNewAppliance({ ...newAppliance, brand: e.target.value })
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs"
              />
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  {t("customer.installationDate")}
                </label>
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
              </div>
              <div>
                <label className="text-[11px] font-semibold text-slate-600 block mb-1">
                  {t("customer.usageHoursLabel")}
                </label>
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
              </div>
              <button
                type="submit"
                className="w-full py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
              >
                {t("customer.addAppliance")}
              </button>
              {applianceMsg && (
                <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 p-2 rounded-lg">
                  {renderMsg(applianceMsg)}
                </div>
              )}
            </form>
            <div className="mt-4 text-xs text-slate-500">
              {t("customer.registeredAppliances", { count: appliances.length })}
            </div>
          </div>
        </div>
      )}

      {tab === "profile" && !profile && (
        <div className="bg-white rounded-2xl border border-slate-200 p-6 max-w-xl flex items-center justify-between gap-4">
          <div className="text-xs text-slate-600">
            {t("common.loading") || "Loading profile..."}
          </div>
          <button
            type="button"
            onClick={loadAll}
            className="px-3.5 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {tab === "profile" && profile && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white rounded-2xl border border-slate-200 p-6 max-w-xl space-y-4"
        >
          <h2 className="font-bold text-slate-900 flex items-center gap-2">
            <MapPin className="w-4 h-4 text-emerald-600" />{" "}
            {t("customer.profileHeading")}
          </h2>
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">{t("auth.fullName")}</label>
            <input
              value={profile.full_name || ""}
              onChange={(e) =>
                setProfile({ ...profile, full_name: e.target.value })
              }
              placeholder={t("auth.fullName")}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">{t("common.phone")}</label>
            <input
              value={profile.phone || ""}
              onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
              placeholder={t("common.phone")}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-slate-700 block mb-1">{t("common.address")}</label>
            <textarea
              rows={2}
              value={profile.default_address || ""}
              onChange={(e) =>
                setProfile({ ...profile, default_address: e.target.value })
              }
              placeholder={t("customer.defaultAddressPlaceholder")}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">{t("common.city")}</label>
              <input
                value={profile.city || ""}
                onChange={(e) => setProfile({ ...profile, city: e.target.value })}
                placeholder={t("common.city")}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-700 block mb-1">{t("common.postalCode")}</label>
              <input
                value={profile.postal_code || ""}
                onChange={(e) =>
                  setProfile({ ...profile, postal_code: e.target.value })
                }
                placeholder={t("common.postalCode")}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-slate-200 flex items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold text-slate-700">{t("customer.languagePreference")}</div>
              <div className="text-[11px] text-slate-500">{t("customer.languagePreferenceHint")}</div>
            </div>
            <LanguageSwitcher />
          </div>

          <button
            type="submit"
            className="px-5 py-2.5 rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer"
          >
            {t("customer.saveProfile")}
          </button>
          {profileMsg && (
            <div className="text-xs font-semibold text-emerald-700 bg-emerald-50 p-2 rounded-lg">
              {renderMsg(profileMsg)}
            </div>
          )}
        </form>
      )}
    </DashboardLayout>
  );
}
