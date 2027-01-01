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

function prettyName(name) {
  const labels = {
    energy: "Energy",
    nerve: "Nerve",
    health: "Health",
    happiness: "Happiness"
  };

  return labels[String(name).toLowerCase()] ||
    String(name).replaceAll("_", " ");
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
    ? `${now.toLocaleString("en-US")}${
        hasMax
          ? ` <span class="ms-stat-max">/ ${max.toLocaleString("en-US")}</span>`
          : ""
      }`
    : escapeHtml(JSON.stringify(value));

  return `
    <article class="ms-stat">
      <div class="ms-stat-top">
        <span class="ms-stat-name">${escapeHtml(prettyName(name))}</span>
        <span class="ms-stat-icon" aria-hidden="true">${icon}</span>
      </div>

      <div class="ms-stat-value">${valueText}</div>

      ${
        hasNow && hasMax
          ? `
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
              <span>
                ${
                  item.full_at
                    ? `Full at ${escapeHtml(
                        new Date(Number(item.full_at)).toLocaleTimeString(
                          "en-US",
                          { hour: "2-digit", minute: "2-digit" }
                        )
                      )}`
                    : "Current status"
                }
              </span>
            </div>
          `
          : ""
      }
    </article>
  `;
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  })[char]);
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
    connected ? "Connected" : "Offline";
}

function hasKey() {
  return Boolean(keyStore.get());
}

async function apiGet(route) {
  const key = keyStore.get();

  if (!key) {
    throw new Error("Please connect your API key in Settings first.");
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
    throw new Error(`Unexpected response (${response.status}).`);
  }

  if (!response.ok || body?.ok === false) {
    const code = body?.error?.code || `HTTP ${response.status}`;
    const message = body?.error?.message || "The API request failed.";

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
    return `<p class="muted small">${escapeHtml(data ?? "No data available.")}</p>`;
  }

  const entries = Object.entries(data)
    .filter(([, v]) =>
      v === null ||
      ["string", "number", "boolean"].includes(typeof v)
    )
    .slice(0, max);

  if (!entries.length) {
    return `<p class="muted small">The API returned data. The full response is shown below.</p>`;
  }

  return entries.map(([k, v]) => `
    <div class="data-row">
      <span>${escapeHtml(k.replaceAll("_", " "))}</span>
      <span>${escapeHtml(v)}</span>
    </div>
  `).join("");
}

function card(title, body) {
  return `
    <article class="card">
      <h3>${escapeHtml(title)}</h3>
      ${body}
    </article>
  `;
}

