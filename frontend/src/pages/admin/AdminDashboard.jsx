import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  ShieldAlert,
  Users,
  CheckCircle,
  TrendingUp,
  Cpu,
  AlertTriangle,
} from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import { useLanguage } from "../../context/LanguageContext";
import api from "../../services/api";

export default function AdminDashboard() {
  const { t, formatStatus, formatRole, language } = useLanguage();
  const [tab, setTab] = useState("overview");
  const [summary, setSummary] = useState(null);
  const [analytics, setAnalytics] = useState(null);
  const [providers, setProviders] = useState([]);
  const [users, setUsers] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [forecast, setForecast] = useState(null);
  const [anomalies, setAnomalies] = useState([]);
  const [aiMonitor, setAiMonitor] = useState(null);
  const [auditLogs, setAuditLogs] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [complaintRoleFilter, setComplaintRoleFilter] = useState("all");
  const [complaintDrafts, setComplaintDrafts] = useState({});
  const [actionMsg, setActionMsg] = useState(null);

  const [anomalyForm, setAnomalyForm] = useState({
    bookings_last_24h: 8,
    cancellations_last_7d: 5,
    failed_payments_last_7d: 3,
    distinct_addresses_last_24h: 5,
    account_age_days: 2,
    avg_booking_value: 3200,
  });
  const [anomalyResult, setAnomalyResult] = useState(null);

  const navItems = [{ to: "/admin", label: t("nav.adminControlCenter") }];
  const timeLocale = language === "kn" ? "kn-IN" : "en-IN";

  const loadAll = useCallback(async () => {
    const [
      sumRes,
      anaRes,
      provRes,
      usrRes,
      bkRes,
      fcRes,
      anomRes,
      aiRes,
      audRes,
      compRes,
    ] = await Promise.allSettled([
      api.get("/admin/dashboard"),
      api.get("/admin/analytics"),
      api.get("/admin/providers"),
      api.get("/admin/users"),
      api.get("/admin/bookings"),
      api.get("/ai/demand-forecast", { params: { horizon_days: 14 } }),
      api.get("/admin/suspicious-activities"),
      api.get("/admin/ai-monitoring"),
      api.get("/admin/audit-logs"),
      api.get("/admin/complaints"),
    ]);
    if (sumRes.status === "fulfilled") setSummary(sumRes.value.data);
    if (anaRes.status === "fulfilled") setAnalytics(anaRes.value.data);
    if (provRes.status === "fulfilled") setProviders(provRes.value.data);
    if (usrRes.status === "fulfilled") setUsers(usrRes.value.data);
    if (bkRes.status === "fulfilled") setBookings(bkRes.value.data);
    if (fcRes.status === "fulfilled") setForecast(fcRes.value.data);
    if (anomRes.status === "fulfilled") setAnomalies(anomRes.value.data);
    if (aiRes.status === "fulfilled") setAiMonitor(aiRes.value.data);
    if (audRes.status === "fulfilled") setAuditLogs(audRes.value.data);
    if (compRes.status === "fulfilled") setComplaints(compRes.value.data || []);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleVerifyProvider = async (providerId, status) => {
    try {
      await api.put(`/admin/providers/${providerId}/verification`, {
        status,
        review_notes: `Reviewed by admin (${status})`,
      });
      setActionMsg({ key: "admin.verificationUpdated" });
      loadAll();
    } catch {
      setActionMsg({ key: "admin.actionFailed" });
    }
  };

  const handleToggleUser = async (userId, isActive) => {
    try {
      await api.put(`/admin/users/${userId}/status`, { is_active: !isActive });
      setActionMsg({ key: "admin.userStatusUpdated" });
      loadAll();
    } catch {
      setActionMsg({ key: "admin.actionFailed" });
    }
  };

  const handleRunAnomalyScan = async (e) => {
    e.preventDefault();
    try {
      const res = await api.post("/ai/detect-anomaly", anomalyForm);
      setAnomalyResult(res.data);
      loadAll();
    } catch {
      setActionMsg({ key: "admin.actionFailed" });
    }
  };

  const handleReviewAnomaly = async (id, reviewStatus) => {
    try {
      await api.put(`/admin/suspicious-activities/${id}`, {
        review_status: reviewStatus,
      });
      setActionMsg({ key: "admin.anomalyUpdated" });
      loadAll();
    } catch {
      setActionMsg({ key: "admin.actionFailed" });
    }
  };

  const handleResolveComplaint = async (complaint) => {
    const draft = complaintDrafts[complaint.id] || {};
    const status = draft.status || (complaint.status === "open" ? "resolved" : complaint.status);
    const notes = (draft.notes ?? complaint.admin_resolution_notes ?? "").trim() || `Marked ${status} by administrator.`;
    try {
      await api.put(`/admin/complaints/${complaint.id}`, {
        status,
        admin_resolution_notes: notes,
      });
      setActionMsg({ raw: `Complaint #${complaint.id} updated (${status}) and user notified.` });
      loadAll();
    } catch {
      setActionMsg({ key: "admin.actionFailed" });
    }
  };

  return (
    <DashboardLayout title={t("admin.portalTitle")} navItems={navItems}>
      {summary && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">{t("admin.usersProviders")}</div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">
              {summary.total_users} / {summary.total_providers}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">{t("admin.pendingVerifications")}</div>
            <div className="text-xl font-extrabold text-amber-600 mt-1">
              {summary.pending_verifications}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">{t("admin.bookingsCompleted")}</div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">
              {summary.total_bookings} ({summary.completed_bookings})
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">{t("admin.grossRevenue")}</div>
            <div className="text-xl font-extrabold text-emerald-700 mt-1">
              ₹{summary.gross_revenue_inr}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">{t("admin.openAnomalyAlerts")}</div>
            <div className="text-xl font-extrabold text-rose-600 mt-1">
              {summary.open_anomalies}
            </div>
          </div>
        </div>
      )}

      {actionMsg && (
        <div className="mb-4 p-3 rounded-xl bg-emerald-50 text-emerald-800 text-xs font-semibold">
          {actionMsg.raw || t(actionMsg.key)}
        </div>
      )}

      <div className="flex flex-wrap gap-2 mb-6">
        {[
          ["overview", t("admin.tabOverview")],
          ["providers", t("admin.tabProviders")],
          ["complaints", `Complaints (${complaints.length})`],
          ["anomalies", t("admin.tabAnomalies")],
          ["users", t("admin.tabUsers")],
          ["ai", t("admin.tabAi")],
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

      {tab === "overview" && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-4">
              <BarChart3 className="w-4 h-4 text-emerald-600" />{" "}
              {t("admin.bookingsByCategory")}
            </h2>
            <div className="space-y-3">
              {analytics?.bookings_by_category?.map((row) => (
                <div key={row.category}>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>{row.category}</span>
                    <span>
                      {t("common.bookingsCount", { count: row.count })} · ₹{row.value_inr}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full"
                      style={{ width: `${Math.min(100, row.count * 6)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-2">
              <TrendingUp className="w-4 h-4 text-emerald-600" />{" "}
              {t("admin.demandForecast")}
            </h2>
            {forecast && (
              <>
                <div className="text-xs text-slate-500 mb-3">
                  {t("admin.modelSelected")}:{" "}
                  <b className="text-emerald-700">{forecast.model_used}</b>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-64 overflow-y-auto">
                  {forecast.forecast_points?.map((pt) => (
                    <div
                      key={pt.date}
                      className="p-2.5 rounded-xl bg-slate-50 border border-slate-200 text-xs"
                    >
                      <div className="text-slate-500">{pt.date}</div>
                      <div className="font-bold text-slate-900">
                        {t("common.bookingsCount", { count: pt.predicted_bookings })}
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {tab === "providers" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 overflow-x-auto">
          <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-4">
            <CheckCircle className="w-4 h-4 text-emerald-600" />{" "}
            {t("admin.providerQueue")}
          </h2>
          <table className="w-full text-xs text-left">
            <thead className="text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2">{t("admin.colProvider")}</th>
                <th>{t("admin.colBusiness")}</th>
                <th>{t("admin.colDocument")}</th>
                <th>{t("common.status")}</th>
                <th>{t("common.action")}</th>
              </tr>
            </thead>
            <tbody>
              {providers.map((p) => (
                <tr key={p.provider_id} className="border-b border-slate-100">
                  <td className="py-3 font-semibold">{p.full_name}</td>
                  <td>{p.business_name}</td>
                  <td>
                    {p.document_type || "-"} ({p.document_number_masked || "-"})
                  </td>
                  <td>
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 font-bold">
                      {formatStatus(p.verification_status)}
                    </span>
                  </td>
                  <td className="space-x-2">
                    <button
                      onClick={() =>
                        handleVerifyProvider(p.provider_id, "approved")
                      }
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                    >
                      {t("common.approve")}
                    </button>
                    <button
                      onClick={() =>
                        handleVerifyProvider(p.provider_id, "rejected")
                      }
                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                    >
                      {t("common.reject")}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "complaints" && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-bold text-slate-900 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 text-rose-600" /> Customer &amp; Provider Complaints Board
            </h2>
            <div className="flex gap-2">
              {[
                ["all", "All"],
                ["customer", "Customers"],
                ["provider", "Providers"],
              ].map(([roleKey, lbl]) => (
                <button
                  key={roleKey}
                  type="button"
                  onClick={() => setComplaintRoleFilter(roleKey)}
                  className={`px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                    complaintRoleFilter === roleKey
                      ? "bg-emerald-600 text-white"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          {complaints.filter((c) => complaintRoleFilter === "all" || c.submitter_role === complaintRoleFilter).length === 0 ? (
            <div className="text-xs text-slate-500 py-4">No complaints match this filter.</div>
          ) : (
            <div className="space-y-3">
              {complaints
                .filter((c) => complaintRoleFilter === "all" || c.submitter_role === complaintRoleFilter)
                .map((c) => {
                  const draft = complaintDrafts[c.id] || {};
                  return (
                    <div key={c.id} className="p-4 rounded-xl border border-slate-200 text-xs space-y-2.5">
                      <div className="flex flex-wrap justify-between items-start gap-2">
                        <div>
                          <div className="font-bold text-slate-900">
                            #{c.id} · {c.submitter_name || `User #${c.customer_id}`}{" "}
                            <span className="ml-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 uppercase text-[10px]">
                              {c.submitter_role || "user"}
                            </span>
                            {c.booking_code && (
                              <span className="ml-1.5 text-emerald-700 font-semibold">
                                ({c.booking_code})
                              </span>
                            )}
                          </div>
                          <div className="text-slate-500 mt-0.5">
                            Category: {c.predicted_category || "General"} · Severity:{" "}
                            <b className="uppercase">{c.severity}</b>
                            {c.service_name ? ` · Service: ${c.service_name}` : ""}
                            {c.counterparty_name
                              ? ` · ${c.submitter_role === "customer" ? "Provider" : "Customer"}: ${c.counterparty_name}`
                              : ""}
                          </div>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-800 font-bold uppercase text-[10px]">
                          {c.status}
                        </span>
                      </div>

                      <div className="text-slate-700 bg-slate-50 p-2.5 rounded-lg">
                        {c.complaint_text}
                      </div>

                      <div className="flex flex-wrap gap-2 items-center pt-1">
                        <select
                          value={draft.status ?? (c.status === "open" ? "resolved" : c.status)}
                          onChange={(e) =>
                            setComplaintDrafts((prev) => ({
                              ...prev,
                              [c.id]: { ...draft, status: e.target.value },
                            }))
                          }
                          className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                        >
                          <option value="open">Open</option>
                          <option value="in_review">In Review</option>
                          <option value="resolved">Resolved</option>
                          <option value="dismissed">Dismissed</option>
                        </select>
                        <input
                          value={draft.notes ?? c.admin_resolution_notes ?? ""}
                          onChange={(e) =>
                            setComplaintDrafts((prev) => ({
                              ...prev,
                              [c.id]: { ...draft, notes: e.target.value },
                            }))
                          }
                          placeholder="Enter administrator action / resolution notes..."
                          className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-3 py-1.5 text-xs"
                        />
                        <button
                          type="button"
                          onClick={() => handleResolveComplaint(c)}
                          className="px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold cursor-pointer"
                        >
                          Take Action &amp; Notify
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      )}

      {tab === "anomalies" && (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-4">
              <ShieldAlert className="w-4 h-4 text-rose-600" />{" "}
              {t("admin.flaggedActivity")}
            </h2>
            <div className="space-y-3">
              {anomalies.length === 0 ? (
                <div className="text-xs text-slate-500">
                  {t("admin.noAnomalies")}
                </div>
              ) : (
                anomalies.map((a) => (
                  <div
                    key={a.id}
                    className="p-3.5 rounded-xl border border-slate-200 flex flex-wrap justify-between items-center gap-2 text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900">
                        {a.activity_type} · {t("admin.riskLabel")}{" "}
                        {(a.risk_score * 100).toFixed(0)}%
                      </div>
                      <div className="text-slate-500 break-all">{a.details_json}</div>
                      <div className="text-[11px] text-slate-400">
                        {t("common.status")}: {formatStatus(a.review_status)}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleReviewAnomaly(a.id, "dismissed")}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 font-semibold cursor-pointer"
                      >
                        {t("common.dismiss")}
                      </button>
                      <button
                        onClick={() =>
                          handleReviewAnomaly(a.id, "investigating")
                        }
                        className="px-2.5 py-1 rounded-lg bg-amber-500 text-white font-semibold cursor-pointer"
                      >
                        {t("common.investigate")}
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <form
            onSubmit={handleRunAnomalyScan}
            className="bg-white rounded-2xl border border-slate-200 p-5 space-y-3 h-fit"
          >
            <h3 className="font-bold text-sm text-slate-900">
              {t("admin.runRiskScan")}
            </h3>
            {Object.entries(anomalyForm).map(([k, val]) => (
              <div key={k}>
                <label className="text-[11px] font-semibold text-slate-600 block">
                  {t(`admin.anomalyFields.${k}`)}
                </label>
                <input
                  type="number"
                  value={val}
                  onChange={(e) =>
                    setAnomalyForm({
                      ...anomalyForm,
                      [k]: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            ))}
            <button
              type="submit"
              className="w-full py-2 rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer"
            >
              {t("admin.evaluateRiskScore")}
            </button>
            {anomalyResult && (
              <div className="p-3 rounded-xl bg-rose-50 text-xs text-rose-900">
                <div>
                  <b>{t("admin.riskLabel")}:</b> {(anomalyResult.risk_score * 100).toFixed(1)}% (
                  {formatStatus(anomalyResult.risk_level)})
                </div>
                <div className="mt-1">
                  {anomalyResult.indicators.join("; ")}
                </div>
                <div className="mt-1 text-[10px] opacity-80">
                  {anomalyResult.advisory_note}
                </div>
              </div>
            )}
          </form>
        </div>
      )}

      {tab === "users" && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5 overflow-x-auto">
            <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-3">
              <Users className="w-4 h-4 text-emerald-600" />{" "}
              {t("admin.platformUsers")}
            </h2>
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2">{t("common.name")}</th>
                  <th>{t("common.role")}</th>
                  <th>{t("common.status")}</th>
                  <th>{t("common.action")}</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-slate-100">
                    <td className="py-2 font-semibold">{u.full_name}</td>
                    <td>{formatRole(u.role)}</td>
                    <td>{u.is_active ? t("common.active") : t("common.disabled")}</td>
                    <td>
                      {u.role !== "admin" && (
                        <button
                          onClick={() => handleToggleUser(u.id, u.is_active)}
                          className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 font-semibold cursor-pointer"
                        >
                          {u.is_active ? t("common.disable") : t("common.enable")}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 overflow-x-auto">
            <h2 className="font-bold text-slate-900 mb-3">{t("admin.recentBookings")}</h2>
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {bookings.slice(0, 20).map((b) => (
                <div
                  key={b.id}
                  className="p-2.5 rounded-xl bg-slate-50 text-xs flex justify-between"
                >
                  <div>
                    <b>{b.booking_code}</b> · {b.service_name}
                    <div className="text-[11px] text-slate-500">
                      {b.customer_name}
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="font-bold">{formatStatus(b.status)}</span>
                    <div>₹{b.quoted_price}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === "ai" && (
        <div className="grid lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-3">
              <Cpu className="w-4 h-4 text-emerald-600" />{" "}
              {t("admin.registeredModels")}
            </h2>
            <div className="space-y-2 mb-4">
              {aiMonitor?.model_versions?.map((m) => (
                <div
                  key={m.id}
                  className="p-3 rounded-xl bg-emerald-50 text-xs"
                >
                  <div className="font-bold text-emerald-900">
                    {m.module_name} ({m.version_tag})
                  </div>
                  <div className="text-emerald-700">
                    {t("admin.algorithm")}: {m.algorithm_name}
                  </div>
                </div>
              ))}
            </div>
            <div className="text-xs font-bold text-slate-700 mb-2">
              {t("admin.recentPredictions")}
            </div>
            <div className="space-y-1.5 max-h-64 overflow-y-auto text-xs">
              {aiMonitor?.recent_predictions?.map((p) => (
                <div key={p.id} className="p-2 rounded bg-slate-50">
                  <b>{p.module_name}</b>: {p.output_summary} ({p.latency_ms} ms)
                </div>
              ))}
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="font-bold text-slate-900 mb-3">
              {t("admin.securityAuditLogs")}
            </h2>
            <div className="space-y-1.5 max-h-96 overflow-y-auto text-xs">
              {auditLogs.map((l) => (
                <div
                  key={l.id}
                  className="p-2 rounded bg-slate-50 flex justify-between"
                >
                  <span>
                    <b>{l.action}</b> ({l.target_type} #{l.target_id})
                  </span>
                  <span className="text-slate-400">
                    {new Date(l.created_at).toLocaleTimeString(timeLocale)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </DashboardLayout>
  );
}
