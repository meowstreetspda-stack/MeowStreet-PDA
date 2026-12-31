const API_BASE = "https://api.meowstreets.com/v1";
const pages = {
  dashboard: { title: "Dashboard", subtitle: "Dein Überblick über MeowStreets." },
  profile: { title: "Spielerprofil", subtitle: "Deine persönlichen Spieldaten." },
  crew: { title: "Crew", subtitle: "Mitglieder, Status und freigeschaltete Vorteile." },
  mews: { title: "Mews", subtitle: "Deine neuesten Mews." },
  tools: { title: "Tools", subtitle: "Nützliche Informationen aus der Stadt." },
  settings: { title: "Einstellungen", subtitle: "API-Verbindung und Datenschutz." }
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
  document.getElementById("top-status").textContent = connected ? "Verbunden" : "Offline";
}
function hasKey() { return Boolean(keyStore.get()); }

async function apiGet(route) {
  const key = keyStore.get();
  if (!key) throw new Error("Bitte zuerst in den Einstellungen deinen API-Key verbinden.");
  const response = await fetch(`${API_BASE}${route}`, {
    method: "GET",
    headers: { "Authorization": `Bearer ${key}`, "Accept": "application/json" }
  });
  if (response.status === 304) return cached[route] ?? null;
  let body;
  try { body = await response.json(); } catch { throw new Error(`Unerwartete Antwort (${response.status}).`); }
  if (!response.ok || body?.ok === false) {
    const code = body?.error?.code || `HTTP ${response.status}`;
    const message = body?.error?.message || "Die API-Anfrage ist fehlgeschlagen.";
    throw new Error(`${code}: ${message}`);
  }
  return body?.data ?? body;
}
function jsonBlock(data) {
  return `<div class="data-block"><pre>${escapeHtml(JSON.stringify(data, null, 2))}</pre></div>`;
}
function dataRows(data, max = 14) {
  if (!data || typeof data !== "object") return `<p class="muted small">${escapeHtml(data ?? "Keine Daten verfügbar.")}</p>`;
  const entries = Object.entries(data).filter(([,v]) => v === null || ["string","number","boolean"].includes(typeof v)).slice(0,max);
  if (!entries.length) return `<p class="muted small">Die API hat Daten geliefert. Die vollständige Antwort steht unten.</p>`;
  return entries.map(([k,v]) => `<div class="data-row"><span>${escapeHtml(k.replaceAll("_"," "))}</span><span>${escapeHtml(typeof v === "object" ? "—" : v)}</span></div>`).join("");
}
function card(title, body) { return `<article class="card"><h3>${escapeHtml(title)}</h3>${body}</article>`; }
function loading(title) {
  document.getElementById("page-title").textContent = title;
  app.innerHTML = `<div class="card empty"><div class="emoji">🐾</div><strong>Daten werden geladen …</strong><p class="small">Wir fragen die MeowStreets-API ab.</p></div>`;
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
function renderDisconnected() {
  setConnection(false, "Nicht verbunden");
  if (currentPage === "settings") return renderSettings();
  app.innerHTML = pageShell(pages[currentPage].title, pages[currentPage].subtitle, `
    <div class="welcome"><div class="eyebrow">WILLKOMMEN BEI MEOWSTREET-PDA</div><h2>Deine Stadt. Dein Überblick.</h2><p>Verbinde deinen MeowStreets API-Key, um deine eigenen Spieldaten sicher in dieser Begleit-App anzuzeigen.</p></div>
    <div class="card"><div class="empty"><div class="emoji">🔑</div><strong>Noch keine API-Verbindung</strong><p class="small">Öffne die Einstellungen und füge deinen API-Key ein.</p><button class="btn" data-action="settings">Zu den Einstellungen</button></p></div></div>`);
}
async function renderDashboard() {
  loading("Dashboard");
  try {
    const data = await loadRoute("/me");
    setConnection(true, "Verbunden");
    const bars = data?.bars || data?.resources || {};
    const barCards = Object.keys(bars).length
      ? Object.entries(bars).map(([name,value]) => card(name, `<div class="stat-value">${escapeHtml(typeof value === "object" ? JSON.stringify(value) : value)}</div>`)).join("")
      : card("Spielerdaten", dataRows(data, 9));
    app.innerHTML = pageShell("Dashboard", pages.dashboard.subtitle, `
      <div class="welcome"><div class="eyebrow">MEOWSTREETS COMPANION</div><h2>Willkommen zurück! 🐾</h2><p>Deine Daten werden direkt von der offiziellen MeowStreets-API gelesen.</p></div>
      <div class="grid three">${barCards}</div>
      <div class="section-head"><div><h2>API-Antwort</h2><p>Originaldaten von /v1/me</p></div><button class="btn secondary" data-action="refresh">Aktualisieren</button></div>
      ${jsonBlock(data)}`);
  } catch (error) { setConnection(false, "Verbindungsfehler"); renderError(error); }
}
async function renderDataPage(route, title, subtitle) {
  loading(title);
  try {
    const data = await loadRoute(route);
    setConnection(true, "Verbunden");
    app.innerHTML = pageShell(title, subtitle, `
      <div class="grid">${card("Übersicht", dataRows(data))}${card("Status", `<p class="muted small">Erfolgreich von <code>${escapeHtml(route)}</code> geladen.</p><button class="btn secondary" data-action="refresh">Aktualisieren</button>`)}</div>
      <div class="section-head"><div><h2>API-Daten</h2><p>Unveränderte Antwort der MeowStreets-API</p></div></div>${jsonBlock(data)}`);
  } catch (error) { setConnection(false, "Verbindungsfehler"); renderError(error); }
}
async function renderMews() {
  loading("Mews");
  try {
    const data = await loadRoute("/me/mews");
    setConnection(true, "Verbunden");
    app.innerHTML = pageShell("Mews", pages.mews.subtitle, `
      <div class="notice">Die API liefert Mews seitenweise. Diese Ansicht zeigt zunächst die aktuell gelieferte Seite.</div>
      <div class="section-head"><div><h2>Neueste Mews</h2><p>Originaldaten von /v1/me/mews</p></div><button class="btn secondary" data-action="refresh">Aktualisieren</button></div>
      ${jsonBlock(data)}`);
  } catch (error) { setConnection(false, "Verbindungsfehler"); renderError(error); }
}
function renderError(error) {
  app.innerHTML = pageShell(pages[currentPage].title, pages[currentPage].subtitle, `
    <div class="card"><div class="empty"><div class="emoji">⚠️</div><strong>Das hat nicht geklappt</strong><p class="small">${escapeHtml(error.message)}</p><button class="btn" data-action="settings">API-Einstellungen öffnen</button></div></div>`);
}
function renderSettings() {
  document.getElementById("page-title").textContent = "Einstellungen";
  const connected = hasKey();
  app.innerHTML = pageShell("API-Verbindung", "Verbinde deinen MeowStreets-Account mit einem API-Key.", `
    <div class="grid">
      <article class="card">
        <h3>MeowStreets API</h3>
        <div class="notice">API-Adresse: <strong>https://api.meowstreets.com/v1/</strong><br>Der Schlüssel wird im Authorization-Header übertragen, niemals in der URL.</div>
        <form id="api-form">
          <div class="field"><label for="api-key">Dein API-Key</label><input id="api-key" type="password" autocomplete="off" placeholder="ms_…" value="${connected ? "••••••••••••" : ""}" ${connected ? "disabled" : ""}></div>
          <div class="actions">
            ${connected ? '<button class="btn danger" type="button" data-action="disconnect">Trennen</button>' : '<button class="btn" type="submit">Verbinden & prüfen</button>'}
          </div>
        </form>
        <p class="muted small">${connected ? "Für diese Browsersitzung ist ein Schlüssel hinterlegt." : "Der Schlüssel wird nur in dieser Browsersitzung gespeichert."}</p>
      </article>
      <article class="card">
        <h3>Datenschutz & Sicherheit</h3>
        <ul class="muted small">
          <li>Verwende einen eigenen API-Key mit möglichst niedriger Berechtigungsstufe.</li>
          <li>Gib niemals dein MeowStreets-Passwort ein.</li>
          <li>Veröffentliche deinen API-Key nicht auf GitHub.</li>
          <li>Trenne die Verbindung auf gemeinsam genutzten Geräten.</li>
        </ul>
        <div class="notice warn">Ein API-Key ist ein Zugangsschlüssel zu den Daten, die seine Berechtigungsstufe erlaubt. Behandle ihn wie ein Passwort.</div>
      </article>
    </div>`);
}
async function connectKey(key) {
  if (!key || !key.trim()) { toast("Bitte einen API-Key eingeben."); return; }
  keyStore.set(key.trim());
  try {
    const result = await loadRoute("/key");
    setConnection(true, "Verbunden");
    toast("API-Key erfolgreich geprüft.");
    renderSettings();
  } catch (error) {
    keyStore.clear();
    setConnection(false, "Nicht verbunden");
    toast(error.message);
    renderSettings();
  }
}
async function showPage(page) {
  currentPage = pages[page] ? page : "dashboard";
  document.querySelectorAll(".nav-item").forEach(button => button.classList.toggle("active", button.dataset.page === currentPage));
  if (!hasKey() && currentPage !== "settings") { renderDisconnected(); return; }
  if (currentPage === "dashboard") return renderDashboard();
  if (currentPage === "profile") return renderDataPage("/me", "Spielerprofil", pages.profile.subtitle);
  if (currentPage === "crew") return renderDataPage("/crew", "Crew", pages.crew.subtitle);
  if (currentPage === "mews") return renderMews();
  if (currentPage === "tools") {
    try {
      const data = await loadRoute("/city");
      setConnection(true, "Verbunden");
      app.innerHTML = pageShell("Tools", pages.tools.subtitle, `<div class="notice">Stadtinformationen aus der öffentlichen API.</div><div class="section-head"><div><h2>Stadtstatus</h2><p>Originaldaten von /v1/city</p></div></div>${jsonBlock(data)}`);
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
    keyStore.clear(); cached = {}; setConnection(false, "Nicht verbunden"); toast("API-Verbindung getrennt."); showPage("settings");
  }
});
app.addEventListener("submit", event => {
  if (event.target.id !== "api-form") return;
  event.preventDefault();
  const input = document.getElementById("api-key");
  if (input) connectKey(input.value);
});
setConnection(hasKey(), hasKey() ? "Verbunden" : "Nicht verbunden");
showPage("dashboard");
