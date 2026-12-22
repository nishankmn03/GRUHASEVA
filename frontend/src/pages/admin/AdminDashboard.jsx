import { useCallback, useEffect, useState } from "react";
import {
  BarChart3,
  ShieldAlert,
  Users,
  CheckCircle,
  TrendingUp,
  Cpu,
} from "lucide-react";
import DashboardLayout from "../../layouts/DashboardLayout";
import api from "../../services/api";

const NAV_ITEMS = [{ to: "/admin", label: "Admin Control Center" }];

export default function AdminDashboard() {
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

  const [anomalyForm, setAnomalyForm] = useState({
    bookings_last_24h: 8,
    cancellations_last_7d: 5,
    failed_payments_last_7d: 3,
    distinct_addresses_last_24h: 5,
    account_age_days: 2,
    avg_booking_value: 3200,
  });
  const [anomalyResult, setAnomalyResult] = useState(null);

  const loadAll = useCallback(async () => {
    try {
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
      ] = await Promise.all([
        api.get("/admin/dashboard"),
        api.get("/admin/analytics"),
        api.get("/admin/providers"),
        api.get("/admin/users"),
        api.get("/admin/bookings"),
        api.get("/ai/demand-forecast", { params: { horizon_days: 14 } }),
        api.get("/admin/suspicious-activities"),
        api.get("/admin/ai-monitoring"),
        api.get("/admin/audit-logs"),
      ]);
      setSummary(sumRes.data);
      setAnalytics(anaRes.data);
      setProviders(provRes.data);
      setUsers(usrRes.data);
      setBookings(bkRes.data);
      setForecast(fcRes.data);
      setAnomalies(anomRes.data);
      setAiMonitor(aiRes.data);
      setAuditLogs(audRes.data);
    } catch {
      // handled per section
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleVerifyProvider = async (providerId, status) => {
    await api.put(`/admin/providers/${providerId}/verification`, {
      status,
      review_notes: `Reviewed by admin (${status})`,
    });
    loadAll();
  };

  const handleToggleUser = async (userId, isActive) => {
    await api.put(`/admin/users/${userId}/status`, { is_active: !isActive });
    loadAll();
  };

  const handleRunAnomalyScan = async (e) => {
    e.preventDefault();
    const res = await api.post("/ai/detect-anomaly", anomalyForm);
    setAnomalyResult(res.data);
    loadAll();
  };

  const handleReviewAnomaly = async (id, reviewStatus) => {
    await api.put(`/admin/suspicious-activities/${id}`, {
      review_status: reviewStatus,
    });
    loadAll();
  };

  return (
    <DashboardLayout title="Administrator Console" navItems={NAV_ITEMS}>
      {summary && (
        <div className="grid sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Users / Providers</div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">
              {summary.total_users} / {summary.total_providers}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Pending Verifications</div>
            <div className="text-xl font-extrabold text-amber-600 mt-1">
              {summary.pending_verifications}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Bookings (Completed)</div>
            <div className="text-xl font-extrabold text-slate-900 mt-1">
              {summary.total_bookings} ({summary.completed_bookings})
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Gross Revenue</div>
            <div className="text-xl font-extrabold text-emerald-700 mt-1">
              ₹{summary.gross_revenue_inr}
            </div>
          </div>
          <div className="bg-white rounded-2xl border border-slate-200 p-4">
            <div className="text-xs text-slate-500">Open Anomaly Alerts</div>
            <div className="text-xl font-extrabold text-rose-600 mt-1">
              {summary.open_anomalies}
            </div>
          </div>
        </div>
      )}

      <div className="flex flex-wrap gap-2 mb-6">
        {[
          ["overview", "Analytics & Demand Forecast"],
          ["providers", "Provider Verification"],
          ["anomalies", "Fraud & Anomaly Monitor"],
          ["users", "Users & Bookings"],
          ["ai", "AI Monitoring & Audit Logs"],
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
              <BarChart3 className="w-4 h-4 text-emerald-600" /> Bookings &amp;
              Value by Category
            </h2>
            <div className="space-y-3">
              {analytics?.bookings_by_category?.map((row) => (
                <div key={row.category}>
                  <div className="flex justify-between text-xs font-semibold mb-1">
                    <span>{row.category}</span>
                    <span>
                      {row.count} bookings · ₹{row.value_inr}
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
              <TrendingUp className="w-4 h-4 text-emerald-600" /> 14-Day Demand
              Forecast
            </h2>
            {forecast && (
              <>
                <div className="text-xs text-slate-500 mb-3">
                  Model Selected:{" "}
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
                        {pt.predicted_bookings} bookings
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
            <CheckCircle className="w-4 h-4 text-emerald-600" /> Provider
            Verification Queue
          </h2>
          <table className="w-full text-xs text-left">
            <thead className="text-slate-500 border-b border-slate-200">
              <tr>
                <th className="py-2">Provider</th>
                <th>Business</th>
                <th>Document</th>
                <th>Status</th>
                <th>Action</th>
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
                    <span className="px-2 py-0.5 rounded-full bg-slate-100 font-bold uppercase">
                      {p.verification_status}
                    </span>
                  </td>
                  <td className="space-x-2">
                    <button
                      onClick={() =>
                        handleVerifyProvider(p.provider_id, "approved")
                      }
                      className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white font-semibold cursor-pointer"
                    >
                      Approve
                    </button>
                    <button
                      onClick={() =>
                        handleVerifyProvider(p.provider_id, "rejected")
                      }
                      className="px-2.5 py-1 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                    >
                      Reject
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === "anomalies" && (
        <div className="grid lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 bg-white rounded-2xl border border-slate-200 p-5">
            <h2 className="font-bold text-slate-900 flex items-center gap-2 mb-4">
              <ShieldAlert className="w-4 h-4 text-rose-600" /> Flagged
              Suspicious Activity
            </h2>
            <div className="space-y-3">
              {anomalies.length === 0 ? (
                <div className="text-xs text-slate-500">
                  No suspicious activity alerts recorded.
                </div>
              ) : (
                anomalies.map((a) => (
                  <div
                    key={a.id}
                    className="p-3.5 rounded-xl border border-slate-200 flex justify-between items-center text-xs"
                  >
                    <div>
                      <div className="font-bold text-slate-900">
                        {a.activity_type} · Risk{" "}
                        {(a.risk_score * 100).toFixed(0)}%
                      </div>
                      <div className="text-slate-500">{a.details_json}</div>
                      <div className="text-[11px] text-slate-400">
                        Status: {a.review_status}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleReviewAnomaly(a.id, "dismissed")}
                        className="px-2.5 py-1 rounded-lg border border-slate-300 font-semibold cursor-pointer"
                      >
                        Dismiss
                      </button>
                      <button
                        onClick={() =>
                          handleReviewAnomaly(a.id, "investigating")
                        }
                        className="px-2.5 py-1 rounded-lg bg-amber-500 text-white font-semibold cursor-pointer"
                      >
                        Investigate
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
              Run Isolation Forest Risk Scan
            </h3>
            {Object.entries(anomalyForm).map(([k, val]) => (
              <div key={k}>
                <label className="text-[11px] font-semibold text-slate-600 block">
                  {k}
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
              className="w-full py-2 rounded-xl bg-rose-600 text-white text-xs font-bold"
            >
              Evaluate Risk Score
            </button>
            {anomalyResult && (
              <div className="p-3 rounded-xl bg-rose-50 text-xs text-rose-900">
                <div>
                  <b>Risk:</b> {(anomalyResult.risk_score * 100).toFixed(1)}% (
                  {anomalyResult.risk_level})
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
              <Users className="w-4 h-4 text-emerald-600" /> Platform Users
            </h2>
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-slate-200 text-slate-500">
                  <th className="py-2">Name</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id} className="border-b border-slate-100">
                    <td className="py-2 font-semibold">{u.full_name}</td>
                    <td className="uppercase">{u.role}</td>
                    <td>{u.is_active ? "Active" : "Disabled"}</td>
                    <td>
                      {u.role !== "admin" && (
                        <button
                          onClick={() => handleToggleUser(u.id, u.is_active)}
                          className="px-2 py-1 rounded bg-slate-100 hover:bg-slate-200 font-semibold cursor-pointer"
                        >
                          {u.is_active ? "Disable" : "Enable"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200 p-5 overflow-x-auto">
            <h2 className="font-bold text-slate-900 mb-3">Recent Bookings</h2>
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
                    <span className="uppercase font-bold">{b.status}</span>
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
              <Cpu className="w-4 h-4 text-emerald-600" /> Registered AI/ML
              Models &amp; Inference Logs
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
                    Algorithm: {m.algorithm_name}
                  </div>
                </div>
              ))}
            </div>
            <div className="text-xs font-bold text-slate-700 mb-2">
              Recent Inference Predictions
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
              Security Audit Logs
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
                    {new Date(l.created_at).toLocaleTimeString()}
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
