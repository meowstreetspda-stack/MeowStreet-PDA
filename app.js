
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
  get() {
    return sessionStorage.getItem("meowstreets_api_key") || "";
  },
  set(value) {
    sessionStorage.setItem("meowstreets_api_key", value);
  },
  clear() {
    sessionStorage.removeItem("meowstreets_api_key");
  }
};

// Dashboard design
(function addDashboardStyles() {
  if (document.getElementById("meow-dashboard-v2")) return;

  const style = document.createElement("style");
  style.id = "meow-dashboard-v2";

  style.textContent = `
    .ms-stat-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit,minmax(min(100%,210px),1fr));
      gap: 14px;
      margin: 18px 0 26px;
    }

    .ms-stat {
      min-width: 0;
      padding: 19px;
      border: 1px solid rgba(115,190,198,.25);
      border-radius: 18px;
      background: linear-gradient(145deg,rgba(7,29,39,.92),rgba(4,9,22,.96));
      box-shadow: 0 10px 28px rgba(0,0,0,.12);
    }

    .ms-stat-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 14px;
    }

    .ms-stat-name {
      font-weight: 700;
      text-transform: capitalize;
    }

    .ms-stat-icon {
      font-size: 21px;
    }

    .ms-stat-value {
      font-size: clamp(23px,5vw,30px);
      font-weight: 750;
      font-variant-numeric: tabular-nums;
    }

    .ms-stat-max {
      font-size: 13px;
      color: var(--muted,#8997a4);
      font-weight: 500;
    }

    .ms-track {
      height: 9px;
      margin-top: 13px;
      border-radius: 99px;
      background: rgba(150,170,185,.16);
      overflow: hidden;
    }

    .ms-fill {
      height: 100%;
      width: var(--bar-width);
      border-radius: inherit;
      background: linear-gradient(90deg,#269eaa,#65d6c7);
      transition: width .45s ease;
    }

    .ms-stat-foot {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      margin-top: 9px;
      color: var(--muted,#8997a4);
      font-size: 12px;
    }

    .ms-summary {
      display: grid;
      grid-template-columns: repeat(auto-fit,minmax(125px,1fr));
      gap: 10px;
      margin: 16px 0;
    }

    .ms-summary-item {
      padding: 14px;
      border: 1px solid rgba(130,160,175,.18);
      border-radius: 14px;
      background: rgba(8,16,30,.55);
    }

    .ms-summary-label {
      font-size: 12px;
      color: var(--muted,#8997a4);
      text-transform: uppercase;
      letter-spacing: .08em;
    }

    .ms-summary-value {
      margin-top: 5px;
      font-size: 20px;
      font-weight: 700;
      overflow-wrap: anywhere;
    }

    .ms-raw {
      margin-top: 24px;
      border: 1px solid rgba(130,160,175,.2);
      border-radius: 14px;
      overflow: hidden;
    }

    .ms-raw summary {
      padding: 14px 16px;
      cursor: pointer;
      color: var(--muted,#8997a4);
      font-weight: 600;
    }

    .ms-raw .data-block {
      margin: 0;
      border: 0;
      border-top: 1px solid rgba(130,160,175,.16);
      border-radius: 0;
    }

    @media(max-width:520px) {
      .ms-stat { padding: 16px; }
      .ms-stat-grid { gap: 10px; }
    }
  `;

  document.head.appendChild(style);
})();

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function prettyName(name) {
  const labels = {
    energy: "Energie",
    nerve: "Nerven",
    health: "Gesundheit",
    happiness: "Glück"
  };

  return labels[String(name).toLowerCase()]
    || String(name).replaceAll("_", " ");
}

