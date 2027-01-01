const API_BASE = 'https://api.meowstreets.com/v1';
const GAME_URL = 'https://meowstreets.com/';

const app = document.getElementById('app');

const pages = {
  dashboard: 'Dashboard',
  profile: 'Player Profile',
  crew: 'Crew',
  mews: 'Mews',
  city: 'City',
  settings: 'Settings',
  play: 'Play MeowStreets'
};

let currentPage = 'dashboard';
let cached = {};
let toastTimer;

const keyStore = {
  get: () => sessionStorage.getItem('meowstreets_api_key') || '',
  set: v => sessionStorage.setItem('meowstreets_api_key', v),
  clear: () => sessionStorage.removeItem('meowstreets_api_key')
};

const esc = v => String(v ?? '—').replace(/[&<>"']/g, c => ({
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;'
}[c]));

const fmt = v =>
  typeof v === 'number' ? v.toLocaleString('en-US') : esc(v);

function toast(s) {
  const e = document.getElementById('toast');
  e.textContent = s;
  e.classList.add('show');

  clearTimeout(toastTimer);

  toastTimer = setTimeout(
    () => e.classList.remove('show'),
    2600
  );
}

function clock() {
  const d = new Date();

  document.getElementById('clock').textContent =
    d.toLocaleTimeString('en-GB');

  document.getElementById('date').textContent =
    d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short'
    }).toUpperCase();
}

clock();
setInterval(clock, 1000);

async function api(route) {
  if (!keyStore.get()) {
    throw Error('Connect your API key in Settings first.');
  }

  const r = await fetch(API_BASE + route, {
    headers: {
      Authorization: `Bearer ${keyStore.get()}`,
      Accept: 'application/json'
    }
  });

  if (r.status === 304) {
    return cached[route] ?? null;
  }

  let j;

  try {
    j = await r.json();
  } catch {
    throw Error(`Unexpected API response (${r.status}).`);
  }

  if (!r.ok || j.ok === false) {
    throw Error(
      `${j.error?.code || r.status}: ${
        j.error?.message || 'API request failed.'
      }`
    );
  }

  cached[route] = j.data ?? j;

  return cached[route];
}

function setPlayer(d) {
  const name =
    d?.name ||
    d?.cat?.name ||
    'MEOWSTREET PDA';

  const level =
    d?.level ??
    d?.cat?.level;

  document.getElementById('player-name').innerHTML =
    `${esc(name)} <i class="online-dot"></i>`;

  document.getElementById('player-subtitle').textContent =
    `${d?.id ? `[${d.id}] · ` : ''}Level ${level ?? '—'}`;

  document.getElementById('cash-value').textContent =
    `▣ ${d?.cash != null ? '$' + fmt(d.cash) : '—'}`;
}

function panel(title, body, extra = '') {
  return `
    <section class="panel ${extra}">
      <h2>${title}</h2>
      ${body}
    </section>
  `;
}

function bar(name, obj, color) {
  obj = obj && typeof obj === 'object'
    ? obj
    : { current: obj };

  const now = Number(
    obj.current ??
    obj.now ??
    obj.value
  );

  const max = Number(
    obj.max ??
    obj.maximum
  );

  if (!Number.isFinite(now)) {
    return '';
  }

  const pct =
    Number.isFinite(max) && max > 0
      ? Math.max(0, Math.min(100, now / max * 100))
      : 100;

  const label =
    name[0].toUpperCase() + name.slice(1);

  const full = obj.full_at
    ? `Full at ${new Date(Number(obj.full_at)).toLocaleTimeString(
        'en-GB',
        { hour: '2-digit', minute: '2-digit' }
      )} LT`
    : '';

  return `
    <div class="bar-row">
      <span>${label}</span>

      <div class="bar-main">
        <div class="bar-track">
          <div class="bar-fill ${color}" style="width:${pct}%">
            ${fmt(now)}${Number.isFinite(max) ? '/' + fmt(max) : ''}
          </div>
        </div>

        ${full ? `<div class="bar-full">${full}</div>` : ''}
      </div>

      <span class="bar-note">▢</span>
    </div>
  `;
}