function loading(title) {
  document.getElementById("page-title").textContent = title;

  app.innerHTML = `
    <div class="card empty">
      <div class="emoji">🐾</div>
      <strong>Loading data …</strong>
      <p class="small">Fetching data from the MeowStreets API.</p>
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

function renderPlay() {
  document.getElementById("page-title").textContent = "Play MeowStreets";

  app.innerHTML = pageShell(
    "Play MeowStreets",
    "Launch the official game from your companion PDA.",
    `
      <section class="play-launch">
        <div class="game-icon">🐾</div>

        <div class="eyebrow">OFFICIAL MEOWSTREETS GAME</div>

        <h2>Ready to enter the city?</h2>

        <p>
          Open the official game in its own tab.
          Your MeowStreet PDA stays available so you can
          switch back to your companion tools.
        </p>

        <a
          class="btn"
          href="https://meowstreets.com/"
          target="_blank"
          rel="noopener noreferrer">
          ▶ &nbsp; Open official game
        </a>
      </section>

      <p class="play-footnote">
        The official website currently prevents reliable
        in-app embedding in some browsers. Launching it
        directly avoids the blank embedded window.
        The companion API remains read-only.
      </p>
    `
  );
}

function renderDisconnected() {
  setConnection(false, "Not connected");

  document.getElementById("mast-player-name").textContent =
    "MEOWSTREET PDA";

  document.getElementById("mast-player-level").textContent =
    "Companion";

  if (currentPage === "settings") {
    return renderSettings();
  }

  app.innerHTML = pageShell(
    pages[currentPage].title,
    pages[currentPage].subtitle,
    `
      <div class="welcome">
        <div class="eyebrow">WELCOME TO MEOWSTREET PDA</div>

        <h2>Your city. Your overview.</h2>

        <p>
          Connect your MeowStreets API key to securely
          view your game data in this companion app.
        </p>
      </div>

      <div class="card">
        <div class="empty">
          <div class="emoji">🔑</div>

          <strong>No API connection yet</strong>

          <p class="small">
            Open Settings and enter your API key.
          </p>

          <button class="btn" data-action="settings">
            Go to Settings
          </button>
        </div>
      </div>
    `
  );
}

function findValue(data, keys) {
  if (!data || typeof data !== "object") {
    return undefined;
  }

  for (const key of keys) {
    if (
      data[key] !== undefined &&
      data[key] !== null &&
      typeof data[key] !== "object"
    ) {
      return data[key];
    }
  }

  return undefined;
}

function formatNumber(value) {
  const number = Number(value);

  return Number.isFinite(number)
    ? number.toLocaleString("en-US")
    : String(value ?? "—");
}

function getPlayerName(data) {
  return findValue(data, [
    "name",
    "username",
    "player_name",
    "display_name"
  ]) || "Your Player Profile";
}

function getLevel(data) {
  const level = findValue(data, ["level", "player_level"]);

  return level === undefined
    ? "MeowStreets player"
    : `Level ${formatNumber(level)}`;
}

function renderDashboardSections(data) {
  const name = getPlayerName(data);
  const level = getLevel(data);

  const cash = findValue(data, [
    "cash",
    "money",
    "currency",
    "balance"
  ]);

  const playerId = findValue(data, [
    "id",
    "player_id",
    "user_id"
  ]);

  const bars =
    data?.bars ||
    data?.resources ||
    data?.stats?.bars ||
    {};

  const barCards = Object.keys(bars).length
    ? Object.entries(bars)
        .map(([key, value]) => statCard(key, value))
        .join("")
    : `<article class="card">${dataRows(data, 8)}</article>`;

  const quickStats = [
    ["Level", findValue(data, ["level", "player_level"])],
    ["Experience", findValue(data, ["xp", "experience", "experience_points"])],
    ["Bank", findValue(data, ["bank", "bank_balance"])],
    ["Home", findValue(data, ["home", "property", "house"])]
  ].filter(([, value]) => value !== undefined);

  const summary = quickStats.map(([label, value]) => `
    <div class="ms-summary-item">
      <div class="ms-summary-label">${escapeHtml(label)}</div>
      <div class="ms-summary-value">
        ${escapeHtml(
          typeof value === "number"
            ? formatNumber(value)
            : value
        )}
      </div>
    </div>
  `).join("");

  return `
    <section class="player-strip">
      <div class="player-strip-main">
        <div class="eyebrow">PLAYER OVERVIEW</div>

        <div class="player-strip-name">
          ${escapeHtml(name)}
        </div>

        <div class="player-strip-meta">
          ${playerId !== undefined
            ? `Player ID ${escapeHtml(playerId)} · `
            : ""
          }
          ${escapeHtml(level)}
        </div>
      </div>

      ${
        cash !== undefined
          ? `
            <div class="player-cash">
              <small>AVAILABLE CASH</small>
              <strong>$${escapeHtml(formatNumber(cash))}</strong>
            </div>
          `
          : `
            <div class="player-cash">
              <small>ACCOUNT</small>
              <strong>Connected</strong>
            </div>
          `
      }
    </section>

    <section class="dashboard-block">
      <div class="dashboard-block-head">
        <div>
          <h2>Quick Access</h2>
          <p>Jump to your most-used PDA sections</p>
        </div>
      </div>

      <div class="quick-grid">
        <button class="quick-tile" data-page="play">
          <span>▶</span>Play game
        </button>

        <button class="quick-tile" data-page="profile">
          <span>♙</span>Player profile
        </button>

        <button class="quick-tile" data-page="crew">
          <span>♧</span>Your crew
        </button>

        <button class="quick-tile" data-page="mews">
          <span>✉</span>Latest Mews
        </button>
      </div>
    </section>

    <section class="dashboard-block">
      <div class="dashboard-block-head">
        <div>
          <h2>Player Status</h2>
          <p>Your current game resources</p>
        </div>

        <button class="btn secondary" data-action="refresh">
          Refresh
        </button>
      </div>

      <div class="ms-stat-grid">
        ${barCards}
      </div>
    </section>

    ${
      summary
        ? `
          <section class="dashboard-block">
            <div class="dashboard-block-head">
              <div>
                <h2>Basic Information</h2>
                <p>Account details from your player record</p>
              </div>
            </div>

            <div class="ms-summary">
              ${summary}
            </div>
          </section>
        `
        : ""
    }

    <details class="ms-raw">
      <summary>Show raw API response</summary>
      ${jsonBlock(data)}
    </details>
  `;
}

async function renderDashboard() {
  loading("Dashboard");

  try {
    const data = await loadRoute("/me");

    setConnection(true, "Connected");

    document.getElementById("mast-player-name").textContent =
      String(getPlayerName(data)).toUpperCase();

    document.getElementById("mast-player-level").textContent =
      getLevel(data);

    app.innerHTML = pageShell(
      "Dashboard",
      pages.dashboard.subtitle,
      renderDashboardSections(data)
    );
  } catch (error) {
    setConnection(false, "Connection error");
    renderError(error);
  }
}

async function renderDataPage(route, title, subtitle) {
  loading(title);

  try {
    const data = await loadRoute(route);

    setConnection(true, "Connected");

    if (route === "/me") {
      document.getElementById("mast-player-name").textContent =
        String(getPlayerName(data)).toUpperCase();

      document.getElementById("mast-player-level").textContent =
        getLevel(data);
    }

    app.innerHTML = pageShell(
      title,
      subtitle,
      `
        <div class="grid">
          ${card("Overview", dataRows(data))}

          ${card(
            "Status",
            `
              <p class="muted small">
                Successfully loaded from
                <code>${escapeHtml(route)}</code>.
              </p>

              <button class="btn secondary" data-action="refresh">
                Refresh
              </button>
            `
          )}
        </div>

        <div class="section-head">
          <div>
            <h2>API Data</h2>
            <p>Raw response from the MeowStreets API</p>
          </div>
        </div>

        ${jsonBlock(data)}
      `
    );
  } catch (error) {
    setConnection(false, "Connection error");
    renderError(error);
  }
}

async function renderMews() {
  loading("Mews");

  try {
    const data = await loadRoute("/me/mews");

    setConnection(true, "Connected");

    app.innerHTML = pageShell(
      "Mews",
      pages.mews.subtitle,
      `
        <div class="notice">
          The API returns Mews in pages.
          This view currently shows the page returned by the API.
        </div>

        <div class="section-head">
          <div>
            <h2>Latest Mews</h2>
            <p>Original data from /v1/me/mews</p>
          </div>

          <button class="btn secondary" data-action="refresh">
            Refresh
          </button>
        </div>

        ${jsonBlock(data)}
      `
    );
  } catch (error) {
    setConnection(false, "Connection error");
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

          <strong>Something went wrong</strong>

          <p class="small">${escapeHtml(error.message)}</p>

          <button class="btn" data-action="settings">
            Open API Settings
          </button>
        </div>
      </div>
    `
  );
}