function statCard(name, value) {
  const item = value && typeof value === "object"
    ? value
    : { now: value };

  const now = Number(item.now ?? item.current ?? item.value);
  const max = Number(item.max ?? item.maximum);

  const hasNow = Number.isFinite(now);
  const hasMax = Number.isFinite(max) && max > 0;

  const pct = hasNow && hasMax
    ? Math.max(0, Math.min(100, now / max * 100))
    : 0;

  const icons = {
    energy: "⚡",
    nerve: "🧠",
    health: "❤️",
    happiness: "😺"
  };

  const icon = icons[String(name).toLowerCase()] || "✦";

  const valueText = hasNow
    ? `${now.toLocaleString("de-DE")}${hasMax
        ? ` <span class="ms-stat-max">/ ${max.toLocaleString("de-DE")}</span>`
        : ""}`
    : escapeHtml(JSON.stringify(value));

  return `
    <article class="ms-stat">
      <div class="ms-stat-top">
        <span class="ms-stat-name">${escapeHtml(prettyName(name))}</span>
        <span class="ms-stat-icon">${icon}</span>
      </div>

      <div class="ms-stat-value">${valueText}</div>

      ${hasNow && hasMax ? `
        <div class="ms-track"
          role="progressbar"
          aria-label="${escapeHtml(prettyName(name))}"
          aria-valuemin="0"
          aria-valuemax="${max}"
          aria-valuenow="${now}">
          <div class="ms-fill" style="--bar-width:${pct}%"></div>
        </div>

        <div class="ms-stat-foot">
          <span>${Math.round(pct)} %</span>
          <span>Aktueller Stand</span>
        </div>
      ` : ""}
    </article>
  `;
}

function toast(message) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(
    () => el.classList.remove("show"),
    2800
  );
}

function setConnection(connected, label) {
  document.getElementById("connection-dot")
    .classList.toggle("connected", connected);

  document.getElementById("top-status-dot")
    .classList.toggle("connected", connected);

  document.getElementById("connection-label").textContent = label;

  document.getElementById("top-status").textContent =
    connected ? "Verbunden" : "Offline";
}

function hasKey() {
  return Boolean(keyStore.get());
}

async function apiGet(route) {
  const key = keyStore.get();

  if (!key) {
    throw new Error("Bitte zuerst deinen API-Key verbinden.");
  }

  const response = await fetch(`${API_BASE}${route}`, {
    method: "GET",
    headers: {
      "Authorization": `Bearer ${key}`,
      "Accept": "application/json"
    }
  });

  if (response.status === 304) {
    return cached[route] ?? null;
  }

  let body;

  try {
    body = await response.json();
  } catch {
    throw new Error(`Unerwartete Antwort (${response.status}).`);
  }

  if (!response.ok || body?.ok === false) {
    const code = body?.error?.code || `HTTP ${response.status}`;
    const message = body?.error?.message
      || "Die API-Anfrage ist fehlgeschlagen.";

    throw new Error(`${code}: ${message}`);
  }

  return body?.data ?? body;
}

function jsonBlock(data) {
  return `
    <div class="data-block">
      <pre>${escapeHtml(JSON.stringify(data, null, 2))}</pre>
    </div>
  `;
}

function dataRows(data, max = 14) {
  if (!data || typeof data !== "object") {
    return `<p class="muted small">${escapeHtml(data ?? "Keine Daten verfügbar.")}</p>`;
  }

  const entries = Object.entries(data)
    .filter(([,v]) => v === null || ["string","number","boolean"].includes(typeof v))
    .slice(0, max);

  if (!entries.length) {
    return `<p class="muted small">Die API hat Daten geliefert. Die vollständige Antwort steht unten.</p>`;
  }

  return entries.map(([k,v]) => `
    <div class="data-row">
      <span>${escapeHtml(k.replaceAll("_"," "))}</span>
      <span>${escapeHtml(v)}</span>
    </div>
  `).join("");
}

function card(title, body) {
  return `<article class="card"><h3>${escapeHtml(title)}</h3>${body}</article>`;
}

function loading(title) {
  document.getElementById("page-title").textContent = title;

  app.innerHTML = `
    <div class="card empty">
      <div class="emoji">🐾</div>
      <strong>Daten werden geladen …</strong>
      <p class="small">Wir fragen die MeowStreets-API ab.</p>
    </div>
  `;
}

async function loadRoute(route) {
  const data = await apiGet(route);
  cached[route] = data;
  return data;
}

function pageShell(title, subtitle, content) {
  document.getElementById("page-title").textContent = title;

  return `
    <div class="section-head">
      <div>
        <h2>${escapeHtml(title)}</h2>
        <p>${escapeHtml(subtitle)}</p>
      </div>
    </div>
    ${content}
  `;
}

