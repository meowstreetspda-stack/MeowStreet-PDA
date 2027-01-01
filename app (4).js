const API_BASE = "https://api.meowstreets.com/v1";
const pages = {
  play: { title: "Play MeowStreets", subtitle: "Open the official game from your PDA." },
  dashboard: { title: "Dashboard", subtitle: "Your MeowStreets overview." },
  profile: { title: "Player Profile", subtitle: "Your personal game data." },
  crew: { title: "Crew", subtitle: "Members, status and unlocked perks." },
  mews: { title: "Mews", subtitle: "Your latest Mews." },
  tools: { title: "Tools", subtitle: "Useful information from the city." },
  settings: { title: "Settings", subtitle: "API connection and privacy." }
};

let currentPage = "dashboard";
let cached = {};
let toastTimer;

const app = document.getElementById("app");
const keyStore = {
  get() { return sessionStorage.getItem("meowstreets_api_key") || ""; },
  set(value) { sessionStorage.setItem("meowstreets_api_key", value); },
  clear() { sessionStorage.removeItem("meowstreets_api_key"); }
};


// Additional dashboard styles: independent of style.css and responsive on mobile.
(function addDashboardStyles() {
  if (document.getElementById("meow-dashboard-v2")) return;
  const style = document.createElement("style");
  style.id = "meow-dashboard-v2";
  style.textContent = `
    .ms-stat-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,210px),1fr));gap:14px;margin:18px 0 26px}
    .ms-stat{min-width:0;padding:19px;border:1px solid rgba(115,190,198,.25);border-radius:18px;background:linear-gradient(145deg,rgba(7,29,39,.92),rgba(4,9,22,.96));box-shadow:0 10px 28px rgba(0,0,0,.12)}
    .ms-stat-top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:14px}
    .ms-stat-name{font-weight:700;text-transform:capitalize;letter-spacing:.02em}
    .ms-stat-icon{font-size:21px}
    .ms-stat-value{font-size:clamp(23px,5vw,30px);font-weight:750;letter-spacing:-.04em;font-variant-numeric:tabular-nums}
    .ms-stat-max{font-size:13px;color:var(--muted,#8997a4);font-weight:500;letter-spacing:0}
    .ms-track{height:9px;margin-top:13px;border-radius:99px;background:rgba(150,170,185,.16);overflow:hidden}
    .ms-fill{height:100%;width:var(--bar-width);border-radius:inherit;background:linear-gradient(90deg,#269eaa,#65d6c7);transition:width .45s ease}
    .ms-stat-foot{display:flex;justify-content:space-between;gap:8px;margin-top:9px;color:var(--muted,#8997a4);font-size:12px}
    .ms-summary{display:grid;grid-template-columns:repeat(auto-fit,minmax(125px,1fr));gap:10px;margin:16px 0}
    .ms-summary-item{padding:14px;border:1px solid rgba(130,160,175,.18);border-radius:14px;background:rgba(8,16,30,.55)}
    .ms-summary-label{font-size:12px;color:var(--muted,#8997a4);text-transform:uppercase;letter-spacing:.08em}
    .ms-summary-value{margin-top:5px;font-size:20px;font-weight:700;overflow-wrap:anywhere}
    .ms-raw{margin-top:24px;border:1px solid rgba(130,160,175,.2);border-radius:14px;overflow:hidden}
    .ms-raw summary{padding:14px 16px;cursor:pointer;color:var(--muted,#8997a4);font-weight:600}
    .ms-raw .data-block{margin:0;border:0;border-top:1px solid rgba(130,160,175,.16);border-radius:0}
    @media(max-width:520px){.ms-stat{padding:16px}.ms-stat-grid{gap:10px}}
  `;
  document.head.appendChild(style);
})();