function renderSettings() {
  document.getElementById("page-title").textContent = "Settings";

  const connected = hasKey();

  app.innerHTML = pageShell(
    "API Connection",
    "Connect your MeowStreets account with an API key.",
    `
      <div class="grid">
        <article class="card">
          <h3>MeowStreets API</h3>

          <div class="notice">
            API address:
            <strong>https://api.meowstreets.com/v1/</strong>
            <br>
            The key is sent in the Authorization header,
            never in the URL.
          </div>

          <form id="api-form">
            <div class="field">
              <label for="api-key">Your API Key</label>

              <input
                id="api-key"
                type="password"
                autocomplete="off"
                placeholder="ms…"
                value="${connected ? "••••••••••••" : ""}"
                ${connected ? "disabled" : ""}
              >
            </div>

            <div class="actions">
              ${
                connected
                  ? `
                    <button
                      class="btn danger"
                      type="button"
                      data-action="disconnect">
                      Disconnect
                    </button>
                  `
                  : `
                    <button class="btn" type="submit">
                      Connect & Verify
                    </button>
                  `
              }
            </div>
          </form>

          <p class="muted small">
            ${
              connected
                ? "A key is stored for this browser session."
                : "The key is stored only for this browser session."
            }
          </p>
        </article>

        <article class="card">
          <h3>Privacy & Security</h3>

          <ul class="muted small">
            <li>Use your own API key with the lowest permission level possible.</li>
            <li>Never enter your MeowStreets password.</li>
            <li>Never publish your API key on GitHub.</li>
            <li>Disconnect on shared devices.</li>
          </ul>

          <div class="notice warn">
            An API key grants access to data allowed by its
            permission level. Treat it like a password.
          </div>
        </article>
      </div>
    `
  );
}