function renderDisconnected() {
  setConnection(false, "Nicht verbunden");

  if (currentPage === "settings") return renderSettings();

  app.innerHTML = pageShell(
    pages[currentPage].title,
    pages[currentPage].subtitle,
    `
      <div class="welcome">
        <div class="eyebrow">WILLKOMMEN BEI MEOWSTREET-PDA</div>
        <h2>Deine Stadt. Dein Überblick.</h2>
        <p>Verbinde deinen MeowStreets API-Key, um deine Spieldaten anzuzeigen.</p>
      </div>

      <div class="card">
        <div class="empty">
          <div class="emoji">🔑</div>
          <strong>Noch keine API-Verbindung</strong>
          <p class="small">Öffne die Einstellungen und füge deinen API-Key ein.</p>
          <button class="btn" data-action="settings">
            Zu den Einstellungen
          </button>
        </div>
      </div>
    `
  );
}

async function renderDashboard() {
  loading("Dashboard");

  try {
    const data = await loadRoute("/me");

    setConnection(true, "Verbunden");

    const bars = data?.bars || data?.resources || {};

    const barCards = Object.keys(bars).length
      ? Object.entries(bars)
          .map(([name,value]) => statCard(name, value))
          .join("")
      : `<div class="card">${dataRows(data, 9)}</div>`;

    const quickStats = [
      ["Spieler", data?.name],
      ["Level", data?.level],
      ["XP", data?.xp],
      ["Bargeld", data?.cash],
      ["Bank", data?.bank],
      ["Zuhause", data?.home]
    ].filter(([,value]) => value !== undefined && value !== null);

    const summary = quickStats.length
      ? `
        <div class="ms-summary">
          ${quickStats.map(([label,value]) => `
            <div class="ms-summary-item">
              <div class="ms-summary-label">${escapeHtml(label)}</div>
              <div class="ms-summary-value">${escapeHtml(value)}</div>
            </div>
          `).join("")}
        </div>
      `
      : "";

    app.innerHTML = pageShell(
      "Dashboard",
      pages.dashboard.subtitle,
      `
        <div class="welcome">
          <div class="eyebrow">MEOWSTREETS COMPANION</div>
          <h2>Willkommen zurück! 🐾</h2>
          <p>Deine Spieldaten sind aktuell mit der MeowStreets-API verbunden.</p>
        </div>

        ${summary}

        <div class="section-head">
          <div>
            <h2>Dein Status</h2>
            <p>Aktuelle Werte im Überblick</p>
          </div>
          <button class="btn secondary" data-action="refresh">
            Aktualisieren
          </button>
        </div>

        <div class="ms-stat-grid">${barCards}</div>

        <details class="ms-raw">
          <summary>Technische API-Antwort anzeigen</summary>
          ${jsonBlock(data)}
        </details>
      `
    );

  } catch (error) {
    setConnection(false, "Verbindungsfehler");
    renderError(error);
  }
}

async function renderDataPage(route, title, subtitle) {
  loading(title);

  try {
    const data = await loadRoute(route);

    setConnection(true, "Verbunden");

    app.innerHTML = pageShell(
      title,
      subtitle,
      `
        <div class="grid">
          ${card("Übersicht", dataRows(data))}
          ${card("Status", `
            <p class="muted small">Erfolgreich geladen.</p>
            <button class="btn secondary" data-action="refresh">
              Aktualisieren
            </button>
          `)}
        </div>

        ${jsonBlock(data)}
      `
    );

  } catch (error) {
    setConnection(false, "Verbindungsfehler");
    renderError(error);
  }
}

async function renderMews() {
  loading("Mews");

  try {
    const data = await loadRoute("/me/mews");

    setConnection(true, "Verbunden");

    app.innerHTML = pageShell(
      "Mews",
      pages.mews.subtitle,
      `
        <div class="notice">
          Die API liefert Mews seitenweise.
        </div>

        <div class="section-head">
          <div>
            <h2>Neueste Mews</h2>
            <p>Originaldaten von /v1/me/mews</p>
          </div>

          <button class="btn secondary" data-action="refresh">
            Aktualisieren
          </button>
        </div>

        ${jsonBlock(data)}
      `
    );

  } catch (error) {
    setConnection(false, "Verbindungsfehler");
    renderError(error);
  }
}