function raw(title, d) {
  return `
    <details class="panel collapsible">
      <summary>${title}</summary>
      <pre class="raw">${esc(JSON.stringify(d, null, 2))}</pre>
    </details>
  `;
}

function renderDashboard(d) {
  setPlayer(d);

  const bars = d?.bars || {};

  const barHtml = [
    ['energy', 'green'],
    ['nerve', 'red'],
    ['happiness', 'yellow'],
    ['health', 'blue']
  ]
    .map(([n, c]) =>
      bars[n] != null ? bar(n, bars[n], c) : ''
    )
    .join('');

  const status =
    d?.status?.name ||
    d?.status ||
    'Unknown';

  const cooldowns =
    Array.isArray(d?.cooldowns)
      ? d.cooldowns
      : [];

  const events =
    d?.unread_events ??
    d?.events_unread ??
    0;

  const messages =
    d?.unread_mews ??
    d?.unread_messages ??
    d?.mews_unread ??
    0;

  const basic = [
    ['Cash', d?.cash != null ? '$' + fmt(d.cash) : null],
    ['Bank', d?.bank != null ? '$' + fmt(d.bank) : null],
    ['Battle Stats', d?.battle_stats != null ? fmt(d.battle_stats) : null],
    ['Level', d?.level],
    ['XP', d?.xp]
  ].filter(x => x[1] != null);

  const cooldownHtml = cooldowns.length
    ? cooldowns.map(x => `
        <div class="cooldown-line">
          <span class="symbol">${esc(x.icon || '⏳')}</span>
          <span>
            ${esc(x.name || x.label || 'Cooldown')}
            ·
            ${
              x.full_at
                ? new Date(Number(x.full_at)).toLocaleString()
                : esc(x.remaining || '')
            }
          </span>
        </div>
      `).join('')
    : '<div class="muted">No cooldown data returned.</div>';

  app.innerHTML = `
    ${panel(
      'STATUS',
      `
        <div class="status-line">
          Status: ${esc(status)}
          <i class="status-dot"></i>
        </div>
      `,
      'status-panel'
    )}

    ${panel(
      'TRAVEL',
      `
        <div class="travel-actions">
          <a href="${GAME_URL}" target="_blank" rel="noopener">
            ✈<br>TRAVEL AGENCY
          </a>

          <button aria-label="Open game" data-action="play">
            📦
          </button>
        </div>
      `
    )}

    ${panel(
      'BARS',
      barHtml ||
      '<div class="muted">No resource bars were returned by the API.</div>'
    )}

    ${panel('COOLDOWNS', cooldownHtml)}

    <details class="panel collapsible" open>
      <summary>EVENTS ↗</summary>
      <div class="empty-message">
        ${
          Number(events) === 0
            ? 'No unread events'
            : `${fmt(events)} unread events`
        }
      </div>
    </details>

    <details class="panel collapsible" open>
      <summary>MESSAGES ↗</summary>
      <div class="empty-message">
        ${
          Number(messages) === 0
            ? 'No unread messages'
            : 'Unread Mews available'
        }
      </div>
    </details>

    <details class="panel collapsible" open>
      <summary>BASIC INFO ▢</summary>

      <div class="basic-line">
        ${
          basic.length
            ? basic.map(([k, v]) =>
                `${esc(k)}: ${esc(v)}`
              ).join('<br>')
            : 'Connect a Self-level API key to view your cat information.'
        }
      </div>
    </details>

    ${panel(
      'MISC',
      `
        <div class="misc-line">
          🐾 Your MeowStreets companion dashboard is connected to read-only game data.
        </div>
      `
    )}

    ${panel(
      'NETWORTH',
      `
        <div class="cash">
          ${
            d?.networth != null
              ? '$' + fmt(d.networth)
              : 'Not provided by API'
          }
        </div>
      `
    )}

    ${raw('RAW API DATA', d)}
  `;
}

function pageHeader(title, body) {
  app.innerHTML = `
    <h1 class="page-title">${title}</h1>
    ${body}
  `;
}