async function connectKey(key) {
  if (!key || !key.trim()) {
    toast("Please enter an API key.");
    return;
  }

  keyStore.set(key.trim());

  try {
    await loadRoute("/key");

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

  document.querySelectorAll(".nav-item").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === currentPage
    );
  });

  if (currentPage === "play") {
    return renderPlay();
  }

  if (!hasKey() && currentPage !== "settings") {
    renderDisconnected();
    return;
  }

  if (currentPage === "dashboard") {
    return renderDashboard();
  }

  if (currentPage === "profile") {
    return renderDataPage(
      "/me",
      "Player Profile",
      pages.profile.subtitle
    );
  }

  if (currentPage === "crew") {
    return renderDataPage(
      "/crew",
      "Crew",
      pages.crew.subtitle
    );
  }

  if (currentPage === "mews") {
    return renderMews();
  }

  if (currentPage === "tools") {
    try {
      const data = await loadRoute("/city");

      setConnection(true, "Connected");

      app.innerHTML = pageShell(
        "Tools",
        pages.tools.subtitle,
        `
          <div class="notice">
            City information from the public API.
          </div>

          <div class="section-head">
            <div>
              <h2>City Status</h2>
              <p>Original data from /v1/city</p>
            </div>
          </div>

          ${jsonBlock(data)}
        `
      );
    } catch (error) {
      renderError(error);
    }

    return;
  }

  if (currentPage === "settings") {
    return renderSettings();
  }
}

document.addEventListener("click", event => {
  const button = event.target.closest("[data-page]");

  if (!button) return;

  if (button.closest("#navigation")) {
    document.querySelectorAll(".nav-item").forEach(item => {
      item.classList.toggle("active", item === button);
    });
  }

  showPage(button.dataset.page);
});

document.querySelector("[data-home]")?.addEventListener(
  "click",
  event => {
    event.preventDefault();
    showPage("dashboard");
  }
);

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

    setConnection(false, "Not connected");

    toast("API connection disconnected.");

    showPage("settings");
  }
});

app.addEventListener("submit", event => {
  if (event.target.id !== "api-form") return;

  event.preventDefault();

  const input = document.getElementById("api-key");

  if (input) {
    connectKey(input.value);
  }
});

setConnection(
  hasKey(),
  hasKey() ? "Connected" : "Not connected"
);

showPage("dashboard");