function renderError(error) {
  app.innerHTML = pageShell(
    pages[currentPage].title,
    pages[currentPage].subtitle,
    `
      <div class="card">
        <div class="empty">
          <div class="emoji">⚠️</div>
          <strong>Das hat nicht geklappt</strong>
          <p class="small">${escapeHtml(error.message)}</p>
          <button class="btn" data-action="settings">
            API-Einstellungen öffnen
          </button>
        </div>
      </div>
    `
  );
}

function renderSettings() {
  const connected = hasKey();

  app.innerHTML = pageShell(
    "API-Verbindung",
    "Verbinde deinen MeowStreets-Account mit einem API-Key.",
    `
      <div class="grid">
        <article class="card">
          <h3>MeowStreets API</h3>

          <div class="notice">
            API-Adresse:
            <strong>https://api.meowstreets.com/v1/</strong>
            <br>
            Der Schlüssel wird im Authorization-Header übertragen.
          </div>

          <form id="api-form">
            <div class="field">
              <label for="api-key">Dein API-Key</label>
              <input
                id="api-key"
                type="password"
                autocomplete="off"
                placeholder="ms_…"
                ${connected ? "disabled" : ""}
              >
            </div>

            <div class="actions">
              ${
                connected
                  ? '<button class="btn danger" type="button" data-action="disconnect">Trennen</button>'
                  : '<button class="btn" type="submit">Verbinden & prüfen</button>'
              }
            </div>
          </form>

          <p class="muted small">
            Der Schlüssel wird nur in dieser Browsersitzung gespeichert.
          </p>
        </article>

        <article class="card">
          <h3>Datenschutz & Sicherheit</h3>

          <ul class="muted small">
            <li>Verwende einen eigenen API-Key.</li>
            <li>Gib niemals dein Passwort ein.</li>
            <li>Veröffentliche deinen API-Key nicht auf GitHub.</li>
            <li>Trenne die Verbindung auf gemeinsam genutzten Geräten.</li>
          </ul>

          <div class="notice warn">
            Behandle deinen API-Key wie ein Passwort.
          </div>
        </article>
      </div>
    `
  );
}

async function connectKey(key) {
  if (!key || !key.trim()) {
    toast("Bitte einen API-Key eingeben.");
    return;
  }

  keyStore.set(key.trim());

  try {
    await loadRoute("/key");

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

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === currentPage
    );
  });

  if (!hasKey() && currentPage !== "settings") {
    renderDisconnected();
    return;
  }

  if (currentPage === "dashboard") return renderDashboard();

  if (currentPage === "profile") {
    return renderDataPage("/me", "Spielerprofil", pages.profile.subtitle);
  }

  if (currentPage === "crew") {
    return renderDataPage("/crew", "Crew", pages.crew.subtitle);
  }

  if (currentPage === "mews") return renderMews();

  if (currentPage === "tools") {
    loading("Tools");

    try {
      const data = await loadRoute("/city");

      setConnection(true, "Verbunden");

      app.innerHTML = pageShell(
        "Tools",
        pages.tools.subtitle,
        `
          <div class="notice">Stadtinformationen aus der öffentlichen API.</div>
          ${jsonBlock(data)}
        `
      );

    } catch (error) {
      renderError(error);
    }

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

  if (button.dataset.action === "settings") {
    showPage("settings");
  }

  if (button.dataset.action === "refresh") {
    showPage(currentPage);
  }

  if (button.dataset.action === "disconnect") {
    keyStore.clear();
    cached = {};
    setConnection(false, "Nicht verbunden");
    toast("API-Verbindung getrennt.");
    showPage("settings");
  }
});

app.addEventListener("submit", event => {
  if (event.target.id !== "api-form") return;

  event.preventDefault();

  const input = document.getElementById("api-key");

  if (input) connectKey(input.value);
});

setConnection(
  hasKey(),
  hasKey() ? "Verbunden" : "Nicht verbunden"
);

