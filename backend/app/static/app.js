/* GRUHASEVA Full-Stack SPA Client (Complete Customer, Provider & Admin Portals + Brand Logo) */

const state = {
  user: JSON.parse(localStorage.getItem("gruhaseva_user") || "null"),
  token: localStorage.getItem("gruhaseva_token") || null,
  ws: null,
  notifications: [],
  showNotifs: false,
  customerTab: "discover",
  providerTab: "bookings",
  adminTab: "overview",
  data: {
    categories: [],
    services: [],
    providers: [],
    bookings: [],
    appliances: [],
    predictions: [],
    records: [],
    reminders: [],
    locations: [],
    complaints: [],
    conversations: [],
    activeConvId: null,
    chatMessages: [],
    damageImages: [],
    profile: null,
    providerDash: null,
    providerAvail: [],
    adminDash: null,
    adminAnalytics: null,
    adminProviders: [],
    adminUsers: [],
    adminBookings: [],
    adminForecast: null,
    adminAnomalies: [],
    adminComplaints: [],
    adminTransactions: [],
    adminCustomerActivity: [],
    adminAiMonitor: null,
    adminEval: null,
    adminAuditLogs: [],
  },
  ui: {
    categoryFilter: "",
    serviceSearch: "",
    providerCity: "",
    providerMinRating: "",
    providerSearch: "",
    providerVerifiedOnly: false,
    providerAvailOnly: false,
    providerJobFilter: "active",
    adminForecastCategory: "",
    nlpResult: null,
    homeNlpText: "",
    custNlpText: "",
    cvResult: null,
    uploadedDamagePath: null,
    selectedServiceId: "",
    selectedProviderId: "",
    scheduleSuggestion: null,
    bookingFeedback: "",
    anomalyScanResult: null,
    adminCatFeedback: "",
  },
};

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