function prettyName(name) {
  const labels = { energy: "Energy", nerve: "Nerve", health: "Health", happiness: "Happiness" };
  return labels[String(name).toLowerCase()] || String(name).replaceAll("_", " ");
}
function statCard(name, value) {
  const item = value && typeof value === "object" ? value : { now: value };
  const now = Number(item.now ?? item.current ?? item.value);
  const max = Number(item.max ?? item.maximum);
  const hasNow = Number.isFinite(now);
  const hasMax = Number.isFinite(max) && max > 0;
  const pct = hasNow && hasMax ? Math.max(0, Math.min(100, now / max * 100)) : 0;
  const icons = { energy: "⚡", nerve: "🧠", health: "❤️", happiness: "😺" };
  const icon = icons[String(name).toLowerCase()] || "✦";
  const valueText = hasNow ? `${now.toLocaleString("en-US")}${hasMax ? ` <span class="ms-stat-max">/ ${max.toLocaleString("en-US")}</span>` : ""}` : escapeHtml(JSON.stringify(value));
  return `<article class="ms-stat"><div class="ms-stat-top"><span class="ms-stat-name">${escapeHtml(prettyName(name))}</span><span class="ms-stat-icon" aria-hidden="true">${icon}</span></div><div class="ms-stat-value">${valueText}</div>${hasNow && hasMax ? `<div class="ms-track" role="progressbar" aria-label="${escapeHtml(prettyName(name))}" aria-valuemin="0" aria-valuemax="${max}" aria-valuenow="${now}"><div class="ms-fill" style="--bar-width:${pct}%"></div></div><div class="ms-stat-foot"><span>${Math.round(pct)} %</span><span>${item.full_at ? `Full at ${escapeHtml(new Date(Number(item.full_at)).toLocaleTimeString("en-US", {hour:"2-digit",minute:"2-digit"}))}` : "Current status"}</span></div>` : ""}</article>`;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"
  })[char]);
}
function toast(message) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 2800);
}
function setConnection(connected, label) {
  document.getElementById("connection-dot").classList.toggle("connected", connected);
  document.getElementById("top-status-dot").classList.toggle("connected", connected);
  document.getElementById("connection-label").textContent = label;
  document.getElementById("top-status").textContent = connected ? "Connected" : "Offline";
}
function hasKey() { return Boolean(keyStore.get()); }

async function apiGet(route) {
  const key = keyStore.get();
  if (!key) throw new Error("Please connect your API key in Settings first.");
  const response = await fetch(`${API_BASE}${route}`, {
    method: "GET",
    headers: { "Authorization": `Bearer ${key}`, "Accept": "application/json" }
  });
  if (response.status === 304) return cached[route] ?? null;
  let body;
  try { body = await response.json(); } catch { throw new Error(`Unexpected response (${response.status}).`); }
  if (!response.ok || body?.ok === false) {
    const code = body?.error?.code || `HTTP ${response.status}`;
    const message = body?.error?.message || "The API request failed.";
    throw new Error(`${code}: ${message}`);
  }
  return body?.data ?? body;
}
function jsonBlock(data) {
  return `<div class="data-block"><pre>${escapeHtml(JSON.stringify(data, null, 2))}</pre></div>`;
}
function dataRows(data, max = 14) {
  if (!data || typeof data !== "object") return `<p class="muted small">${escapeHtml(data ?? "No data available.")}</p>`;
  const entries = Object.entries(data).filter(([,v]) => v === null || ["string","number","boolean"].includes(typeof v)).slice(0,max);
  if (!entries.length) return `<p class="muted small">The API returned data. The full response is shown below.</p>`;
  return entries.map(([k,v]) => `<div class="data-row"><span>${escapeHtml(k.replaceAll("_"," "))}</span><span>${escapeHtml(typeof v === "object" ? "—" : v)}</span></div>`).join("");
}
function card(title, body) { return `<article class="card"><h3>${escapeHtml(title)}</h3>${body}</article>`; }
function loading(title) {
  document.getElementById("page-title").textContent = title;
  app.innerHTML = `<div class="card empty"><div class="emoji">🐾</div><strong>Loading data …</strong><p class="small">Fetching data from the MeowStreets API.</p></div>`;
}
async function loadRoute(route) {
  const data = await apiGet(route);
  cached[route] = data;
  return data;
}
function pageShell(title, subtitle, content) {
  document.getElementById("page-title").textContent = title;
  return `<div class="section-head"><div><h2>${escapeHtml(title)}</h2><p>${escapeHtml(subtitle)}</p></div></div>${content}`;
}
function renderPlay() {
  document.getElementById("page-title").textContent = "Play MeowStreets";
  app.innerHTML = pageShell("Play MeowStreets", "The official game, launched from your PDA.", `
    <div class="play-toolbar">
      <div class="notice"><strong>Game access</strong><br>The official API is read-only. Playing, account actions and game changes happen on the official MeowStreets website.</div>
      <a class="btn" href="https://meowstreets.com/" target="_blank" rel="noopener noreferrer">Open official game ↗</a>
    </div>
    <div class="game-frame-wrap">
      <iframe class="game-frame" src="https://meowstreets.com/" title="Official MeowStreets game" loading="lazy" referrerpolicy="strict-origin-when-cross-origin" allow="fullscreen"></iframe>
    </div>
    <p class="muted small">If the game does not load in this window, the website may block embedding. Use “Open official game” above; your PDA can remain open in another tab.</p>
  `);
}