showPage("dashboard");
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
  get() {
    return sessionStorage.getItem("meowstreets_api_key") || "";
  },
  set(value) {
    sessionStorage.setItem("meowstreets_api_key", value);
  },
  clear() {
    sessionStorage.removeItem("meowstreets_api_key");
  }
};

// Dashboard design
(function addDashboardStyles() {
  if (document.getElementById("meow-dashboard-v2")) return;

  const style = document.createElement("style");
  style.id = "meow-dashboard-v2";

  style.textContent = `
    .ms-stat-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit,minmax(min(100%,210px),1fr));
      gap: 14px;
      margin: 18px 0 26px;
    }

    .ms-stat {
      min-width: 0;
      padding: 19px;
      border: 1px solid rgba(115,190,198,.25);
      border-radius: 18px;
      background: linear-gradient(145deg,rgba(7,29,39,.92),rgba(4,9,22,.96));
      box-shadow: 0 10px 28px rgba(0,0,0,.12);
    }

    .ms-stat-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 12px;
      margin-bottom: 14px;
    }

    .ms-stat-name {
      font-weight: 700;
      text-transform: capitalize;
    }

    .ms-stat-icon {
      font-size: 21px;
    }

    .ms-stat-value {
      font-size: clamp(23px,5vw,30px);
      font-weight: 750;
      font-variant-numeric: tabular-nums;
    }

    .ms-stat-max {
      font-size: 13px;
      color: var(--muted,#8997a4);
      font-weight: 500;
    }

    .ms-track {
      height: 9px;
      margin-top: 13px;
      border-radius: 99px;
      background: rgba(150,170,185,.16);
      overflow: hidden;
    }

    .ms-fill {
      height: 100%;
      width: var(--bar-width);
      border-radius: inherit;
      background: linear-gradient(90deg,#269eaa,#65d6c7);
      transition: width .45s ease;
    }

    .ms-stat-foot {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      margin-top: 9px;
      color: var(--muted,#8997a4);
      font-size: 12px;
    }

    .ms-summary {
      display: grid;
      grid-template-columns: repeat(auto-fit,minmax(125px,1fr));
      gap: 10px;
      margin: 16px 0;
    }

    .ms-summary-item {
      padding: 14px;
      border: 1px solid rgba(130,160,175,.18);
      border-radius: 14px;
      background: rgba(8,16,30,.55);
    }

    .ms-summary-label {
      font-size: 12px;
      color: var(--muted,#8997a4);
      text-transform: uppercase;
      letter-spacing: .08em;
    }

    .ms-summary-value {
      margin-top: 5px;
      font-size: 20px;
      font-weight: 700;
      overflow-wrap: anywhere;
    }

    .ms-raw {
      margin-top: 24px;
      border: 1px solid rgba(130,160,175,.2);
      border-radius: 14px;
      overflow: hidden;
    }

    .ms-raw summary {
      padding: 14px 16px;
      cursor: pointer;
      color: var(--muted,#8997a4);
      font-weight: 600;
    }

    .ms-raw .data-block {
      margin: 0;
      border: 0;
      border-top: 1px solid rgba(130,160,175,.16);
      border-radius: 0;
    }

    @media(max-width:520px) {
      .ms-stat { padding: 16px; }
      .ms-stat-grid { gap: 10px; }
    }
  `;

  document.head.appendChild(style);
})();

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
}

function prettyName(name) {
  const labels = {
    energy: "Energie",
    nerve: "Nerven",
    health: "Gesundheit",
    happiness: "Glück"
  };

  return labels[String(name).toLowerCase()]
    || String(name).replaceAll("_", " ");
}