function esc(str) {
  if (str === null || str === undefined) return "";
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function fmtINR(val) {
  return Number(val || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function logoImgHtml(size = 42) {
  return `<img src="/static/logo.png" alt="GRUHASEVA Logo" onerror="this.src='/static/logo.svg'" style="width:${size}px;height:${size}px;border-radius:10px;object-fit:cover;border:1px solid var(--border);background:#fff" />`;
}

async function apiFetch(path, opts = {}) {
  const headers = opts.headers ? { ...opts.headers } : {};
  if (state.token) headers["Authorization"] = `Bearer ${state.token}`;
  if (opts.json !== undefined) {
    headers["Content-Type"] = "application/json";
    opts.body = JSON.stringify(opts.json);
    delete opts.json;
  }
  const res = await fetch(`/api${path}`, { ...opts, headers });
  if (res.status === 401 && !path.startsWith("/auth/login")) {
    logoutLocal();
  }
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = { detail: text }; }
  if (!res.ok) {
    throw new Error(data?.detail || `Request failed (${res.status})`);
  }
  return data;
}

function logoutLocal() {
  state.user = null;
  state.token = null;
  localStorage.removeItem("gruhaseva_token");
  localStorage.removeItem("gruhaseva_user");
  if (state.ws) { try { state.ws.close(); } catch {} state.ws = null; }
}

function connectWebSocket() {
  if (!state.token || state.ws) return;
  const proto = window.location.protocol === "https:" ? "wss:" : "ws:";
  const ws = new WebSocket(`${proto}//${window.location.host}/api/ws/${state.token}`);
  state.ws = ws;
  ws.onmessage = (evt) => {
    try {
      const msg = JSON.parse(evt.data);
      if (
        msg.type === "booking_created" ||
        msg.type === "booking_status_updated" ||
        msg.type === "review_submitted" ||
        msg.type === "chat_message"
      ) {
        loadNotifications();
      }
      if (msg.type === "booking_created" || msg.type === "booking_status_updated" || msg.type === "review_submitted") {
        if (window.location.pathname === "/customer") loadCustomerData().then(render);
        if (window.location.pathname === "/provider") loadProviderData().then(render);
      }
      if (msg.type === "chat_message") {
        if (msg.payload?.conversation_id === state.data.activeConvId) {
          if (!state.data.chatMessages.some((m) => m.id === msg.payload.id)) {
            state.data.chatMessages.push(msg.payload);
          }
          render();
        }
      }
    } catch {}
  };
  ws.onclose = () => { state.ws = null; };
}

async function loadNotifications() {
  if (!state.token) return;
  try {
    state.notifications = await apiFetch("/notifications");
    renderHeader();
  } catch {}
}

function roleHome(role) {
  if (role === "admin") return "/admin";
  if (role === "provider") return "/provider";
  return "/customer";
}

function navigateTo(path) {
  if (window.location.pathname !== path) {
    window.history.pushState({}, "", path);
  }
  state.showNotifs = false;
  routeAndRender();
}

window.addEventListener("popstate", () => routeAndRender());

async function routeAndRender() {
  const path = window.location.pathname;
  if (state.token && !state.user) {
    try {
      state.user = await apiFetch("/auth/me");
      localStorage.setItem("gruhaseva_user", JSON.stringify(state.user));
    } catch { logoutLocal(); }
  }
  if (state.user) {
    connectWebSocket();
    loadNotifications();
  }

  if ((path === "/customer" || path === "/provider" || path === "/admin") && !state.user) {
    navigateTo("/login");
    return;
  }
  if (state.user) {
    if (path === "/customer" && state.user.role !== "customer") return navigateTo(roleHome(state.user.role));
    if (path === "/provider" && state.user.role !== "provider") return navigateTo(roleHome(state.user.role));
    if (path === "/admin" && state.user.role !== "admin") return navigateTo(roleHome(state.user.role));
  }

  renderHeader();
  if (path === "/login") renderLogin();
  else if (path === "/register") renderRegister();
  else {
    document.getElementById("app-root").innerHTML = `<div class="container" style="padding:48px 20px;text-align:center"><div class="muted">Loading GRUHASEVA...</div></div>`;
    if (path === "/customer") { await loadCustomerData(); render(); }
    else if (path === "/provider") { await loadProviderData(); render(); }
    else if (path === "/admin") { await loadAdminData(); render(); }
    else { await loadHomeData(); render(); }
  }
}

function renderHeader() {
  const el = document.getElementById("header-actions");
  const sub = document.getElementById("header-subtitle");
  if (!el) return;
  const path = window.location.pathname;
  if (path === "/customer") sub.textContent = "Customer Workspace";
  else if (path === "/provider") sub.textContent = "Service Provider Portal";
  else if (path === "/admin") sub.textContent = "Administrator Control Center";
  else sub.textContent = "Smart Home Services. Intelligent Solutions.";

  if (!state.user) {
    el.innerHTML = `
      <button class="btn btn-outline" onclick="navigateTo('/login')">Sign In</button>
      <button class="btn btn-primary" onclick="navigateTo('/register')">Get Started</button>
    `;
    return;
  }

  const unread = state.notifications.filter((n) => !n.is_read).length;
  el.innerHTML = `
    <button class="btn btn-outline btn-sm" onclick="navigateTo('${roleHome(state.user.role)}')">Dashboard</button>
    <button class="btn btn-outline btn-sm" onclick="toggleNotifs()">
      🔔 ${unread > 0 ? `<span class="badge badge-rose">${unread}</span>` : "Alerts"}
    </button>
    <div style="text-align:right">
      <div style="font-size:12px;font-weight:700">${esc(state.user.full_name)}</div>
      <div style="font-size:10px;text-transform:uppercase;color:var(--primary);font-weight:800">${esc(state.user.role)}</div>
    </div>
    <button class="btn btn-outline btn-sm" onclick="handleLogout()">Logout</button>
    ${state.showNotifs ? `
      <div class="notif-dropdown">
        <div class="flex-between mb-3"><b style="font-size:12.5px">Notifications</b></div>
        ${state.notifications.length === 0 ? `<div class="muted">No notifications yet.</div>` : state.notifications.slice(0, 10).map((n) => `
          <div onclick="markNotifRead(${n.id})" style="padding:8px;border-radius:8px;margin-bottom:6px;cursor:pointer;background:${n.is_read ? "#f8fafc" : "#eef2ff"}">
            <div style="font-size:12px;font-weight:700">${esc(n.title)}</div>
            <div class="muted">${esc(n.message)}</div>
          </div>
        `).join("")}
      </div>
    ` : ""}
  `;
}

function toggleNotifs() { state.showNotifs = !state.showNotifs; renderHeader(); }
async function markNotifRead(id) {
  await apiFetch(`/notifications/${id}/read`, { method: "PUT" });
  loadNotifications();
}
async function handleLogout() {
  try { await apiFetch("/auth/logout", { method: "POST" }); } catch {}
  logoutLocal();
  navigateTo("/login");
}

function openModal(html) {
  document.getElementById("modal-content").innerHTML = html;
  document.getElementById("modal-backdrop").classList.remove("hidden");
}
function closeModal() {
  document.getElementById("modal-backdrop").classList.add("hidden");
}

/* ==================== HOME PAGE ==================== */
async function loadHomeData() {
  try {
    const [cats, svcs, provs] = await Promise.all([
      apiFetch("/services/categories"),
      apiFetch("/services"),
      apiFetch("/providers?verified_only=true"),
    ]);
    state.data.categories = cats;
    state.data.services = svcs;
    state.data.providers = provs;
  } catch {}
}

function render() {
  const path = window.location.pathname;
  if (path === "/customer") return renderCustomer();
  if (path === "/provider") return renderProvider();
  if (path === "/admin") return renderAdmin();
  if (path === "/login") return renderLogin();
  if (path === "/register") return renderRegister();

  const root = document.getElementById("app-root");
  root.innerHTML = `
    <section class="hero">
      <div class="container grid grid-2" style="align-items:center">
        <div>
          <div class="hero-badge">${logoImgHtml(24)} <span>GRUHASEVA ಗೃಹಸೇವೆ · Smart Home Services</span></div>
          <h1>AI-Powered Home Services &amp; Predictive Maintenance</h1>
          <p class="hero-lead">Discover verified professionals, classify household issues with NLP and Computer Vision, receive ML-ranked provider recommendations, and monitor home appliances before failures occur.</p>
          <div class="flex-gap mt-4">
            <button class="btn btn-amber" onclick="navigateTo('${state.user ? roleHome(state.user.role) : "/register"}')">
              ${state.user ? "Open My Dashboard →" : "Book a Service →"}
            </button>
            <button class="btn" style="background:rgba(255,255,255,0.14);color:#fff" onclick="navigateTo('/login')">
              Demo Accounts &amp; Sign In
            </button>
          </div>
        </div>
        <div class="card" style="color:var(--text)">
          <div style="font-weight:800;font-size:14px;color:var(--primary)">🧠 Live NLP Complaint Classifier</div>
          <p class="muted mt-2 mb-3">Describe any household problem and our trained TF-IDF classifier predicts the right service category.</p>
          <textarea id="home-nlp-text" class="textarea" rows="3" oninput="state.ui.homeNlpText=this.value" placeholder="e.g., Bathroom tap keeps dripping and kitchen sink pipe is leaking...">${esc(state.ui.homeNlpText)}</textarea>
          <button class="btn btn-primary mt-3" style="width:100%" onclick="runHomeNlp()">Classify Household Issue</button>
          ${state.ui.nlpResult ? `
            <div class="alert alert-info">
              Predicted: <b>${esc(state.ui.nlpResult.predicted_category)}</b> (${(state.ui.nlpResult.confidence * 100).toFixed(1)}% confidence) · Model: ${esc(state.ui.nlpResult.model_used)}
            </div>
          ` : ""}
        </div>
      </div>
    </section>

    <section class="container" style="padding:36px 20px">
      <h2 style="font-size:22px;font-weight:800;margin-bottom:16px">8 Core Household Service Categories</h2>
      <div class="grid grid-4">
        ${state.data.categories.map((c) => `
          <div class="card" style="cursor:pointer" onclick="exploreCategory('${esc(c.slug)}')">
            <div class="badge badge-indigo mb-3">${esc(c.slug)}</div>
            <div style="font-weight:700;font-size:15px">${esc(c.name)}</div>
            <div class="muted mt-2">${esc(c.description)}</div>
          </div>
        `).join("")}
      </div>

      <h2 style="font-size:22px;font-weight:800;margin:34px 0 16px">Featured Verified Professionals</h2>
      <div class="grid grid-3">
        ${state.data.providers.slice(0, 6).map((p) => `
          <div class="card">
            <div class="flex-between">
              <div>
                <div style="font-weight:700">${esc(p.full_name)}</div>
                <div class="muted">${esc(p.business_name)} · ${esc(p.city)}</div>
              </div>
              <span class="badge badge-emerald">★ ${p.average_rating}</span>
            </div>
            <div class="muted mt-2">${esc(p.bio)}</div>
            <div class="flex-between mt-3">
              <span style="font-size:12px;font-weight:700">₹${p.base_hourly_rate}/hr · ${p.completed_jobs} jobs</span>
              <button class="btn btn-outline btn-sm" onclick="viewProviderModal(${p.id})">View Profile</button>
            </div>
          </div>
        `).join("")}
      </div>
    </section>
  `;
}

function exploreCategory(slug) {
  state.ui.categoryFilter = slug;
  if (state.user?.role === "customer") {
    state.customerTab = "discover";
    navigateTo("/customer");
  } else {
    navigateTo("/login");
  }
}

async function runHomeNlp() {
  const txt = document.getElementById("home-nlp-text")?.value?.trim();
  if (!txt) return;
  state.ui.homeNlpText = txt;
  state.ui.nlpResult = await apiFetch("/ai/classify-complaint", { method: "POST", json: { text: txt } });
  render();
}

/* ==================== AUTH PAGES ==================== */
function renderLogin() {
  document.getElementById("app-root").innerHTML = `
    <div class="container" style="max-width:440px;padding:48px 20px">
      <div class="card">
        <div style="display:flex;justify-content:center;margin-bottom:10px">${logoImgHtml(56)}</div>
        <h2 style="font-size:20px;font-weight:800;text-align:center">Sign In to GRUHASEVA</h2>
        <p class="muted" style="text-align:center;margin-bottom:18px">Customer, Provider &amp; Administrator Portal</p>
        <div id="login-err" class="alert alert-error hidden"></div>
        <form onsubmit="submitLogin(event)">
          <div class="mb-3">
            <label class="field-label">Email</label>
            <input id="login-email" type="email" required class="input" />
          </div>
          <div class="mb-3">
            <label class="field-label">Password</label>
            <input id="login-pass" type="password" required class="input" />
          </div>
          <button type="submit" class="btn btn-primary" style="width:100%">Sign In</button>
        </form>
        <div style="margin-top:18px;padding-top:14px;border-top:1px solid var(--border)">
          <div class="muted" style="font-weight:700;margin-bottom:8px">QUICK FILL DEMO ACCOUNTS</div>
          <div class="grid" style="gap:6px">
            <button class="btn btn-outline btn-sm" onclick="fillLogin('ananya@gruhaseva.in','Customer@123')">Customer — ananya@gruhaseva.in</button>
            <button class="btn btn-outline btn-sm" onclick="fillLogin('ramesh.plumbing@gruhaseva.in','Provider@123')">Provider — ramesh.plumbing@gruhaseva.in</button>
            <button class="btn btn-outline btn-sm" onclick="fillLogin('admin@gruhaseva.in','Admin@123')">Admin — admin@gruhaseva.in</button>
          </div>
        </div>
        <p class="muted mt-4" style="text-align:center">New user? <a href="#" onclick="event.preventDefault();navigateTo('/register')">Register here</a></p>
      </div>
    </div>
  `;
}

function fillLogin(email, pass) {
  document.getElementById("login-email").value = email;
  document.getElementById("login-pass").value = pass;
}

async function submitLogin(e) {
  e.preventDefault();
  const errEl = document.getElementById("login-err");
  errEl.classList.add("hidden");
  try {
    const res = await apiFetch("/auth/login", {
      method: "POST",
      json: {
        email: document.getElementById("login-email").value,
        password: document.getElementById("login-pass").value,
      },
    });
    state.token = res.access_token;
    state.user = res.user;
    localStorage.setItem("gruhaseva_token", res.access_token);
    localStorage.setItem("gruhaseva_user", JSON.stringify(res.user));
    navigateTo(roleHome(res.user.role));
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove("hidden");
  }
}

function renderRegister() {
  document.getElementById("app-root").innerHTML = `
    <div class="container" style="max-width:460px;padding:40px 20px">
      <div class="card">
        <div style="display:flex;justify-content:center;margin-bottom:10px">${logoImgHtml(56)}</div>
        <h2 style="font-size:20px;font-weight:800;text-align:center">Create Account</h2>
        <p class="muted" style="text-align:center;margin-bottom:16px">Register as a Customer or Service Provider</p>
        <div id="reg-err" class="alert alert-error hidden"></div>
        <form onsubmit="submitRegister(event)">
          <div class="mb-3">
            <label class="field-label">Role</label>
            <select id="reg-role" class="select" onchange="document.getElementById('reg-biz-wrap').classList.toggle('hidden', this.value!=='provider')">
              <option value="customer">Customer</option>
              <option value="provider">Service Provider</option>
            </select>
          </div>
          <div class="mb-3"><label class="field-label">Full Name</label><input id="reg-name" required class="input" /></div>
          <div class="mb-3"><label class="field-label">Email</label><input id="reg-email" type="email" required class="input" /></div>
          <div class="grid grid-2 mb-3">
            <div><label class="field-label">Phone</label><input id="reg-phone" class="input" /></div>
            <div><label class="field-label">City</label><input id="reg-city" value="Bengaluru" class="input" /></div>
          </div>
          <div id="reg-biz-wrap" class="mb-3 hidden"><label class="field-label">Business Name</label><input id="reg-biz" class="input" /></div>
          <div class="mb-3"><label class="field-label">Password (min 8 chars)</label><input id="reg-pass" type="password" minlength="8" required class="input" /></div>
          <button type="submit" class="btn btn-primary" style="width:100%">Create Account</button>
        </form>
        <p class="muted mt-4" style="text-align:center">Already registered? <a href="#" onclick="event.preventDefault();navigateTo('/login')">Sign in</a></p>
      </div>
    </div>
  `;
}

async function submitRegister(e) {
  e.preventDefault();
  const errEl = document.getElementById("reg-err");
  errEl.classList.add("hidden");
  try {
    const res = await apiFetch("/auth/register", {
      method: "POST",
      json: {
        role: document.getElementById("reg-role").value,
        full_name: document.getElementById("reg-name").value,
        email: document.getElementById("reg-email").value,
        phone: document.getElementById("reg-phone").value || null,
        city: document.getElementById("reg-city").value || "Bengaluru",
        business_name: document.getElementById("reg-biz").value || null,
        password: document.getElementById("reg-pass").value,
      },
    });
    state.token = res.access_token;
    state.user = res.user;
    localStorage.setItem("gruhaseva_token", res.access_token);
    localStorage.setItem("gruhaseva_user", JSON.stringify(res.user));
    navigateTo(roleHome(res.user.role));
  } catch (err) {
    errEl.textContent = err.message;
    errEl.classList.remove("hidden");
  }
}

/* ==================== PROVIDER DETAIL MODAL ==================== */
async function viewProviderModal(providerId) {
  const [prov, reviews, avail] = await Promise.all([
    apiFetch(`/providers/${providerId}`),
    apiFetch(`/reviews/${providerId}`),
    apiFetch(`/providers/${providerId}/availability`),
  ]);
  openModal(`
    <div class="flex-between mb-3">
      <div>
        <h3 style="font-size:18px;font-weight:800">${esc(prov.full_name)}</h3>
        <div class="muted">${esc(prov.business_name)} · ${esc(prov.city)} · ${prov.years_experience} yrs exp</div>
      </div>
      <button class="btn btn-outline btn-sm" onclick="closeModal()">Close</button>
    </div>
    <div class="flex-gap mb-3">
      <span class="badge badge-emerald">${esc(prov.verification_status)}</span>
      <span class="badge badge-amber">★ ${prov.average_rating} (${prov.total_reviews} reviews)</span>
      <span class="badge badge-indigo">${prov.completed_jobs} jobs completed</span>
    </div>
    <p style="font-size:13px">${esc(prov.bio || "")}</p>
    <div class="mt-4">
      <b style="font-size:13px">Services &amp; Rates</b>
      <div class="mt-2">${prov.services.map((s) => `<div class="flex-between" style="font-size:12.5px;padding:4px 0"><span>${esc(s.service_name)}</span><b>₹${s.custom_price}</b></div>`).join("") || "<div class='muted'>Base rate ₹" + prov.base_hourly_rate + "/hr</div>"}</div>
    </div>
    <div class="mt-4">
      <b style="font-size:13px">Working Hours</b>
      <div class="grid grid-2 mt-2" style="gap:6px">
        ${avail.map((a) => `<div style="font-size:12px;background:#f8fafc;padding:6px 8px;border-radius:8px"><b>${DAYS[a.day_of_week]}</b>: ${a.is_available ? `${a.start_time.slice(0,5)} - ${a.end_time.slice(0,5)}` : "Off"}</div>`).join("")}
      </div>
    </div>
    <div class="mt-4">
      <b style="font-size:13px">Recent Customer Reviews</b>
      ${reviews.length === 0 ? `<div class="muted mt-2">No reviews yet.</div>` : reviews.slice(0, 5).map((r) => `
        <div style="padding:8px 0;border-bottom:1px solid #f1f5f9;font-size:12px">
          <b>${esc(r.customer_name)}</b> · ★ ${r.rating}/5
          <div class="muted">${esc(r.comment || "")}</div>
        </div>
      `).join("")}
    </div>
  `);
}

/* ==================== CUSTOMER DASHBOARD ==================== */
async function loadCustomerData() {
  const [cats, svcs, provs, bks, prof, apps, preds, recs, rems, locs, comps, convs, dmgImgs] = await Promise.all([
    apiFetch("/services/categories"),
    apiFetch("/services"),
    apiFetch(`/ai/recommend-providers?${new URLSearchParams({
      ...(state.ui.categoryFilter ? { category_slug: state.ui.categoryFilter } : {}),
      ...(state.ui.providerCity ? { city: state.ui.providerCity } : {}),
      mode: "ml",
      limit: "12",
    })}`),
    apiFetch("/bookings"),
    apiFetch("/customers/profile"),
    apiFetch("/customers/appliances"),
    apiFetch("/ai/maintenance-prediction"),
    apiFetch("/customers/maintenance-records"),
    apiFetch("/customers/maintenance-reminders"),
    apiFetch("/customers/locations"),
    apiFetch("/complaints"),
    apiFetch("/conversations"),
    apiFetch("/ai/damage-images").catch(() => []),
  ]);
  Object.assign(state.data, {
    categories: cats,
    services: svcs,
    providers: provs.recommendations || [],
    bookings: bks,
    profile: prof,
    appliances: apps,
    predictions: preds,
    records: recs,
    reminders: rems,
    locations: locs,
    complaints: comps,
    conversations: convs,
    damageImages: dmgImgs || [],
  });
  if (!state.data.activeConvId && state.data.conversations.length > 0) {
    state.data.activeConvId = state.data.conversations[0].id;
    try {
      state.data.chatMessages = await apiFetch(`/conversations/${state.data.activeConvId}/messages`);
    } catch {}
  }
}

function renderCustomer() {
  const d = state.data;
  const filteredSvcs = d.services.filter((s) =>
    (!state.ui.categoryFilter || s.category_slug === state.ui.categoryFilter) &&
    (!state.ui.serviceSearch || s.name.toLowerCase().includes(state.ui.serviceSearch.toLowerCase()))
  );
  const filteredProvs = d.providers.filter((p) => {
    if (state.ui.providerMinRating && p.average_rating < Number(state.ui.providerMinRating)) return false;
    if (state.ui.providerVerifiedOnly && !p.ranking_factors?.verified) return false;
    if (state.ui.providerAvailOnly && !p.ranking_factors?.available) return false;
    if (state.ui.providerSearch) {
      const q = state.ui.providerSearch.toLowerCase();
      if (!p.provider_name.toLowerCase().includes(q) && !(p.business_name || "").toLowerCase().includes(q)) return false;
    }
    return true;
  });

  document.getElementById("app-root").innerHTML = `
    <div class="container" style="padding:24px 20px">
      <div class="tabs">
        ${[
          ["discover", "Discover & Book (AI)"],
          ["bookings", `My Bookings (${d.bookings.length})`],
          ["maintenance", "Predictive Maintenance"],
          ["complaints", "Complaints & Support"],
          ["messages", "Provider Chat"],
          ["profile", "Profile & Addresses"],
        ].map(([k, lbl]) => `<button class="tab ${state.customerTab === k ? "active" : ""}" onclick="state.customerTab='${k}';render()">${lbl}</button>`).join("")}
      </div>

      ${state.customerTab === "discover" ? `
        <div class="grid grid-sidebar">
          <div class="grid" style="align-content:start">
            <div class="card">
              <div style="font-weight:800;font-size:15px;margin-bottom:12px">✨ AI Issue &amp; Damage Analyzer</div>
              <div class="grid grid-2">
                <div>
                  <label class="field-label">Describe Problem (NLP Classifier)</label>
                  <textarea id="cust-nlp-input" class="textarea" rows="3" oninput="state.ui.custNlpText=this.value" placeholder="e.g., MCB trips when geyser runs...">${esc(state.ui.custNlpText)}</textarea>
                  <button class="btn btn-primary btn-sm mt-2" onclick="runCustNlp()">Detect Category</button>
                  ${state.ui.nlpResult ? `<div class="alert alert-info"><b>${esc(state.ui.nlpResult.predicted_category)}</b> (${(state.ui.nlpResult.confidence*100).toFixed(1)}%)${state.ui.nlpResult.requires_manual_selection ? " — Low confidence, please verify manually." : ""}</div>` : ""}
                </div>
                <div>
                  <label class="field-label">Upload Damage Photo (Computer Vision + Stored)</label>
                  <input type="file" accept="image/*" class="input" onchange="uploadDamagePhoto(this.files[0])" />
                  ${state.ui.uploadedDamagePath ? `<img src="${esc(state.ui.uploadedDamagePath)}" class="thumb-img" alt="Uploaded damage preview" />` : ""}
                  ${state.ui.cvResult ? `
                    <div class="alert alert-warn">
                      <b>${esc(state.ui.cvResult.predicted_damage)}</b> → ${esc(state.ui.cvResult.suggested_service_category)} (${(state.ui.cvResult.confidence*100).toFixed(1)}%)
                      <div class="muted mt-2">${esc(state.ui.cvResult.disclaimer)}</div>
                    </div>
                  ` : ""}
                </div>
              </div>
              ${d.damageImages?.length ? `
                <div class="mt-4" style="border-top:1px solid var(--border);padding-top:12px">
                  <div class="muted" style="font-weight:700;margin-bottom:8px">STORED DAMAGE PHOTOS (${d.damageImages.length})</div>
                  <div class="flex-gap">
                    ${d.damageImages.slice(0, 6).map((img) => `
                      <div style="width:92px;font-size:10.5px;text-align:center">
                        <img src="${esc(img.image_path)}" style="width:92px;height:62px;object-fit:cover;border-radius:8px;border:1px solid var(--border)" alt="${esc(img.predicted_damage || "Damage")}" />
                        <div class="muted" style="font-size:10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(img.suggested_category || "Saved")}</div>
                      </div>
                    `).join("")}
                  </div>
                </div>
              ` : ""}
            </div>

            <div class="card">
              <div class="flex-between mb-3">
                <b style="font-size:15px">Household Services Catalog</b>
                <div class="flex-gap">
                  <select class="select" style="width:170px" onchange="state.ui.categoryFilter=this.value;loadCustomerData().then(render)">
                    <option value="">All Categories</option>
                    ${d.categories.map((c) => `<option value="${esc(c.slug)}" ${state.ui.categoryFilter === c.slug ? "selected" : ""}>${esc(c.name)}</option>`).join("")}
                  </select>
                  <input class="input" style="width:170px" placeholder="Search services..." value="${esc(state.ui.serviceSearch)}" oninput="state.ui.serviceSearch=this.value;updateServiceGrid()" />
                </div>
              </div>
              <div id="service-cards-grid" class="grid grid-2">
                ${renderServiceCards(filteredSvcs)}
              </div>
            </div>

            <div class="card">
              <div class="flex-between mb-3">
                <b style="font-size:15px">ML-Recommended Service Providers</b>
                <div class="flex-gap">
                  <input class="input" style="width:130px" placeholder="Search provider..." value="${esc(state.ui.providerSearch)}" oninput="state.ui.providerSearch=this.value;updateProviderGrid()" />
                  <input class="input" style="width:110px" placeholder="City..." value="${esc(state.ui.providerCity)}" onchange="state.ui.providerCity=this.value;loadCustomerData().then(render)" />
                  <select class="select" style="width:115px" onchange="state.ui.providerMinRating=this.value;updateProviderGrid()">
                    <option value="">Any Rating</option>
                    <option value="4.5" ${state.ui.providerMinRating === "4.5" ? "selected" : ""}>★ 4.5+</option>
                    <option value="4.0" ${state.ui.providerMinRating === "4.0" ? "selected" : ""}>★ 4.0+</option>
                  </select>
                </div>
              </div>
              <div class="flex-gap mb-3" style="font-size:12px">
                <label class="flex-gap" style="cursor:pointer"><input type="checkbox" ${state.ui.providerVerifiedOnly ? "checked" : ""} onchange="state.ui.providerVerifiedOnly=this.checked;updateProviderGrid()" /> Verified Only</label>
                <label class="flex-gap" style="cursor:pointer"><input type="checkbox" ${state.ui.providerAvailOnly ? "checked" : ""} onchange="state.ui.providerAvailOnly=this.checked;updateProviderGrid()" /> Available Only</label>
              </div>
              <div id="provider-cards-grid" class="grid grid-2">
                ${renderProviderCards(filteredProvs)}
              </div>
            </div>
          </div>

          <div class="card" style="height:fit-content;position:sticky;top:84px">
            <b style="font-size:15px">📅 Schedule &amp; Book</b>
            <form onsubmit="submitBooking(event)" class="mt-3">
              <div class="mb-3">
                <label class="field-label">Service</label>
                <select id="bk-service" required class="select" onchange="state.ui.selectedServiceId=this.value">
                  <option value="">Select service...</option>
                  ${d.services.map((s) => `<option value="${s.id}" ${state.ui.selectedServiceId == s.id ? "selected" : ""}>${esc(s.name)} (₹${s.base_price})</option>`).join("")}
                </select>
              </div>
              <div class="grid grid-2 mb-3">
                <div><label class="field-label">Date</label><input id="bk-date" type="date" value="2026-12-20" required class="input" /></div>
                <div><label class="field-label">Hour</label>
                  <select id="bk-hour" class="select">
                    ${[9,10,11,12,14,15,16,17,18].map((h) => `<option value="${h}">${h}:00</option>`).join("")}
                  </select>
                </div>
              </div>
              <button type="button" class="btn btn-amber btn-sm mb-3" style="width:100%" onclick="runSmartSchedule()">Auto-Find Optimal Slot &amp; Provider (AI)</button>
              ${state.ui.scheduleSuggestion ? `
                <div class="alert alert-success mb-3">
                  Suggested: <b>${esc(state.ui.scheduleSuggestion.suggested_provider_name || "None")}</b> · ${state.ui.scheduleSuggestion.estimated_travel_km ?? "-"} km · Conflicts avoided: ${state.ui.scheduleSuggestion.conflict_count}
                </div>
              ` : ""}
              <div class="mb-3">
                <label class="field-label">Provider</label>
                <select id="bk-provider" class="select">
                  <option value="">Auto-assign / Any verified</option>
                  ${d.providers.map((p) => `<option value="${p.provider_id}" ${state.ui.selectedProviderId == p.provider_id ? "selected" : ""}>${esc(p.provider_name)} (★${p.average_rating})</option>`).join("")}
                </select>
              </div>
              ${d.locations.length ? `
                <div class="mb-3">
                  <label class="field-label">Saved Location Quick-Pick</label>
                  <select class="select" onchange="applySavedLocation(this.value)">
                    <option value="">Choose saved address...</option>
                    ${d.locations.map((l) => `<option value="${l.id}">${esc(l.label)} — ${esc(l.address_line1)}</option>`).join("")}
                  </select>
                </div>
              ` : ""}
              <div class="mb-3">
                <label class="field-label">Service Address</label>
                <input id="bk-addr" required class="input" value="${esc(d.profile?.default_address || "14, 4th Cross, Indiranagar")}" />
              </div>
              <div class="mb-3">
                <label class="field-label">City</label>
                <input id="bk-city" required class="input" value="${esc(d.profile?.city || "Bengaluru")}" />
              </div>
              <button type="submit" class="btn btn-primary" style="width:100%">Confirm Booking</button>
              ${state.ui.bookingFeedback ? `<div class="alert alert-info">${esc(state.ui.bookingFeedback)}</div>` : ""}
            </form>
          </div>
        </div>
      ` : ""}

      ${state.customerTab === "bookings" ? `
        <div class="grid" style="gap:14px">
          ${d.bookings.length === 0 ? `<div class="card muted">No bookings yet.</div>` : d.bookings.map((b) => `
            <div class="card">
              <div class="flex-between">
                <div>
                  <span class="badge badge-indigo">${esc(b.booking_code)}</span>
                  <b style="font-size:15px;margin-left:8px">${esc(b.service_name)}</b>
                  <div class="muted mt-2">Provider: ${esc(b.provider_name || "Pending")} · Scheduled: ${new Date(b.scheduled_at).toLocaleString()}</div>
                  <div class="muted">Address: ${esc(b.service_address)}</div>
                  ${b.damage_image_path ? `<img src="${esc(b.damage_image_path)}" class="thumb-img" alt="Damage photo" />` : ""}
                </div>
                <div style="text-align:right">
                  <span class="badge ${b.status === "completed" ? "badge-emerald" : b.status === "cancelled" ? "badge-rose" : "badge-amber"}">${esc(b.status)}</span>
                  <div style="font-weight:800;font-size:16px;margin-top:4px">₹${fmtINR(b.final_price ?? b.quoted_price)}</div>
                  <div class="muted">Payment: ${esc(b.payment_status)}</div>
                </div>
              </div>
              ${b.status_history?.length ? `
                <div class="timeline">
                  ${b.status_history.map((h) => `<div class="timeline-item"><b>${esc(h.to_status)}</b> · ${new Date(h.changed_at).toLocaleString()} — ${esc(h.notes || "")}</div>`).join("")}
                </div>
              ` : ""}
              <div class="flex-gap mt-3">
                ${b.payment_status !== "paid" && !["cancelled","rejected"].includes(b.status) ? `
                  <button class="btn btn-emerald btn-sm" onclick="openPayModal(${b.id}, ${b.final_price ?? b.quoted_price})">Pay Online</button>
                ` : ""}
                ${["pending","confirmed"].includes(b.status) ? `
                  <button class="btn btn-outline btn-sm" onclick="openRescheduleModal(${b.id})">Reschedule</button>
                ` : ""}
                ${["pending","confirmed","in_progress"].includes(b.status) ? `
                  <button class="btn btn-rose btn-sm" onclick="openCancelModal(${b.id})">Cancel</button>
                ` : ""}
                ${b.provider_id ? `
                  <button class="btn btn-outline btn-sm" onclick="startProviderChat(${b.provider_id})">Message Provider</button>
                ` : ""}
                ${b.status === "completed" && !b.has_review ? `
                  <button class="btn btn-amber btn-sm" onclick="openReviewModal(${b.id})">Rate &amp; Review</button>
                ` : ""}
                ${b.has_review ? `
                  <span class="badge badge-amber">★ Rated ${b.review_rating}/5</span>
                ` : ""}
              </div>
            </div>
          `).join("")}
        </div>
      ` : ""}

      ${state.customerTab === "maintenance" ? `
        <div class="grid grid-sidebar">
          <div class="grid">
            <div class="card">
              <b style="font-size:15px">🧠 ML Predictive Maintenance Alerts</b>
              <div class="grid mt-3" style="gap:10px">
                ${d.predictions.map((p) => `
                  <div style="padding:12px;border:1px solid var(--border);border-radius:10px" class="flex-between">
                    <div>
                      <b>${esc(p.appliance_name)}</b> <span class="muted">(${esc(p.appliance_type)})</span>
                      <div class="muted mt-2">${esc(p.recommendation)}</div>
                      <div class="muted">Suggested date: ${esc(p.suggested_maintenance_date)} · Model: ${esc(p.model_used)}</div>
                    </div>
                    <span class="badge ${p.risk_level === "high" ? "badge-rose" : p.risk_level === "medium" ? "badge-amber" : "badge-emerald"}">
                      ${esc(p.risk_level)} (${(p.failure_risk_score * 100).toFixed(0)}%)
                    </span>
                  </div>
                `).join("")}
              </div>
            </div>
            <div class="card">
              <b style="font-size:15px">Preventive Reminders &amp; Maintenance Records</b>
              ${d.reminders.map((r) => `
                <div class="alert alert-warn flex-between">
                  <span><b>${esc(r.suggested_date)}</b>: ${esc(r.recommendation_text)}</span>
                  <div class="flex-gap">
                    <button class="btn btn-emerald btn-sm" onclick="updateReminder(${r.id}, 'complete')">Done</button>
                    <button class="btn btn-outline btn-sm" onclick="updateReminder(${r.id}, 'dismiss')">Dismiss</button>
                  </div>
                </div>
              `).join("")}
              <div class="mt-4">
                ${d.records.map((r) => `<div style="padding:8px 0;border-bottom:1px solid #f1f5f9;font-size:12.5px"><b>${esc(r.service_type)}</b> (${esc(r.performed_date)}) — ₹${fmtINR(r.cost)}<div class="muted">${esc(r.technician_notes || "")}</div></div>`).join("")}
              </div>
            </div>
          </div>
          <div class="grid" style="align-content:start">
            <div class="card">
              <b style="font-size:15px">Register Household Appliance</b>
              <form onsubmit="addAppliance(event)" class="mt-3">
                <div class="mb-3"><label class="field-label">Appliance Name</label><input id="app-name" required class="input" placeholder="e.g., Hall Split AC" /></div>
                <div class="mb-3"><label class="field-label">Type</label>
                  <select id="app-type" class="select">
                    <option value="air_conditioner">Air Conditioner</option>
                    <option value="washing_machine">Washing Machine</option>
                    <option value="refrigerator">Refrigerator</option>
                    <option value="water_heater">Water Heater</option>
                    <option value="water_purifier">Water Purifier</option>
                  </select>
                </div>
                <div class="mb-3"><label class="field-label">Brand</label><input id="app-brand" class="input" /></div>
                <div class="mb-3"><label class="field-label">Installed Date</label><input id="app-date" type="date" value="2024-06-01" required class="input" /></div>
                <div class="mb-3"><label class="field-label">Usage (hrs/day)</label><input id="app-hrs" type="number" step="0.5" value="5" class="input" /></div>
                <button type="submit" class="btn btn-primary" style="width:100%">Add Appliance</button>
              </form>
            </div>
            <div class="card">
              <b style="font-size:15px">Log Maintenance Record</b>
              <form onsubmit="addMaintRecord(event)" class="mt-3">
                <div class="mb-3"><label class="field-label">Appliance</label>
                  <select id="mr-app" class="select">
                    <option value="">General Household</option>
                    ${d.appliances.map((a) => `<option value="${a.id}">${esc(a.name)}</option>`).join("")}
                  </select>
                </div>
                <div class="mb-3"><label class="field-label">Service Performed</label><input id="mr-svc" required class="input" placeholder="e.g., Coil cleaning" /></div>
                <div class="grid grid-2 mb-3">
                  <div><label class="field-label">Date</label><input id="mr-date" type="date" value="2026-12-13" required class="input" /></div>
                  <div><label class="field-label">Cost (₹)</label><input id="mr-cost" type="number" value="650" class="input" /></div>
                </div>
                <div class="mb-3"><label class="field-label">Technician Notes</label><input id="mr-notes" class="input" placeholder="Filter cleaned, pressure OK" /></div>
                <button type="submit" class="btn btn-outline btn-sm" style="width:100%">Save Record</button>
              </form>
            </div>
          </div>
        </div>
      ` : ""}

      ${state.customerTab === "complaints" ? `
        <div class="grid grid-2">
          <div class="card">
            <b style="font-size:15px">Submit Service Complaint (Auto-Classified)</b>
            <form onsubmit="submitComplaint(event)" class="mt-3">
              <div class="mb-3"><label class="field-label">Complaint Description</label><textarea id="comp-text" required rows="4" class="textarea" placeholder="Describe the issue..."></textarea></div>
              <div class="mb-3"><label class="field-label">Severity</label>
                <select id="comp-sev" class="select">
                  <option value="low">Low</option>
                  <option value="medium" selected>Medium</option>
                  <option value="high">High</option>
                  <option value="critical">Critical</option>
                </select>
              </div>
              <button type="submit" class="btn btn-primary">Submit Complaint</button>
            </form>
          </div>
          <div class="card">
            <b style="font-size:15px">My Complaints</b>
            <div class="mt-3">
              ${d.complaints.map((c) => `
                <div style="padding:10px;border:1px solid var(--border);border-radius:10px;margin-bottom:8px;font-size:12.5px">
                  <div class="flex-between"><b>${esc(c.predicted_category || "General")}</b><span class="badge badge-indigo">${esc(c.status)}</span></div>
                  <div class="muted mt-2">${esc(c.complaint_text)}</div>
                  ${c.admin_resolution_notes ? `<div class="alert alert-success">Resolution: ${esc(c.admin_resolution_notes)}</div>` : ""}
                </div>
              `).join("") || `<div class="muted">No complaints submitted.</div>`}
            </div>
          </div>
        </div>
      ` : ""}

      ${state.customerTab === "messages" ? renderChatSection(d) : ""}

      ${state.customerTab === "profile" ? `
        <div class="grid grid-2">
          <form onsubmit="saveCustomerProfile(event)" class="card">
            <b style="font-size:15px">Customer Profile</b>
            <div class="mt-3 mb-3"><label class="field-label">Full Name</label><input id="cp-name" class="input" value="${esc(d.profile?.full_name)}" /></div>
            <div class="mb-3"><label class="field-label">Phone</label><input id="cp-phone" class="input" value="${esc(d.profile?.phone || "")}" /></div>
            <div class="mb-3"><label class="field-label">Default Address</label><textarea id="cp-addr" class="textarea">${esc(d.profile?.default_address || "")}</textarea></div>
            <div class="grid grid-2 mb-3">
              <div><label class="field-label">City</label><input id="cp-city" class="input" value="${esc(d.profile?.city || "")}" /></div>
              <div><label class="field-label">Postal Code</label><input id="cp-pin" class="input" value="${esc(d.profile?.postal_code || "")}" /></div>
            </div>
            <button type="submit" class="btn btn-primary">Save Profile</button>
          </form>
          <div class="card">
            <b style="font-size:15px">Saved Service Locations</b>
            <div class="mt-3 mb-3">
              ${d.locations.map((l) => `
                <div class="flex-between" style="padding:8px;border:1px solid var(--border);border-radius:8px;margin-bottom:6px;font-size:12.5px">
                  <span><b>${esc(l.label)}</b> ${l.is_default ? `<span class="badge badge-emerald">Default</span>` : ""}: ${esc(l.address_line1)}, ${esc(l.city)} (${esc(l.postal_code)})</span>
                  <div class="flex-gap">
                    ${!l.is_default ? `<button class="btn btn-outline btn-sm" onclick="setDefaultLocation(${l.id})">Set Default</button>` : ""}
                    <button class="btn btn-rose btn-sm" onclick="deleteLocation(${l.id})">Delete</button>
                  </div>
                </div>
              `).join("")}
            </div>
            <form onsubmit="addLocation(event)">
              <div class="grid grid-2 mb-3">
                <input id="loc-lbl" placeholder="Label (Home/Office)" required class="input" />
                <input id="loc-pin" placeholder="Postal Code" required class="input" />
              </div>
              <input id="loc-addr" placeholder="Street address" required class="input mb-3" />
              <input id="loc-city" value="Bengaluru" required class="input mb-3" />
              <button type="submit" class="btn btn-outline btn-sm">Add Address</button>
            </form>
          </div>
        </div>
      ` : ""}
    </div>
  `;
}

function renderServiceCards(list) {
  return list.map((s) => `
    <div class="card" style="box-shadow:none;cursor:pointer;border-color:${state.ui.selectedServiceId == s.id ? "var(--primary)" : "var(--border)"};background:${state.ui.selectedServiceId == s.id ? "var(--primary-soft)" : "#fff"}" onclick="state.ui.selectedServiceId='${s.id}';render()">
      <div class="flex-between">
        <b>${esc(s.name)}</b>
        <b style="color:var(--primary)">₹${s.base_price}</b>
      </div>
      <div class="muted mt-2">${esc(s.description)}</div>
      <div class="muted mt-2">${esc(s.category_name)} · ~${s.estimated_duration_minutes} mins</div>
    </div>
  `).join("") || `<div class="muted">No matching services.</div>`;
}

function renderProviderCards(list) {
  return list.map((p) => `
    <div class="card" style="box-shadow:none;border-color:${state.ui.selectedProviderId == p.provider_id ? "var(--primary)" : "var(--border)"}">
      <div class="flex-between">
        <div>
          <b>${esc(p.provider_name)}</b>
          <div class="muted">${esc(p.business_name)} · ${esc(p.city)}</div>
        </div>
        <span class="badge badge-amber">★ ${p.average_rating}</span>
      </div>
      <div class="muted mt-2">₹${p.base_hourly_rate}/hr · ${p.completed_jobs} jobs · ~${p.estimated_distance_km} km</div>
      <div class="flex-gap mt-3">
        <button class="btn btn-primary btn-sm" onclick="state.ui.selectedProviderId='${p.provider_id}';render()">Select</button>
        <button class="btn btn-outline btn-sm" onclick="viewProviderModal(${p.provider_id})">Profile &amp; Reviews</button>
        <button class="btn btn-outline btn-sm" onclick="startProviderChat(${p.provider_id})">Message</button>
      </div>
    </div>
  `).join("") || `<div class="muted">No providers match current filters.</div>`;
}

function updateServiceGrid() {
  const el = document.getElementById("service-cards-grid");
  if (!el) return;
  const filtered = state.data.services.filter((s) =>
    (!state.ui.categoryFilter || s.category_slug === state.ui.categoryFilter) &&
    (!state.ui.serviceSearch || s.name.toLowerCase().includes(state.ui.serviceSearch.toLowerCase()))
  );
  el.innerHTML = renderServiceCards(filtered);
}

function updateProviderGrid() {
  const el = document.getElementById("provider-cards-grid");
  if (!el) return;
  const filtered = state.data.providers.filter((p) => {
    if (state.ui.providerMinRating && p.average_rating < Number(state.ui.providerMinRating)) return false;
    if (state.ui.providerVerifiedOnly && !p.ranking_factors?.verified) return false;
    if (state.ui.providerAvailOnly && !p.ranking_factors?.available) return false;
    if (state.ui.providerSearch) {
      const q = state.ui.providerSearch.toLowerCase();
      if (!p.provider_name.toLowerCase().includes(q) && !(p.business_name || "").toLowerCase().includes(q)) return false;
    }
    return true;
  });
  el.innerHTML = renderProviderCards(filtered);
}

function applySavedLocation(locId) {
  const loc = state.data.locations.find((l) => String(l.id) === String(locId));
  if (!loc) return;
  const addrEl = document.getElementById("bk-addr");
  const cityEl = document.getElementById("bk-city");
  if (addrEl) addrEl.value = loc.address_line1;
  if (cityEl) cityEl.value = loc.city;
}

function renderChatSection(d) {
  const activeConv = d.conversations.find((c) => c.id === d.activeConvId);
  return `
    <div class="card grid" style="grid-template-columns:250px 1fr;padding:0;overflow:hidden;min-height:400px">
      <div style="border-right:1px solid var(--border);padding:14px">
        <b style="font-size:13.5px">Conversations</b>
        <div class="mt-3">
          ${d.conversations.map((c) => `
            <div onclick="openConversation(${c.id})" style="padding:9px;border-radius:9px;cursor:pointer;font-size:12px;margin-bottom:6px;background:${d.activeConvId === c.id ? "var(--primary-soft)" : "#f8fafc"};font-weight:${d.activeConvId === c.id ? "700" : "500"}">
              ${esc(c.other_party_name)}
            </div>
          `).join("") || `<div class="muted">No conversations yet. Click "Message" on any provider or booking.</div>`}
        </div>
      </div>
      <div style="display:flex;flex-direction:column">
        <div style="padding:10px 14px;border-bottom:1px solid var(--border);font-size:12.5px;font-weight:700;background:#f8fafc">
          ${activeConv ? `Chat with ${esc(activeConv.other_party_name)}` : "Select a conversation"}
        </div>
        <div id="chat-scroll-box" style="flex:1;padding:14px;max-height:320px;overflow-y:auto">
          ${d.chatMessages.length === 0 ? `<div class="muted">No messages yet. Say hello below!</div>` : d.chatMessages.map((m) => `
            <div style="padding:8px 12px;background:${m.sender_id === state.user?.id ? "var(--primary-soft)" : "#f1f5f9"};border-radius:10px;margin-bottom:8px;font-size:12.5px">
              <b>${esc(m.sender_name)}:</b> ${esc(m.content)}
            </div>
          `).join("")}
        </div>
        <form onsubmit="sendConvMessage(event)" style="display:flex;gap:8px;padding:10px;border-top:1px solid var(--border)">
          <input id="conv-msg-input" class="input" placeholder="${activeConv ? "Type message..." : "Select a conversation first..."}" ${activeConv ? "" : "disabled"} />
          <button type="submit" class="btn btn-primary btn-sm" ${activeConv ? "" : "disabled"}>Send</button>
        </form>
      </div>
    </div>
  `;
}

async function runCustNlp() {
  const txt = document.getElementById("cust-nlp-input")?.value?.trim();
  if (!txt) return;
  state.ui.custNlpText = txt;
  const res = await apiFetch("/ai/classify-complaint", { method: "POST", json: { text: txt } });
  state.ui.nlpResult = res;
  if (!res.requires_manual_selection) {
    state.ui.categoryFilter = res.category_slug;
    await loadCustomerData();
  }
  render();
}

async function uploadDamagePhoto(file) {
  if (!file) return;
  try {
    const fd = new FormData();
    fd.append("file", file);
    const cv = await apiFetch("/ai/classify-damage", { method: "POST", body: fd });
    state.ui.cvResult = cv;
    state.ui.uploadedDamagePath = cv.image_path;
    if (!cv.requires_manual_selection) {
      state.ui.categoryFilter = cv.category_slug;
    }
    await loadCustomerData();
    render();
  } catch (err) {
    alert(err.message || "Damage photo upload failed");
  }
}

async function runSmartSchedule() {
  const svcId = document.getElementById("bk-service")?.value;
  if (!svcId) return alert("Select a service first.");
  const res = await apiFetch("/ai/schedule", {
    method: "POST",
    json: {
      service_id: Number(svcId),
      preferred_date: document.getElementById("bk-date").value,
      preferred_hour: Number(document.getElementById("bk-hour").value),
      city: document.getElementById("bk-city").value,
    },
  });
  state.ui.scheduleSuggestion = res;
  if (res.suggested_provider_id) state.ui.selectedProviderId = String(res.suggested_provider_id);
  render();
}

async function submitBooking(e) {
  e.preventDefault();
  try {
    const dt = `${document.getElementById("bk-date").value}T${String(document.getElementById("bk-hour").value).padStart(2, "0")}:00:00Z`;
    const provVal = document.getElementById("bk-provider").value;
    const res = await apiFetch("/bookings", {
      method: "POST",
      json: {
        service_id: Number(document.getElementById("bk-service").value),
        provider_id: provVal ? Number(provVal) : null,
        service_address: document.getElementById("bk-addr").value,
        city: document.getElementById("bk-city").value,
        scheduled_at: dt,
        issue_description: document.getElementById("cust-nlp-input")?.value || null,
        predicted_category: state.ui.nlpResult?.predicted_category || state.ui.cvResult?.suggested_service_category || null,
        damage_image_path: state.ui.uploadedDamagePath,
      },
    });
    state.ui.bookingFeedback = `Booking ${res.booking_code} created!`;
    await loadCustomerData();
    state.customerTab = "bookings";
    render();
  } catch (err) {
    state.ui.bookingFeedback = err.message;
    render();
  }
}

/* Customer Booking Modals (Zero browser prompt()) */
function openPayModal(id, amount) {
  openModal(`
    <div class="flex-between mb-3"><h3>Complete Payment</h3><button class="btn btn-outline btn-sm" onclick="closeModal()">Close</button></div>
    <p class="muted mb-3">Amount due: <b>₹${fmtINR(amount)}</b>. Raw payment card numbers are never stored on GRUHASEVA servers.</p>
    <form onsubmit="confirmPay(event, ${id})">
      <div class="mb-3"><label class="field-label">Payment Method</label>
        <select id="pay-method" class="select">
          <option value="upi">UPI (Instant Settlement)</option>
          <option value="card_token">Tokenized Card</option>
          <option value="netbanking">NetBanking</option>
          <option value="wallet">Digital Wallet</option>
          <option value="cash">Cash After Service</option>
        </select>
      </div>
      <button type="submit" class="btn btn-emerald" style="width:100%">Pay ₹${fmtINR(amount)}</button>
    </form>
  `);
}
async function confirmPay(e, id) {
  e.preventDefault();
  await apiFetch(`/bookings/${id}/pay`, { method: "POST", json: { booking_id: id, payment_method: document.getElementById("pay-method").value } });
  closeModal();
  await loadCustomerData();
  render();
}

function openRescheduleModal(id) {
  openModal(`
    <div class="flex-between mb-3"><h3>Reschedule Booking</h3><button class="btn btn-outline btn-sm" onclick="closeModal()">Close</button></div>
    <form onsubmit="confirmReschedule(event, ${id})">
      <div class="grid grid-2 mb-3">
        <div><label class="field-label">New Date</label><input id="rs-date" type="date" value="2026-12-22" required class="input" /></div>
        <div><label class="field-label">Hour</label><select id="rs-hour" class="select">${[9,10,11,12,14,15,16,17,18].map((h)=>`<option value="${h}">${h}:00</option>`).join("")}</select></div>
      </div>
      <div class="mb-3"><label class="field-label">Reason (optional)</label><input id="rs-reason" class="input" placeholder="Schedule conflict" /></div>
      <button type="submit" class="btn btn-primary" style="width:100%">Save New Slot</button>
    </form>
  `);
}
async function confirmReschedule(e, id) {
  e.preventDefault();
  const iso = `${document.getElementById("rs-date").value}T${String(document.getElementById("rs-hour").value).padStart(2, "0")}:00:00Z`;
  await apiFetch(`/bookings/${id}/reschedule`, { method: "PUT", json: { scheduled_at: iso, reason: document.getElementById("rs-reason").value || "Customer requested" } });
  closeModal();
  await loadCustomerData();
  render();
}

function openCancelModal(id) {
  openModal(`
    <div class="flex-between mb-3"><h3>Cancel Booking</h3><button class="btn btn-outline btn-sm" onclick="closeModal()">Close</button></div>
    <form onsubmit="confirmCancel(event, ${id})">
      <div class="mb-3"><label class="field-label">Cancellation Reason</label><textarea id="cn-reason" required minlength="3" rows="3" class="textarea" placeholder="Please share why you are cancelling..."></textarea></div>
      <button type="submit" class="btn btn-rose" style="width:100%">Confirm Cancellation</button>
    </form>
  `);
}
async function confirmCancel(e, id) {
  e.preventDefault();
  await apiFetch(`/bookings/${id}/cancel`, { method: "POST", json: { reason: document.getElementById("cn-reason").value } });
  closeModal();
  await loadCustomerData();
  render();
}

function openReviewModal(id) {
  openModal(`
    <div class="flex-between mb-3"><h3>Rate &amp; Review Service</h3><button class="btn btn-outline btn-sm" onclick="closeModal()">Close</button></div>
    <div id="rv-err" class="alert alert-error hidden"></div>
    <form onsubmit="confirmReview(event, ${id})">
      <div class="mb-3"><label class="field-label">Rating</label>
        <select id="rv-rating" class="select">
          <option value="5">5 Stars — Excellent</option>
          <option value="4">4 Stars — Good</option>
          <option value="3">3 Stars — Average</option>
          <option value="2">2 Stars — Below Average</option>
          <option value="1">1 Star — Poor</option>
        </select>
      </div>
      <div class="mb-3"><label class="field-label">Comment</label><textarea id="rv-comment" rows="3" class="textarea" placeholder="Share your experience..."></textarea></div>
      <button type="submit" class="btn btn-amber" style="width:100%">Submit Review</button>
    </form>
  `);
}
async function confirmReview(e, id) {
  e.preventDefault();
  const errEl = document.getElementById("rv-err");
  if (errEl) errEl.classList.add("hidden");
  try {
    await apiFetch("/reviews", {
      method: "POST",
      json: {
        booking_id: id,
        rating: Number(document.getElementById("rv-rating").value),
        comment: document.getElementById("rv-comment").value,
      },
    });
    closeModal();
    state.ui.bookingFeedback = "Thank you! Your rating has been submitted and the provider has been notified.";
    await loadCustomerData();
    render();
  } catch (err) {
    if (errEl) {
      errEl.textContent = err.message;
      errEl.classList.remove("hidden");
    } else {
      alert(err.message);
    }
  }
}

async function startProviderChat(providerId) {
  try {
    const res = await apiFetch("/conversations", { method: "POST", json: { provider_id: Number(providerId) } });
    state.data.activeConvId = res.id;
    state.data.chatMessages = await apiFetch(`/conversations/${res.id}/messages`);
    state.customerTab = "messages";
    await loadCustomerData();
    render();
  } catch (err) {
    alert(err.message || "Unable to open conversation");
  }
}
async function startCustomerChat(customerId, bookingId = null) {
  try {
    const res = await apiFetch("/conversations", { method: "POST", json: { customer_id: Number(customerId), booking_id: bookingId } });
    state.data.activeConvId = res.id;
    state.data.chatMessages = await apiFetch(`/conversations/${res.id}/messages`);
    state.providerTab = "messages";
    await loadProviderData();
    render();
  } catch (err) {
    alert(err.message || "Unable to open conversation");
  }
}
async function openConversation(id) {
  state.data.activeConvId = id;
  state.data.chatMessages = await apiFetch(`/conversations/${id}/messages`);
  render();
}
async function sendConvMessage(e) {
  e.preventDefault();
  const inp = document.getElementById("conv-msg-input");
  const txt = inp?.value?.trim();
  if (!txt) return;
  if (!state.data.activeConvId) {
    alert("Please select a conversation first.");
    return;
  }
  try {
    const msg = await apiFetch(`/conversations/${state.data.activeConvId}/messages`, { method: "POST", json: { content: txt } });
    if (!state.data.chatMessages.some((m) => m.id === msg.id)) {
      state.data.chatMessages.push(msg);
    }
    if (inp) inp.value = "";
    render();
  } catch (err) {
    alert(err.message || "Failed to send message");
  }
}
async function addAppliance(e) {
  e.preventDefault();
  await apiFetch("/customers/appliances", {
    method: "POST",
    json: {
      name: document.getElementById("app-name").value,
      appliance_type: document.getElementById("app-type").value,
      brand: document.getElementById("app-brand").value,
      installation_date: document.getElementById("app-date").value,
      usage_hours_per_day: Number(document.getElementById("app-hrs").value),
    },
  });
  await loadCustomerData();
  render();
}
async function addMaintRecord(e) {
  e.preventDefault();
  const appVal = document.getElementById("mr-app").value;
  await apiFetch("/customers/maintenance-records", {
    method: "POST",
    json: {
      appliance_id: appVal ? Number(appVal) : null,
      service_type: document.getElementById("mr-svc").value,
      performed_date: document.getElementById("mr-date").value,
      cost: Number(document.getElementById("mr-cost").value || 0),
      technician_notes: document.getElementById("mr-notes").value,
    },
  });
  await loadCustomerData();
  render();
}
async function updateReminder(id, action) {
  await apiFetch(`/customers/maintenance-reminders/${id}?action=${action}`, { method: "PUT" });
  await loadCustomerData();
  render();
}
async function submitComplaint(e) {
  e.preventDefault();
  await apiFetch("/complaints", {
    method: "POST",
    json: {
      complaint_text: document.getElementById("comp-text").value,
      severity: document.getElementById("comp-sev").value,
    },
  });
  await loadCustomerData();
  render();
}
async function saveCustomerProfile(e) {
  e.preventDefault();
  await apiFetch("/customers/profile", {
    method: "PUT",
    json: {
      full_name: document.getElementById("cp-name").value,
      phone: document.getElementById("cp-phone").value,
      default_address: document.getElementById("cp-addr").value,
      city: document.getElementById("cp-city").value,
      postal_code: document.getElementById("cp-pin").value,
    },
  });
  await loadCustomerData();
  render();
}
async function addLocation(e) {
  e.preventDefault();
  await apiFetch("/customers/locations", {
    method: "POST",
    json: {
      label: document.getElementById("loc-lbl").value,
      address_line1: document.getElementById("loc-addr").value,
      city: document.getElementById("loc-city").value,
      postal_code: document.getElementById("loc-pin").value,
    },
  });
  await loadCustomerData();
  render();
}
async function setDefaultLocation(id) {
  await apiFetch(`/customers/locations/${id}/default`, { method: "PUT" });
  await loadCustomerData();
  render();
}
async function deleteLocation(id) {
  await apiFetch(`/customers/locations/${id}`, { method: "DELETE" });
  await loadCustomerData();
  render();
}

/* ==================== PROVIDER DASHBOARD ==================== */
async function loadProviderData() {
  const [dash, bks, avail, svcs, convs] = await Promise.all([
    apiFetch("/providers/me/dashboard"),
    apiFetch("/bookings"),
    apiFetch("/providers/availability"),
    apiFetch("/services"),
    apiFetch("/conversations"),
  ]);
  state.data.providerDash = dash;
  state.data.bookings = bks;
  state.data.providerAvail = avail;
  state.data.services = svcs;
  state.data.conversations = convs;
  if (!state.data.activeConvId && convs.length > 0) {
    state.data.activeConvId = convs[0].id;
    try {
      state.data.chatMessages = await apiFetch(`/conversations/${state.data.activeConvId}/messages`);
    } catch {}
  }
}

function renderProvider() {
  const d = state.data;
  const prof = d.providerDash?.profile;
  const m = d.providerDash?.metrics;
  const reviews = d.providerDash?.recent_reviews || [];
  const filteredJobs = d.bookings.filter((b) =>
    state.ui.providerJobFilter === "history"
      ? ["completed", "cancelled", "rejected"].includes(b.status)
      : ["pending", "confirmed", "in_progress"].includes(b.status)
  );

  document.getElementById("app-root").innerHTML = `
    <div class="container" style="padding:24px 20px">
      ${m && prof ? `
        <div class="grid grid-4 mb-4">
          <div class="card"><div class="muted">Total Earnings</div><div style="font-size:19px;font-weight:800;color:var(--emerald)">₹${fmtINR(m.total_earnings_inr)}</div></div>
          <div class="card"><div class="muted">Completed / Total</div><div style="font-size:19px;font-weight:800">${m.completed_bookings} / ${m.total_bookings}</div></div>
          <div class="card"><div class="muted">Rating &amp; Completion</div><div style="font-size:19px;font-weight:800;color:var(--amber)">★ ${prof.average_rating} · ${m.completion_rate}%</div></div>
          <div class="card flex-between">
            <div><div class="muted">Verification</div><span class="badge badge-indigo">${esc(prof.verification_status)}</span></div>
            <button class="btn btn-sm ${prof.is_available ? "btn-emerald" : "btn-outline"}" onclick="toggleProviderOnline()">${prof.is_available ? "Available" : "Offline"}</button>
          </div>
        </div>
      ` : ""}

      <div class="tabs">
        ${[
          ["bookings", "Booking Requests & History"],
          ["schedule", "Services, Working Hours & KYC"],
          ["profile", "Profile & Customer Reviews"],
          ["messages", "Customer Chat"],
        ].map(([k, lbl]) => `<button class="tab ${state.providerTab === k ? "active" : ""}" onclick="state.providerTab='${k}';render()">${lbl}</button>`).join("")}
      </div>

      ${state.providerTab === "bookings" ? `
        <div class="flex-gap mb-3">
          <button class="btn btn-sm ${state.ui.providerJobFilter === "active" ? "btn-primary" : "btn-outline"}" onclick="state.ui.providerJobFilter='active';render()">Active Requests</button>
          <button class="btn btn-sm ${state.ui.providerJobFilter === "history" ? "btn-primary" : "btn-outline"}" onclick="state.ui.providerJobFilter='history';render()">Completed / Service History</button>
        </div>
        <div class="grid" style="gap:12px">
          ${filteredJobs.map((b) => `
            <div class="card">
              <div class="flex-between">
                <div>
                  <span class="badge badge-indigo">${esc(b.booking_code)}</span>
                  <b style="margin-left:8px">${esc(b.service_name)} — ${esc(b.customer_name)}</b>
                  <div class="muted mt-2">${new Date(b.scheduled_at).toLocaleString()} · ${esc(b.service_address)}</div>
                  ${b.issue_description ? `<div class="muted">Issue: ${esc(b.issue_description)}</div>` : ""}
                  ${b.damage_image_path ? `<img src="${esc(b.damage_image_path)}" class="thumb-img" alt="Customer damage upload" />` : ""}
                </div>
                <div style="text-align:right">
                  <span class="badge badge-amber">${esc(b.status)}</span>
                  <div style="font-weight:800;margin-top:4px">₹${fmtINR(b.final_price ?? b.quoted_price)}</div>
                </div>
              </div>
              <div class="flex-gap mt-3">
                ${b.status === "pending" ? `
                  <button class="btn btn-emerald btn-sm" onclick="provUpdateStatus(${b.id},'confirmed')">Accept</button>
                  <button class="btn btn-rose btn-sm" onclick="provUpdateStatus(${b.id},'rejected')">Reject</button>
                ` : ""}
                ${b.status === "confirmed" ? `<button class="btn btn-primary btn-sm" onclick="provUpdateStatus(${b.id},'in_progress')">Start Job</button>` : ""}
                ${b.status === "in_progress" ? `<button class="btn btn-emerald btn-sm" onclick="openCompleteJobModal(${b.id}, ${b.quoted_price})">Mark Completed</button>` : ""}
                <button class="btn btn-outline btn-sm" onclick="startCustomerChat(${b.customer_id}, ${b.id})">Message Customer</button>
              </div>
            </div>
          `).join("") || `<div class="card muted">No ${state.ui.providerJobFilter} bookings found.</div>`}
        </div>
      ` : ""}

      ${state.providerTab === "schedule" ? `
        <div class="grid grid-3">
          <form onsubmit="saveProvService(event)" class="card">
            <b style="font-size:14px">Add / Price Service</b>
            <div class="mt-3 mb-3"><label class="field-label">Service</label>
              <select id="ps-svc" required class="select">
                <option value="">Choose service...</option>
                ${d.services.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join("")}
              </select>
            </div>
            <div class="mb-3"><label class="field-label">Service Charge (₹)</label><input id="ps-price" type="number" min="50" value="499" class="input" /></div>
            <div class="mb-3"><label class="field-label">Description</label><input id="ps-desc" placeholder="Scope of work..." class="input" /></div>
            <button type="submit" class="btn btn-primary btn-sm" style="width:100%">Save Service Charge</button>
          </form>

          <form onsubmit="saveProvVerification(event)" class="card">
            <b style="font-size:14px">Submit KYC Verification</b>
            <div class="mt-3 mb-3"><label class="field-label">Document Type</label><input id="pv-type" value="Aadhaar / Trade License" class="input" /></div>
            <div class="mb-3"><label class="field-label">Masked Document ID</label><input id="pv-num" value="XXXX-XXXX-8821" class="input" /></div>
            <div class="mb-3"><label class="field-label">Document Scan (Optional PNG/JPG/PDF)</label><input id="pv-file" type="file" accept=".png,.jpg,.jpeg,.pdf" class="input" /></div>
            <button type="submit" class="btn btn-emerald btn-sm" style="width:100%">Submit Document</button>
          </form>

          <form onsubmit="saveWorkingHours(event)" class="card">
            <b style="font-size:14px">Manage Weekly Working Hours</b>
            <div class="mt-3">
              ${d.providerAvail.map((a) => `
                <div class="flex-between" style="font-size:12px;padding:6px 0;border-bottom:1px solid #f1f5f9">
                  <label class="flex-gap"><input type="checkbox" id="av-on-${a.day_of_week}" ${a.is_available ? "checked" : ""} /> <b>${DAYS[a.day_of_week]}</b></label>
                  <div class="flex-gap">
                    <input id="av-st-${a.day_of_week}" type="time" value="${a.start_time.slice(0,5)}" class="input" style="padding:3px 6px;width:92px" />
                    <input id="av-en-${a.day_of_week}" type="time" value="${a.end_time.slice(0,5)}" class="input" style="padding:3px 6px;width:92px" />
                  </div>
                </div>
              `).join("")}
            </div>
            <button type="submit" class="btn btn-primary btn-sm mt-3" style="width:100%">Update Working Hours</button>
          </form>
        </div>
      ` : ""}

      ${state.providerTab === "profile" && prof ? `
        <div class="grid grid-2">
          <form onsubmit="saveProviderProfile(event)" class="card">
            <b style="font-size:15px">Edit Provider Profile</b>
            <div class="mt-3 mb-3"><label class="field-label">Business Name</label><input id="pp-biz" class="input" value="${esc(prof.business_name || "")}" /></div>
            <div class="mb-3"><label class="field-label">Bio</label><textarea id="pp-bio" class="textarea">${esc(prof.bio || "")}</textarea></div>
            <div class="mb-3"><label class="field-label">Skills Summary</label><input id="pp-skills" class="input" value="${esc(prof.skills_summary || "")}" /></div>
            <div class="grid grid-3 mb-3">
              <div><label class="field-label">Experience (yrs)</label><input id="pp-exp" type="number" class="input" value="${prof.years_experience}" /></div>
              <div><label class="field-label">Hourly Rate (₹)</label><input id="pp-rate" type="number" class="input" value="${prof.base_hourly_rate}" /></div>
              <div><label class="field-label">City</label><input id="pp-city" class="input" value="${esc(prof.city)}" /></div>
            </div>
            <button type="submit" class="btn btn-primary">Save Provider Profile</button>
          </form>
          <div class="card">
            <b style="font-size:15px">Customer Ratings &amp; Reviews (${prof.total_reviews})</b>
            <div class="mt-3">
              ${reviews.length === 0 ? `<div class="muted">No customer reviews yet.</div>` : reviews.map((r) => `
                <div style="padding:10px 0;border-bottom:1px solid #f1f5f9;font-size:12.5px">
                  <div class="flex-between"><span class="badge badge-amber">★ ${r.rating} / 5</span><span class="muted">${new Date(r.created_at).toLocaleDateString()}</span></div>
                  <div class="mt-2">${esc(r.comment || "No comment")}</div>
                </div>
              `).join("")}
            </div>
          </div>
        </div>
      ` : ""}

      ${state.providerTab === "messages" ? renderChatSection(d) : ""}
    </div>
  `;
}

function openCompleteJobModal(id, quoted) {
  openModal(`
    <div class="flex-between mb-3"><h3>Complete Service Job</h3><button class="btn btn-outline btn-sm" onclick="closeModal()">Close</button></div>
    <form onsubmit="confirmCompleteJob(event, ${id})">
      <div class="mb-3"><label class="field-label">Final Price (₹)</label><input id="cj-price" type="number" step="0.01" value="${quoted}" required class="input" /></div>
      <div class="mb-3"><label class="field-label">Completion Notes</label><textarea id="cj-notes" rows="3" class="textarea" placeholder="Summary of work performed..."></textarea></div>
      <button type="submit" class="btn btn-emerald" style="width:100%">Mark Job Completed</button>
    </form>
  `);
}
async function confirmCompleteJob(e, id) {
  e.preventDefault();
  await apiFetch(`/bookings/${id}/status`, {
    method: "PUT",
    json: { status: "completed", final_price: Number(document.getElementById("cj-price").value), notes: document.getElementById("cj-notes").value || "Completed" },
  });
  closeModal();
  await loadProviderData();
  render();
}

async function toggleProviderOnline() {
  const cur = state.data.providerDash.profile.is_available;
  await apiFetch("/providers/profile", { method: "PUT", json: { is_available: !cur } });
  await loadProviderData();
  render();
}
async function provUpdateStatus(id, status) {
  await apiFetch(`/bookings/${id}/status`, { method: "PUT", json: { status } });
  await loadProviderData();
  render();
}
async function saveProvService(e) {
  e.preventDefault();
  await apiFetch("/providers/services", {
    method: "POST",
    json: {
      service_id: Number(document.getElementById("ps-svc").value),
      custom_price: Number(document.getElementById("ps-price").value),
      custom_description: document.getElementById("ps-desc").value || null,
    },
  });
  await loadProviderData();
  alert("Service charge saved!");
}
async function saveProvVerification(e) {
  e.preventDefault();
  const params = new URLSearchParams({
    document_type: document.getElementById("pv-type").value,
    document_number_masked: document.getElementById("pv-num").value,
  });
  const file = document.getElementById("pv-file")?.files?.[0];
  let opts = { method: "POST" };
  if (file) {
    const fd = new FormData();
    fd.append("file", file);
    opts.body = fd;
  }
  await apiFetch(`/providers/verification?${params}`, opts);
  await loadProviderData();
  render();
}
async function saveWorkingHours(e) {
  e.preventDefault();
  const slots = state.data.providerAvail.map((a) => ({
    day_of_week: a.day_of_week,
    start_time: `${document.getElementById(`av-st-${a.day_of_week}`).value}:00`,
    end_time: `${document.getElementById(`av-en-${a.day_of_week}`).value}:00`,
    is_available: document.getElementById(`av-on-${a.day_of_week}`).checked,
  }));
  await apiFetch("/providers/availability", { method: "PUT", json: slots });
  await loadProviderData();
  alert("Working hours updated!");
}
async function saveProviderProfile(e) {
  e.preventDefault();
  await apiFetch("/providers/profile", {
    method: "PUT",
    json: {
      business_name: document.getElementById("pp-biz").value,
      bio: document.getElementById("pp-bio").value,
      skills_summary: document.getElementById("pp-skills").value,
      years_experience: Number(document.getElementById("pp-exp").value),
      base_hourly_rate: Number(document.getElementById("pp-rate").value),
      city: document.getElementById("pp-city").value,
    },
  });
  await loadProviderData();
  render();
}

/* ==================== ADMIN DASHBOARD ==================== */
async function loadAdminData() {
  const fcQuery = new URLSearchParams({
    horizon_days: "14",
    ...(state.ui.adminForecastCategory ? { category_slug: state.ui.adminForecastCategory } : {}),
  });
  const [dash, ana, provs, users, bks, fc, anom, comps, txs, custAct, aiMon, evalRes, audits, cats, svcs] = await Promise.all([
    apiFetch("/admin/dashboard"),
    apiFetch("/admin/analytics"),
    apiFetch("/admin/providers"),
    apiFetch("/admin/users"),
    apiFetch("/admin/bookings"),
    apiFetch(`/ai/demand-forecast?${fcQuery}`),
    apiFetch("/admin/suspicious-activities"),
    apiFetch("/admin/complaints"),
    apiFetch("/admin/transactions"),
    apiFetch("/admin/customer-activity"),
    apiFetch("/admin/ai-monitoring"),
    apiFetch("/ai/evaluation-metrics"),
    apiFetch("/admin/audit-logs"),
    apiFetch("/services/categories"),
    apiFetch("/services"),
  ]);
  Object.assign(state.data, {
    adminDash: dash,
    adminAnalytics: ana,
    adminProviders: provs,
    adminUsers: users,
    adminBookings: bks,
    adminForecast: fc,
    adminAnomalies: anom,
    adminComplaints: comps,
    adminTransactions: txs,
    adminCustomerActivity: custAct,
    adminAiMonitor: aiMon,
    adminEval: evalRes,
    adminAuditLogs: audits,
    categories: cats,
    services: svcs,
  });
}

function renderAdmin() {
  const d = state.data;
  const s = d.adminDash;
  document.getElementById("app-root").innerHTML = `
    <div class="container" style="padding:24px 20px">
      ${s ? `
        <div class="grid grid-5 mb-4">
          <div class="card"><div class="muted">Users / Providers</div><div style="font-size:18px;font-weight:800">${s.total_users} / ${s.total_providers}</div></div>
          <div class="card"><div class="muted">Pending Verifications</div><div style="font-size:18px;font-weight:800;color:var(--amber)">${s.pending_verifications}</div></div>
          <div class="card"><div class="muted">Bookings (Completed)</div><div style="font-size:18px;font-weight:800">${s.total_bookings} (${s.completed_bookings})</div></div>
          <div class="card"><div class="muted">Gross Revenue (Fees)</div><div style="font-size:16px;font-weight:800;color:var(--emerald)">₹${fmtINR(s.gross_revenue_inr)} (₹${fmtINR(s.platform_fees_inr)})</div></div>
          <div class="card"><div class="muted">Open Anomalies / Complaints</div><div style="font-size:18px;font-weight:800;color:var(--rose)">${s.open_anomalies} / ${s.open_complaints}</div></div>
        </div>
      ` : ""}

      <div class="tabs">
        ${[
          ["overview", "Analytics & Demand Forecast"],
          ["providers", "Provider Verification"],
          ["catalog", "Categories & Services"],
          ["operations", "Bookings & Complaints"],
          ["anomalies", "Fraud & Anomaly Monitor"],
          ["transactions", "Transactions & Revenue"],
          ["users", "Users & Customer Activity"],
          ["ai", "AI Monitoring & Audit Logs"],
        ].map(([k, lbl]) => `<button class="tab ${state.adminTab === k ? "active" : ""}" onclick="state.adminTab='${k}';render()">${lbl}</button>`).join("")}
      </div>

      ${state.adminTab === "overview" ? `
        <div class="grid grid-2">
          <div class="card">
            <b style="font-size:15px">Bookings &amp; Value by Category</b>
            <div class="mt-3">
              ${(d.adminAnalytics?.bookings_by_category || []).map((r) => `
                <div class="mb-3">
                  <div class="flex-between" style="font-size:12.5px;margin-bottom:4px"><b>${esc(r.category)}</b><span>${r.count} bookings · ₹${fmtINR(r.value_inr)}</span></div>
                  <div class="bar-bg"><div class="bar-fill" style="width:${Math.min(100, r.count * 6)}%"></div></div>
                </div>
              `).join("")}
            </div>
            <b style="font-size:14px;display:block;margin-top:20px">Top Provider Performance</b>
            <table class="mt-2">
              <thead><tr><th>Provider</th><th>Rating</th><th>Jobs</th></tr></thead>
              <tbody>
                ${(d.adminAnalytics?.top_providers || []).map((tp) => `<tr><td><b>${esc(tp.name)}</b></td><td>★ ${tp.rating}</td><td>${tp.completed_jobs}</td></tr>`).join("")}
              </tbody>
            </table>
          </div>
          <div class="card">
            <div class="flex-between mb-3">
              <b style="font-size:15px">14-Day Demand Forecast (${esc(d.adminForecast?.model_used)})</b>
              <select class="select" style="width:160px" onchange="state.ui.adminForecastCategory=this.value;loadAdminData().then(render)">
                <option value="">All Categories</option>
                ${d.categories.map((c) => `<option value="${esc(c.slug)}" ${state.ui.adminForecastCategory === c.slug ? "selected" : ""}>${esc(c.name)}</option>`).join("")}
              </select>
            </div>
            <div class="grid grid-3" style="gap:8px">
              ${(d.adminForecast?.forecast_points || []).map((pt) => `
                <div style="padding:8px;background:#f8fafc;border:1px solid var(--border);border-radius:8px;font-size:12px">
                  <div class="muted">${esc(pt.date)}</div>
                  <b>${pt.predicted_bookings} bookings</b>
                </div>
              `).join("")}
            </div>
          </div>
        </div>
      ` : ""}

      ${state.adminTab === "providers" ? `
        <div class="card table-wrap">
          <b style="font-size:15px">Provider Verification Queue</b>
          <table class="mt-3">
            <thead><tr><th>Provider</th><th>Business</th><th>Document</th><th>Status</th><th>Action</th></tr></thead>
            <tbody>
              ${d.adminProviders.map((p) => `
                <tr>
                  <td><b>${esc(p.full_name)}</b><div class="muted">${esc(p.email)}</div></td>
                  <td>${esc(p.business_name)}</td>
                  <td>${esc(p.document_type || "-")} (${esc(p.document_number_masked || "-")})</td>
                  <td><span class="badge ${p.verification_status === "approved" ? "badge-emerald" : "badge-amber"}">${esc(p.verification_status)}</span></td>
                  <td class="flex-gap">
                    <button class="btn btn-emerald btn-sm" onclick="adminVerifyProv(${p.provider_id},'approved')">Approve</button>
                    <button class="btn btn-rose btn-sm" onclick="adminVerifyProv(${p.provider_id},'rejected')">Reject</button>
                  </td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      ` : ""}

      ${state.adminTab === "catalog" ? `
        <div class="grid grid-2">
          <form onsubmit="adminCreateCategory(event)" class="card">
            <b style="font-size:15px">Create Service Category</b>
            <div class="mt-3 mb-3"><label class="field-label">Category Name</label><input id="cat-name" required class="input" placeholder="e.g., Smart Home Setup" /></div>
            <div class="mb-3"><label class="field-label">Slug</label><input id="cat-slug" required class="input" placeholder="e.g., smart_home" /></div>
            <div class="mb-3"><label class="field-label">Description</label><textarea id="cat-desc" class="textarea" rows="2"></textarea></div>
            <button type="submit" class="btn btn-primary btn-sm">Add Category</button>
            ${state.ui.adminCatFeedback ? `<div class="alert alert-success">${esc(state.ui.adminCatFeedback)}</div>` : ""}
          </form>
          <form onsubmit="adminCreateService(event)" class="card">
            <b style="font-size:15px">Create Household Service</b>
            <div class="mt-3 mb-3"><label class="field-label">Category</label>
              <select id="svc-cat" class="select">${d.categories.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join("")}</select>
            </div>
            <div class="grid grid-2 mb-3">
              <div><label class="field-label">Service Name</label><input id="svc-name" required class="input" /></div>
              <div><label class="field-label">Slug</label><input id="svc-slug" required class="input" /></div>
            </div>
            <div class="grid grid-2 mb-3">
              <div><label class="field-label">Base Price (₹)</label><input id="svc-price" type="number" value="499" required class="input" /></div>
              <div><label class="field-label">Duration (mins)</label><input id="svc-dur" type="number" value="60" required class="input" /></div>
            </div>
            <button type="submit" class="btn btn-primary btn-sm">Add Service</button>
          </form>
        </div>
      ` : ""}

      ${state.adminTab === "operations" ? `
        <div class="grid grid-2">
          <div class="card table-wrap">
            <b style="font-size:15px">Booking Supervision (${d.adminBookings.length})</b>
            <table class="mt-3">
              <thead><tr><th>Code</th><th>Customer</th><th>Service</th><th>Status</th><th>Price</th></tr></thead>
              <tbody>
                ${d.adminBookings.slice(0, 25).map((b) => `
                  <tr>
                    <td><b>${esc(b.booking_code)}</b></td>
                    <td>${esc(b.customer_name)}</td>
                    <td>${esc(b.service_name)}</td>
                    <td><span class="badge badge-indigo">${esc(b.status)}</span></td>
                    <td>₹${fmtINR(b.final_price ?? b.quoted_price)}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
          <div class="card">
            <b style="font-size:15px">Customer Complaints Monitoring (${d.adminComplaints.length})</b>
            <div class="mt-3">
              ${d.adminComplaints.map((c) => `
                <div style="padding:10px;border:1px solid var(--border);border-radius:10px;margin-bottom:8px;font-size:12.5px">
                  <div class="flex-between"><b>${esc(c.predicted_category || "General")} (${esc(c.severity)})</b><span class="badge badge-amber">${esc(c.status)}</span></div>
                  <div class="muted mt-2">${esc(c.complaint_text)}</div>
                  ${c.status === "open" ? `<button class="btn btn-emerald btn-sm mt-2" onclick="openResolveComplaintModal(${c.id})">Resolve Complaint</button>` : `<div class="muted mt-2">Resolved: ${esc(c.admin_resolution_notes)}</div>`}
                </div>
              `).join("") || `<div class="muted">No complaints recorded.</div>`}
            </div>
          </div>
        </div>
      ` : ""}

      ${state.adminTab === "anomalies" ? `
        <div class="grid grid-sidebar">
          <div class="card">
            <b style="font-size:15px">Suspicious Activity Alerts</b>
            <div class="mt-3">
              ${d.adminAnomalies.map((a) => `
                <div class="flex-between" style="padding:10px;border:1px solid var(--border);border-radius:10px;margin-bottom:8px;font-size:12.5px">
                  <div><b>${esc(a.activity_type)}</b> · Risk ${(a.risk_score*100).toFixed(0)}%<div class="muted">${esc(a.details_json)}</div></div>
                  <div class="flex-gap">
                    <span class="badge badge-amber">${esc(a.review_status)}</span>
                    <button class="btn btn-outline btn-sm" onclick="reviewAnomaly(${a.id},'dismissed')">Dismiss</button>
                    <button class="btn btn-amber btn-sm" onclick="reviewAnomaly(${a.id},'investigating')">Investigate</button>
                  </div>
                </div>
              `).join("") || `<div class="muted">No flagged activities yet.</div>`}
            </div>
          </div>
          <form onsubmit="runAdminAnomalyScan(event)" class="card" style="height:fit-content">
            <b style="font-size:14px">Run Isolation Forest Risk Scan</b>
            <div class="mt-3 mb-3"><label class="field-label">Bookings (24h)</label><input id="an-b24" type="number" value="9" class="input" /></div>
            <div class="mb-3"><label class="field-label">Cancellations (7d)</label><input id="an-c7" type="number" value="5" class="input" /></div>
            <div class="mb-3"><label class="field-label">Failed Payments (7d)</label><input id="an-fp7" type="number" value="3" class="input" /></div>
            <div class="mb-3"><label class="field-label">Distinct Addresses (24h)</label><input id="an-addr" type="number" value="5" class="input" /></div>
            <div class="mb-3"><label class="field-label">Account Age (days)</label><input id="an-age" type="number" value="2" class="input" /></div>
            <button type="submit" class="btn btn-rose btn-sm" style="width:100%">Evaluate Risk Score</button>
            ${state.ui.anomalyScanResult ? `<div class="alert alert-error">Risk: ${(state.ui.anomalyScanResult.risk_score*100).toFixed(1)}% (${esc(state.ui.anomalyScanResult.risk_level)}) — ${esc(state.ui.anomalyScanResult.advisory_note)}</div>` : ""}
          </form>
        </div>
      ` : ""}

      ${state.adminTab === "transactions" ? `
        <div class="card table-wrap">
          <b style="font-size:15px">Payments &amp; Platform Fee Transactions</b>
          <table class="mt-3">
            <thead><tr><th>Ref</th><th>Booking</th><th>Method</th><th>Amount</th><th>Platform Fee (12%)</th><th>Provider Payout</th><th>Status</th></tr></thead>
            <tbody>
              ${d.adminTransactions.map((t) => `
                <tr>
                  <td><b>${esc(t.transaction_ref)}</b></td>
                  <td>${esc(t.booking_code)}</td>
                  <td>${esc(t.payment_method)}</td>
                  <td>₹${fmtINR(t.amount)}</td>
                  <td>₹${fmtINR(t.platform_fee)}</td>
                  <td>₹${fmtINR(t.provider_payout)}</td>
                  <td><span class="badge badge-emerald">${esc(t.status)}</span></td>
                </tr>
              `).join("")}
            </tbody>
          </table>
        </div>
      ` : ""}

      ${state.adminTab === "users" ? `
        <div class="grid grid-2">
          <div class="card table-wrap">
            <b style="font-size:15px">Platform Users</b>
            <table class="mt-3">
              <thead><tr><th>Name</th><th>Role</th><th>Status</th><th>Action</th></tr></thead>
              <tbody>
                ${d.adminUsers.map((u) => `
                  <tr>
                    <td><b>${esc(u.full_name)}</b><div class="muted">${esc(u.email)}</div></td>
                    <td>${esc(u.role)}</td>
                    <td>${u.is_active ? "Active" : "Disabled"}</td>
                    <td>${u.role !== "admin" ? `<button class="btn btn-outline btn-sm" onclick="toggleUserActive(${u.id},${!u.is_active})">${u.is_active ? "Disable" : "Enable"}</button>` : ""}</td>
                  </tr>
                `).join("")}
              </tbody>
            </table>
          </div>
          <div class="card table-wrap">
            <b style="font-size:15px">Customer Activity Report</b>
            <table class="mt-3">
              <thead><tr><th>Customer</th><th>Bookings</th><th>Total Spend</th></tr></thead>
              <tbody>
                ${d.adminCustomerActivity.map((c) => `<tr><td><b>${esc(c.full_name)}</b><div class="muted">${esc(c.email)}</div></td><td>${c.total_bookings}</td><td>₹${fmtINR(c.total_spend_inr)}</td></tr>`).join("")}
              </tbody>
            </table>
          </div>
        </div>
      ` : ""}

      ${state.adminTab === "ai" ? `
        <div class="grid grid-2">
          <div class="card">
            <b style="font-size:15px">AI/ML Models &amp; Offline Benchmark Metrics</b>
            <div class="mt-3">
              ${(d.adminAiMonitor?.model_versions || []).map((m) => `<div style="padding:8px;background:var(--primary-soft);border-radius:8px;margin-bottom:6px;font-size:12px"><b>${esc(m.module_name)}</b> (${esc(m.version_tag)}) · ${esc(m.algorithm_name)}</div>`).join("")}
            </div>
            ${d.adminEval ? `
              <b style="font-size:13px;display:block;margin-top:14px">Evaluated Module Summary</b>
              <div class="mt-2" style="font-size:12px">
                <div>• Complaint Classifier (${esc(d.adminEval.complaint_classifier?.selected_model)}): Acc ${(d.adminEval.complaint_classifier?.model_comparison?.[d.adminEval.complaint_classifier?.selected_model]?.test_accuracy*100 || 0).toFixed(1)}%</div>
                <div>• Provider Ranker (GBR): NDCG@3 ${d.adminEval.provider_recommendation?.gradient_boosted_ranker?.ndcg_at_3}</div>
                <div>• Scheduler Optimization: ${d.adminEval.intelligent_scheduling?.cost_reduction_pct}% cost reduction</div>
                <div>• Predictive Maintenance (${esc(d.adminEval.predictive_maintenance?.selected_model)}): F1 ${d.adminEval.predictive_maintenance?.model_comparison?.[d.adminEval.predictive_maintenance?.selected_model]?.f1_score}</div>
              </div>
            ` : ""}
            <b style="font-size:13px;display:block;margin-top:14px">Recent Predictions</b>
            <div class="mt-2" style="max-height:200px;overflow-y:auto">
              ${(d.adminAiMonitor?.recent_predictions || []).slice(0, 15).map((p) => `<div style="padding:6px 0;border-bottom:1px solid #f1f5f9;font-size:12px"><b>${esc(p.module_name)}</b>: ${esc(p.output_summary)} (${p.latency_ms} ms)</div>`).join("")}
            </div>
          </div>
          <div class="card">
            <b style="font-size:15px">Security Audit Logs</b>
            <div class="mt-3" style="max-height:420px;overflow-y:auto">
              ${d.adminAuditLogs.slice(0, 30).map((l) => `<div style="padding:6px 0;border-bottom:1px solid #f1f5f9;font-size:12px" class="flex-between"><span><b>${esc(l.action)}</b> (${esc(l.target_type)} #${esc(l.target_id)})</span><span class="muted">${new Date(l.created_at).toLocaleTimeString()}</span></div>`).join("")}
            </div>
          </div>
        </div>
      ` : ""}
    </div>
  `;
}

async function adminVerifyProv(id, status) {
  await apiFetch(`/admin/providers/${id}/verification`, { method: "PUT", json: { status, review_notes: `Reviewed (${status})` } });
  await loadAdminData();
  render();
}
async function adminCreateCategory(e) {
  e.preventDefault();
  await apiFetch("/services/categories", {
    method: "POST",
    json: {
      name: document.getElementById("cat-name").value,
      slug: document.getElementById("cat-slug").value,
      description: document.getElementById("cat-desc").value,
    },
  });
  state.ui.adminCatFeedback = "Category created!";
  await loadAdminData();
  render();
}
async function adminCreateService(e) {
  e.preventDefault();
  await apiFetch("/services", {
    method: "POST",
    json: {
      category_id: Number(document.getElementById("svc-cat").value),
      name: document.getElementById("svc-name").value,
      slug: document.getElementById("svc-slug").value,
      base_price: Number(document.getElementById("svc-price").value),
      estimated_duration_minutes: Number(document.getElementById("svc-dur").value),
    },
  });
  state.ui.adminCatFeedback = "Service created!";
  await loadAdminData();
  render();
}
function openResolveComplaintModal(id) {
  openModal(`
    <div class="flex-between mb-3"><h3>Resolve Complaint #${id}</h3><button class="btn btn-outline btn-sm" onclick="closeModal()">Close</button></div>
    <form onsubmit="confirmResolveComplaint(event, ${id})">
      <div class="mb-3"><label class="field-label">Resolution Notes</label><textarea id="rc-notes" required rows="3" class="textarea" placeholder="Action taken..."></textarea></div>
      <button type="submit" class="btn btn-emerald" style="width:100%">Mark Resolved</button>
    </form>
  `);
}
async function confirmResolveComplaint(e, id) {
  e.preventDefault();
  await apiFetch(`/admin/complaints/${id}`, { method: "PUT", json: { status: "resolved", admin_resolution_notes: document.getElementById("rc-notes").value } });
  closeModal();
  await loadAdminData();
  render();
}
async function reviewAnomaly(id, review_status) {
  await apiFetch(`/admin/suspicious-activities/${id}`, { method: "PUT", json: { review_status } });
  await loadAdminData();
  render();
}
async function runAdminAnomalyScan(e) {
  e.preventDefault();
  state.ui.anomalyScanResult = await apiFetch("/ai/detect-anomaly", {
    method: "POST",
    json: {
      bookings_last_24h: Number(document.getElementById("an-b24").value),
      cancellations_last_7d: Number(document.getElementById("an-c7").value),
      failed_payments_last_7d: Number(document.getElementById("an-fp7").value),
      distinct_addresses_last_24h: Number(document.getElementById("an-addr").value),
      account_age_days: Number(document.getElementById("an-age").value),
      avg_booking_value: 3200,
    },
  });
  await loadAdminData();
  render();
}
async function toggleUserActive(id, is_active) {
  await apiFetch(`/admin/users/${id}/status`, { method: "PUT", json: { is_active } });
  await loadAdminData();
  render();
}

/* ==================== CHATBOT WIDGET ==================== */
function toggleChatbot(open) {
  document.getElementById("chatbot-fab").classList.toggle("hidden", open);
  document.getElementById("chatbot-panel").classList.toggle("hidden", !open);
}

async function sendWidgetChat(e) {
  e.preventDefault();
  const inp = document.getElementById("chatbot-input");
  const msg = inp.value.trim();
  if (!msg) return;
  inp.value = "";
  const box = document.getElementById("chatbot-messages");
  box.innerHTML += `<div class="chat-msg user">${esc(msg)}</div>`;
  box.scrollTop = box.scrollHeight;
  try {
    const res = await apiFetch("/ai/chat", { method: "POST", json: { message: msg, session_id: "web-live" } });
    box.innerHTML += `<div class="chat-msg bot">${esc(res.reply)}<div class="muted mt-2">Source: ${esc(res.sources.join(", "))}</div></div>`;
  } catch (err) {
    box.innerHTML += `<div class="chat-msg bot">Error: ${esc(err.message)}</div>`;
  }
  box.scrollTop = box.scrollHeight;
}

routeAndRender();