async function showPage(p) {
  currentPage = pages[p] ? p : 'dashboard';

  document.querySelectorAll('[data-page]').forEach(b => {
    b.classList.toggle(
      'active',
      b.dataset.page === currentPage
    );
  });

  if (p === 'play') {
    pageHeader(
      'Play MeowStreets',
      `
        <section class="panel">
          <p>
            The game runs on MeowStreets itself.
            If it allows embedding in this browser,
            it will appear below. Otherwise use the launch link.
          </p>

          <iframe
            class="play-frame"
            src="${GAME_URL}"
            title="MeowStreets game"
            allow="fullscreen">
          </iframe>

          <p class="play-fallback">
            <a class="btn"
               href="${GAME_URL}"
               target="_blank"
               rel="noopener">
              Open MeowStreets in a new tab ↗
            </a>
          </p>
        </section>
      `
    );

    return;
  }

  if (p === 'settings') {
    settings();
    return;
  }

  if (!keyStore.get()) {
    pageHeader(
      pages[p],
      `
        <section class="panel">
          <h2>API connection required</h2>

          <p class="muted">
            Connect a MeowStreets API key to load live game data.
          </p>

          <button class="btn" data-page="settings">
            Open Settings
          </button>
        </section>
      `
    );

    return;
  }

  app.innerHTML = `
    <section class="panel">
      Loading data…
    </section>
  `;

  try {
    if (p === 'dashboard') {
      const d = await api('/me');
      renderDashboard(d);
      return;
    }

    const route = {
      profile: '/me',
      crew: '/crew',
      mews: '/me/mews',
      city: '/city'
    }[p];

    const d = await api(route);

    setPlayer(
      d?.owner ||
      d?.cat ||
      d
    );

    pageHeader(
      pages[p],
      `
        <section class="panel">
          <pre class="raw">${esc(JSON.stringify(d, null, 2))}</pre>
        </section>
      `
    );

  } catch (e) {
    pageHeader(
      pages[p],
      `
        <section class="panel">
          <h2>Could not load data</h2>

          <p>${esc(e.message)}</p>

          <button class="btn" data-page="settings">
            Check API Settings
          </button>
        </section>
      `
    );
  }
}

function settings() {
  const connected = !!keyStore.get();

  pageHeader(
    'Settings',
    `
      <section class="panel">
        <h2>MeowStreets API</h2>

        <p class="muted">
          Use a read-only API key.
          It is stored in this browser session only.
        </p>

        <form id="key-form">
          <div class="field">
            <label for="api-key">API key</label>

            <input
              id="api-key"
              type="password"
              autocomplete="off"
              placeholder="ms…"
              ${connected ? 'disabled' : ''}
            >
          </div>

          ${
            connected
              ? '<button class="btn" type="button" data-action="disconnect">Disconnect</button>'
              : '<button class="btn" type="submit">Connect & verify</button>'
          }
        </form>

        <p class="muted">
          API endpoint: ${API_BASE}
        </p>

        <p>
          <a
            href="https://meowstreets.com/api-docs/"
            target="_blank"
            rel="noopener">
            Official API documentation ↗
          </a>
        </p>

        <p class="muted">
          Never enter your game password here.
          The API key only reads data; it cannot play the game
          or change your account.
        </p>
      </section>
    `
  );
}

document.getElementById('quick-nav').addEventListener('click', e => {
  const b = e.target.closest('[data-page]');

  if (b) {
    showPage(b.dataset.page);
  }
});

document.getElementById('menu-toggle').addEventListener('click', () => {
  document.getElementById('quick-nav').classList.toggle('open');
});

document.getElementById('main-content').addEventListener('click', e => {
  const b = e.target.closest('[data-page],[data-action]');

  if (!b) return;

  if (b.dataset.page) {
    showPage(b.dataset.page);
  }

  if (b.dataset.action === 'play') {
    showPage('play');
  }

  if (b.dataset.action === 'disconnect') {
    keyStore.clear();
    cached = {};

    toast('API key disconnected.');

    settings();
  }
});

app.addEventListener('submit', async e => {
  if (e.target.id !== 'key-form') return;

  e.preventDefault();

  const k = document.getElementById('api-key').value.trim();

  if (!k) {
    return toast('Enter your API key.');
  }

  keyStore.set(k);

  try {
    const d = await api('/key');

    setPlayer(d.owner || d);

    toast('API key verified.');

    settings();

  } catch (err) {
    keyStore.clear();

    toast(err.message);

    settings();
  }
});

showPage('dashboard');