function renderDisconnected() {
  setConnection(false, "Not connected");
  if (currentPage === "settings") return renderSettings();
  app.innerHTML = pageShell(pages[currentPage].title, pages[currentPage].subtitle, `
    <div class="welcome"><div class="eyebrow">WELCOME TO MEOWSTREET PDA</div><h2>Your city. Your overview.</h2><p>Connect your MeowStreets API key to securely view your game data in this companion app.</p></div>
    <div class="card"><div class="empty"><div class="emoji">🔑</div><strong>No API connection yet</strong><p class="small">Open Settings and enter your API key.</p><button class="btn" data-action="settings">Go to Settings</button></div></div>`);
}
async function renderDashboard() {
  loading("Dashboard");
  try {
    const data = await loadRoute("/me");
    setConnection(true, "Connected");
    const bars = data?.bars || data?.resources || {};
    const barCards = Object.keys(bars).length
      ? Object.entries(bars).map(([name,value]) => statCard(name, value)).join("")
      : `<div class="card">${dataRows(data, 9)}</div>`;
    const quickStats = [
      ["Player", data?.name], ["Level", data?.level], ["XP", data?.xp],
      ["Cash", data?.cash], ["Bank", data?.bank], ["Home", data?.home]
    ].filter(([,value]) => value !== undefined && value !== null);
    const summary = quickStats.length ? `<div class="ms-summary">${quickStats.map(([label,value]) => `<div class="ms-summary-item"><div class="ms-summary-label">${escapeHtml(label)}</div><div class="ms-summary-value">${escapeHtml(typeof value === "number" && ["XP","Cash","Bank"].includes(label) ? value.toLocaleString("en-US") : value)}</div></div>`).join("")}</div>` : "";
    app.innerHTML = pageShell("Dashboard", pages.dashboard.subtitle, `
      <div class="welcome"><div class="eyebrow">MEOWSTREETS COMPANION</div><h2>Welcome back! 🐾</h2><p>Your game data is connected to the MeowStreets API.</p></div>
      ${summary}
      <div class="section-head"><div><h2>Your Status</h2><p>Your current stats at a glance</p></div><button class="btn secondary" data-action="refresh">Refresh</button></div>
      <div class="ms-stat-grid">${barCards}</div>
      <details class="ms-raw"><summary>Show raw API response</summary>${jsonBlock(data)}</details>`);
  } catch (error) { setConnection(false, "Connection error"); renderError(error); }
}
async function renderDataPage(route, title, subtitle) {
  loading(title);
  try {
    const data = await loadRoute(route);
    setConnection(true, "Connected");
    app.innerHTML = pageShell(title, subtitle, `
      <div class="grid">${card("Overview", dataRows(data))}${card("Status", `<p class="muted small">Successfully loaded from <code>${escapeHtml(route)}</code>.</p><button class="btn secondary" data-action="refresh">Refresh</button>`)}</div>
      <div class="section-head"><div><h2>API Data</h2><p>Raw response from the MeowStreets API</p></div></div>${jsonBlock(data)}`);
  } catch (error) { setConnection(false, "Connection error"); renderError(error); }
}
async function renderMews() {
  loading("Mews");
  try {
    const data = await loadRoute("/me/mews");
    setConnection(true, "Connected");
    app.innerHTML = pageShell("Mews", pages.mews.subtitle, `
      <div class="notice">The API returns Mews in pages. This view currently shows the page returned by the API.</div>
      <div class="section-head"><div><h2>Latest Mews</h2><p>Original data from /v1/me/mews</p></div><button class="btn secondary" data-action="refresh">Refresh</button></div>
      ${jsonBlock(data)}`);
  } catch (error) { setConnection(false, "Connection error"); renderError(error); }
}
function renderError(error) {
  app.innerHTML = pageShell(pages[currentPage].title, pages[currentPage].subtitle, `
    <div class="card"><div class="empty"><div class="emoji">⚠️</div><strong>Something went wrong</strong><p class="small">${escapeHtml(error.message)}</p><button class="btn" data-action="settings">Open API Settings</button></div></div>`);
}
function renderSettings() {
  document.getElementById("page-title").textContent = "Settings";
  const connected = hasKey();
  app.innerHTML = pageShell("API Connection", "Connect your MeowStreets account with an API key.", `
    <div class="grid">
      <article class="card">
        <h3>MeowStreets API</h3>
        <div class="notice">API address: <strong>https://api.meowstreets.com/v1/</strong><br>The key is sent in the Authorization header, never in the URL.</div>
        <form id="api-form">
          <div class="field"><label for="api-key">Your API Key</label><input id="api-key" type="password" autocomplete="off" placeholder="ms_…" value="${connected ? "••••••••••••" : ""}" ${connected ? "disabled" : ""}></div>
          <div class="actions">
            ${connected ? '<button class="btn danger" type="button" data-action="disconnect">Disconnect</button>' : '<button class="btn" type="submit">Connect & Verify</button>'}
          </div>
        </form>
        <p class="muted small">${connected ? "A key is stored for this browser session." : "The key is stored only for this browser session."}</p>
      </article>
      <article class="card">
        <h3>Privacy & Security</h3>
        <ul class="muted small">
          <li>Use your own API key with the lowest permission level possible.</li>
          <li>Never enter your MeowStreets password.</li>
          <li>Never publish your API key on GitHub.</li>
          <li>Disconnect on shared devices.</li>
        </ul>
        <div class="notice warn">An API key grants access to data allowed by its permission level. Treat it like a password.</div>
      </article>
    </div>`);
}
async function connectKey(key) {
  if (!key || !key.trim()) { toast("Please enter an API key."); return; }
  keyStore.set(key.trim());
  try {
    const result = await loadRoute("/key");
    setConnection(true, "Connected");
    toast("API key verified successfully.");
    renderSettings();
  } catch (error) {
    keyStore.clear();
    setConnection(false, "Not connected");
    toast(error.message);
    renderSettings();
  }
}
async function showPage(page) {
  currentPage = pages[page] ? page : "dashboard";
  document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.page === currentPage));
  if (currentPage === "play") return renderPlay();
  if (!hasKey() && currentPage !== "settings") { renderDisconnected(); return; }
  if (currentPage === "dashboard") return renderDashboard();
  if (currentPage === "profile") return renderDataPage("/me", "Player Profile", pages.profile.subtitle);
  if (currentPage === "crew") return renderDataPage("/crew", "Crew", pages.crew.subtitle);
  if (currentPage === "mews") return renderMews();
  if (currentPage === "tools") {
    try {
      const data = await loadRoute("/city");
      setConnection(true, "Connected");
      app.innerHTML = pageShell("Tools", pages.tools.subtitle, `<div class="notice">City information from the public API.</div><div class="section-head"><div><h2>City Status</h2><p>Original data from /v1/city</p></div></div>${jsonBlock(data)}`);
    } catch (error) { renderError(error); }
    return;
  }
  if (currentPage === "settings") return renderSettings();
}
document.getElementById("navigation").addEventListener("click", event => {
  const button = event.target.closest("[data-page]");
  if (button) showPage(button.dataset.page);
});
app.addEventListener("click", event => {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  if (button.dataset.action === "settings") showPage("settings");
  if (button.dataset.action === "refresh") showPage(currentPage);
  if (button.dataset.action === "disconnect") {
    keyStore.clear(); cached = {}; setConnection(false, "Not connected"); toast("API connection disconnected."); showPage("settings");
  }
});
app.addEventListener("submit", event => {
  if (event.target.id !== "api-form") return;
  event.preventDefault();
  const input = document.getElementById("api-key");
  if (input) connectKey(input.value);
});
setConnection(hasKey(), hasKey() ? "Connected" : "Not connected");
showPage("dashboard");