function statCard(name, value) {
  const item = value && typeof value === "object"
    ? value
    : { now: value };

  const now = Number(item.now ?? item.current ?? item.value);
  const max = Number(item.max ?? item.maximum);

  const hasNow = Number.isFinite(now);
  const hasMax = Number.isFinite(max) && max > 0;

  const pct = hasNow && hasMax
    ? Math.max(0, Math.min(100, now / max * 100))
    : 0;

  const icons = {
    energy: "⚡",
    nerve: "🧠",
    health: "❤️",
    happiness: "😺"
  };

  const icon = icons[String(name).toLowerCase()] || "✦";

  const valueText = hasNow
    ? `${now.toLocaleString("de-DE")}${hasMax
        ? ` <span class="ms-stat-max">/ ${max.toLocaleString("de-DE")}</span>`
        : ""}`
    : escapeHtml(JSON.stringify(value));

  return `
    <article class="ms-stat">
      <div class="ms-stat-top">
        <span class="ms-stat-name">${escapeHtml(prettyName(name))}</span>
        <span class="ms-stat-icon">${icon}</span>
      </div>

      <div class="ms-stat-value">${valueText}</div>

      ${hasNow && hasMax ? `
        <div class="ms-track"
          role="progressbar"
          aria-label="${escapeHtml(prettyName(name))}"
          aria-valuemin="0"
          aria-valuemax="${max}"
          aria-valuenow="${now}">
          <div class="ms-fill" style="--bar-width:${pct}%"></div>
        </div>

        <div class="ms-stat-foot">
          <span>${Math.round(pct)} %</span>
          <span>Aktueller Stand</span>
        </div>
      ` : ""}
    </article>
  `;
}

function toast(message) {
  const el = document.getElementById("toast");
  el.textContent = message;
  el.classList.add("show");

  clearTimeout(toastTimer);

  toastTimer = setTimeout(
    () => el.classList.remove("show"),
    2800
  );
}

function setConnection(connected, label) {
  document.getElementById("connection-dot")
    .classList.toggle("connected", connected);

  document.getElementById("top-status-dot")
    .classList.toggle("connected", connected);

  document.getElementById("connection-label").textContent = label;

  document.getElementById("top-status").textContent =
    connected ? "Verbunden" : "Offline";
}

function hasKey() {
  return Boolean(keyStore.get());
}

async function apiGet(route) {
  const key = keyStore.get();

  if (!key) {
    throw new Error("Bitte zuerst deinen API-Key verbinden.");
  }

  const response = await fetch(`${API_BASE}${route}`, {
    method: "GET",
    headers: {
      "Authorization": `Bearer ${key}`,
      "Accept": "application/json"
    }
  });

  if (response.status === 304) {
    return cached[route] ?? null;
  }

  let body;

  try {
    body = await response.json();
  } catch {
    throw new Error(`Unerwartete Antwort (${response.status}).`);
  }

  if (!response.ok || body?.ok === false) {
    const code = body?.error?.code || `HTTP ${response.status}`;
    const message = body?.error?.message
      || "Die API-Anfrage ist fehlgeschlagen.";

    throw new Error(`${code}: ${message}`);
  }

  return body?.data ?? body;
}

function jsonBlock(data) {
  return `
    <div class="data-block">
      <pre>${escapeHtml(JSON.stringify(data, null, 2))}</pre>
    </div>
  `;
}

function dataRows(data, max = 14) {
  if (!data || typeof data !== "object") {
    return `<p class="muted small">${escapeHtml(data ?? "Keine Daten verfügbar.")}</p>`;
  }

  const entries = Object.entries(data)
    .filter(([,v]) => v === null || ["string","number","boolean"].includes(typeof v))
    .slice(0, max);

  if (!entries.length) {
    return `<p class="muted small">Die API hat Daten geliefert. Die vollständige Antwort steht unten.</p>`;
  }

  return entries.map(([k,v]) => `
    <div class="data-row">
      <span>${escapeHtml(k.replaceAll("_"," "))}</span>
      <span>${escapeHtml(v)}</span>
    </div>
  `).join("");
}

function card(title, body) {
  return `<article class="card"><h3>${escapeHtml(title)}</h3>${body}</article>`;
}

function loading(title) {
  document.getElementById("page-title").textContent = title;

  app.innerHTML = `
    <div class="card empty">
      <div class="emoji">🐾</div>
      <strong>Daten werden geladen …</strong>
      <p class="small">Wir fragen die MeowStreets-API ab.</p>
    </div>
  `;
}

async function loadRoute(route) {
  const data = await apiGet(route);
  cached[route] = data;
  return data;
}

function pageShell(title, subtitle, content) {
  document.getElementById("page-title").textContent = title;

  return `
    <div class="section-head">
      <div>
        <h2>${escapeHtml(title)}</h2>
        <p>${escapeHtml(subtitle)}</p>
      </div>
    </div>
    ${content}
  `;
}

function renderDisconnected() {
  setConnection(false, "Nicht verbunden");

  if (currentPage === "settings") return renderSettings();

  app.innerHTML = pageShell(
    pages[currentPage].title,
    pages[currentPage].subtitle,
    `
      <div class="welcome">
        <div class="eyebrow">WILLKOMMEN BEI MEOWSTREET-PDA</div>
        <h2>Deine Stadt. Dein Überblick.</h2>
        <p>Verbinde deinen MeowStreets API-Key, um deine Spieldaten anzuzeigen.</p>
      </div>

      <div class="card">
        <div class="empty">
          <div class="emoji">🔑</div>
          <strong>Noch keine API-Verbindung</strong>
          <p class="small">Öffne die Einstellungen und füge deinen API-Key ein.</p>
          <button class="btn" data-action="settings">
            Zu den Einstellungen
          </button>
        </div>
      </div>
    `
  );
}

async function renderDashboard() {
  loading("Dashboard");

  try {
    const data = await loadRoute("/me");

    setConnection(true, "Verbunden");

    const bars = data?.bars || data?.resources || {};

    const barCards = Object.keys(bars).length
      ? Object.entries(bars)
          .map(([name,value]) => statCard(name, value))
          .join("")
      : `<div class="card">${dataRows(data, 9)}</div>`;

    const quickStats = [
      ["Spieler", data?.name],
      ["Level", data?.level],
      ["XP", data?.xp],
      ["Bargeld", data?.cash],
      ["Bank", data?.bank],
      ["Zuhause", data?.home]
    ].filter(([,value]) => value !== undefined && value !== null);

    const summary = quickStats.length
      ? `
        <div class="ms-summary">
          ${quickStats.map(([label,value]) => `
            <div class="ms-summary-item">
              <div class="ms-summary-label">${escapeHtml(label)}</div>
              <div class="ms-summary-value">${escapeHtml(value)}</div>
            </div>
          `).join("")}
        </div>
      `
      : "";

    app.innerHTML = pageShell(
      "Dashboard",
      pages.dashboard.subtitle,
      `
        <div class="welcome">
          <div class="eyebrow">MEOWSTREETS COMPANION</div>
          <h2>Willkommen zurück! 🐾</h2>
          <p>Deine Spieldaten sind aktuell mit der MeowStreets-API verbunden.</p>
        </div>

        ${summary}

        <div class="section-head">
          <div>
            <h2>Dein Status</h2>
            <p>Aktuelle Werte im Überblick</p>
          </div>
          <button class="btn secondary" data-action="refresh">
            Aktualisieren
          </button>
        </div>

        <div class="ms-stat-grid">${barCards}</div>

        <details class="ms-raw">
          <summary>Technische API-Antwort anzeigen</summary>
          ${jsonBlock(data)}
        </details>
      `
    );

  } catch (error) {
    setConnection(false, "Verbindungsfehler");
    renderError(error);
  }
}

async function renderDataPage(route, title, subtitle) {
  loading(title);

  try {
    const data = await loadRoute(route);

    setConnection(true, "Verbunden");

    app.innerHTML = pageShell(
      title,
      subtitle,
      `
        <div class="grid">
          ${card("Übersicht", dataRows(data))}
          ${card("Status", `
            <p class="muted small">Erfolgreich geladen.</p>
            <button class="btn secondary" data-action="refresh">
              Aktualisieren
            </button>
          `)}
        </div>

        ${jsonBlock(data)}
      `
    );

  } catch (error) {
    setConnection(false, "Verbindungsfehler");
    renderError(error);
  }
}

async function renderMews() {
  loading("Mews");

  try {
    const data = await loadRoute("/me/mews");

    setConnection(true, "Verbunden");

    app.innerHTML = pageShell(
      "Mews",
      pages.mews.subtitle,
      `
        <div class="notice">
          Die API liefert Mews seitenweise.
        </div>

        <div class="section-head">
          <div>
            <h2>Neueste Mews</h2>
            <p>Originaldaten von /v1/me/mews</p>
          </div>

          <button class="btn secondary" data-action="refresh">
            Aktualisieren
          </button>
        </div>

        ${jsonBlock(data)}
      `
    );

  } catch (error) {
    setConnection(false, "Verbindungsfehler");
    renderError(error);
  }
}

function renderError(error) {
  app.innerHTML = pageShell(
    pages[currentPage].title,
    pages[currentPage].subtitle,
    `
      <div class="card">
        <div class="empty">
          <div class="emoji">⚠️</div>
          <strong>Das hat nicht geklappt</strong>
          <p class="small">${escapeHtml(error.message)}</p>
          <button class="btn" data-action="settings">
            API-Einstellungen öffnen
          </button>
        </div>
      </div>
    `
  );
}

function renderSettings() {
  const connected = hasKey();

  app.innerHTML = pageShell(
    "API-Verbindung",
    "Verbinde deinen MeowStreets-Account mit einem API-Key.",
    `
      <div class="grid">
        <article class="card">
          <h3>MeowStreets API</h3>

          <div class="notice">
            API-Adresse:
            <strong>https://api.meowstreets.com/v1/</strong>
            <br>
            Der Schlüssel wird im Authorization-Header übertragen.
          </div>

          <form id="api-form">
            <div class="field">
              <label for="api-key">Dein API-Key</label>
              <input
                id="api-key"
                type="password"
                autocomplete="off"
                placeholder="ms_…"
                ${connected ? "disabled" : ""}
              >
            </div>

            <div class="actions">
              ${
                connected
                  ? '<button class="btn danger" type="button" data-action="disconnect">Trennen</button>'
                  : '<button class="btn" type="submit">Verbinden & prüfen</button>'
              }
            </div>
          </form>

          <p class="muted small">
            Der Schlüssel wird nur in dieser Browsersitzung gespeichert.
          </p>
        </article>

        <article class="card">
          <h3>Datenschutz & Sicherheit</h3>

          <ul class="muted small">
            <li>Verwende einen eigenen API-Key.</li>
            <li>Gib niemals dein Passwort ein.</li>
            <li>Veröffentliche deinen API-Key nicht auf GitHub.</li>
            <li>Trenne die Verbindung auf gemeinsam genutzten Geräten.</li>
          </ul>

          <div class="notice warn">
            Behandle deinen API-Key wie ein Passwort.
          </div>
        </article>
      </div>
    `
  );
}

async function connectKey(key) {
  if (!key || !key.trim()) {
    toast("Bitte einen API-Key eingeben.");
    return;
  }

  keyStore.set(key.trim());

  try {
    await loadRoute("/key");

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

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === currentPage
    );
  });

  if (!hasKey() && currentPage !== "settings") {
    renderDisconnected();
    return;
  }

  if (currentPage === "dashboard") return renderDashboard();

  if (currentPage === "profile") {
    return renderDataPage("/me", "Spielerprofil", pages.profile.subtitle);
  }

  if (currentPage === "crew") {
    return renderDataPage("/crew", "Crew", pages.crew.subtitle);
  }

  if (currentPage === "mews") return renderMews();

  if (currentPage === "tools") {
    loading("Tools");

    try {
      const data = await loadRoute("/city");

      setConnection(true, "Verbunden");

      app.innerHTML = pageShell(
        "Tools",
        pages.tools.subtitle,
        `
          <div class="notice">Stadtinformationen aus der öffentlichen API.</div>
          ${jsonBlock(data)}
        `
      );

    } catch (error) {
      renderError(error);
    }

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

  if (button.dataset.action === "settings") {
    showPage("settings");
  }

  if (button.dataset.action === "refresh") {
    showPage(currentPage);
  }

  if (button.dataset.action === "disconnect") {
    keyStore.clear();
    cached = {};
    setConnection(false, "Nicht verbunden");
    toast("API-Verbindung getrennt.");
    showPage("settings");
  }
});

app.addEventListener("submit", event => {
  if (event.target.id !== "api-form") return;

  event.preventDefault();

  const input = document.getElementById("api-key");

  if (input) connectKey(input.value);
});

setConnection(
  hasKey(),
  hasKey() ? "Verbunden" : "Nicht verbunden"
);

showPage("dashboard");
