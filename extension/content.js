(() => {
  if (window.top !== window.self) return; // Don't inject inside nested iframes

  const STORAGE_KEYS = {
    AUTH: 'at_auth',
    APPS: 'at_apps',
    PORTALS: 'at_portals',
    PROFILE_LINKS: 'at_profile_links',
    WIDGET: 'at_widget',
  };

  // ---------- Auth Bridge Listener (only on ApplyTrack live origins) ----------
  if (APPLYTRACK_CONFIG.AUTH_ORIGINS.includes(window.location.origin)) {
    window.addEventListener('message', (event) => {
      if (event.source !== window || event.origin !== window.location.origin) return;
      if (event.data?.source === 'applytrack-web' && event.data?.type === 'APPLYTRACK_EXT_AUTH') {
        chrome.runtime.sendMessage({ type: 'SET_AUTH', payload: event.data.payload });
      }
    });
  }

  // ---------- Company Normalization & Duplicate Matching ----------
  const SUFFIXES = [
    'private limited', 'pvt ltd', 'pvt limited', 'limited', 'ltd',
    'incorporated', 'inc', 'llc', 'llp', 'corp', 'corporation',
    'technologies', 'technology', 'tech', 'solutions', 'systems',
    'services', 'labs', 'india', 'software', 'consulting',
  ];
  const ALIASES = {
    'tata consultancy services': 'tcs',
    'tcs digital': 'tcs',
    'tcs ninja': 'tcs',
    'tcs prime': 'tcs',
    'international business machines': 'ibm',
    'google india': 'google',
    'microsoft india': 'microsoft',
    'amazon india': 'amazon',
    'flipkart internet': 'flipkart',
  };
  const ROLE_STOPWORDS = new Set(['the', 'a', 'an', 'and', 'for', 'of', 'in', 'at', 'to', 'role', 'job']);

  function normalizeCompany(name) {
    const cleaned = String(name || '')
      .toLowerCase()
      .replace(/&/g, ' and ')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    if (!cleaned) return '';
    if (ALIASES[cleaned]) return ALIASES[cleaned];
    let res = cleaned;
    let changed = true;
    while (changed) {
      changed = false;
      for (const s of SUFFIXES) {
        if (res.endsWith(' ' + s)) {
          res = res.slice(0, -(s.length + 1)).trim();
          changed = true;
        }
      }
    }
    return ALIASES[res] || res || cleaned;
  }

  function roleTokens(role) {
    return new Set(
      String(role || '')
        .toLowerCase()
        .replace(/\bsde\b/g, 'software development engineer')
        .replace(/\bswe\b/g, 'software engineer')
        .replace(/\bfe\b/g, 'frontend')
        .replace(/\bbe\b/g, 'backend')
        .replace(/full[\s-]?stack/g, 'fullstack')
        .replace(/front[\s-]?end/g, 'frontend')
        .replace(/back[\s-]?end/g, 'backend')
        .replace(/[^a-z0-9\s]/g, ' ')
        .split(/\s+/)
        .filter((t) => t.length > 1 && !ROLE_STOPWORDS.has(t))
    );
  }

  function rolesSimilar(a, b) {
    const ta = roleTokens(a);
    const tb = roleTokens(b);
    if (!ta.size || !tb.size) return false;
    let overlap = 0;
    for (const t of ta) if (tb.has(t)) overlap++;
    const union = new Set([...ta, ...tb]).size;
    return overlap / union >= 0.55 || (overlap >= 2 && overlap / Math.min(ta.size, tb.size) >= 0.75);
  }

  function detectPortalFromUrl(urlStr) {
    const host = String(urlStr || '').toLowerCase();
    for (const p of APPLYTRACK_CONFIG.PORTAL_DOMAINS) {
      if (host.includes(p.match)) return p.name;
    }
    return 'Direct Career Site';
  }

  function isAggregatorPortal(portalName) {
    return ['Hiredoor', 'CareerLift', 'FreshersHunt', 'Internshala', 'Unstop', 'Wellfound', 'LinkedIn', 'Naukri'].includes(portalName);
  }

  function offsetDateISO(daysAgo) {
    const d = new Date();
    d.setDate(d.getDate() - daysAgo);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }

  function todayISO() {
    return offsetDateISO(0);
  }

  function nowHHMM() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function fmtDate(str) {
    if (!str) return '';
    const [y, m, d] = str.split('-').map(Number);
    if (!y || !m || !d) return str;
    return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }

  function fmtDayGroupLabel(dateStr) {
    const today = offsetDateISO(0);
    const yesterday = offsetDateISO(1);
    const twoDaysAgo = offsetDateISO(2);
    const short = fmtDate(dateStr);
    if (dateStr === today) return `Today · ${short}`;
    if (dateStr === yesterday) return `Yesterday · ${short}`;
    if (dateStr === twoDaysAgo) return `2 days ago · ${short}`;
    return short;
  }

  function fmtHoverTimestamp(app) {
    const dateLabel = fmtDate(app.appliedDate);
    let timeStr = app.appliedTime;
    if (!timeStr) {
      const fallbackIso = app.history?.[0]?.date || app.updatedAt;
      if (fallbackIso) {
        const parsed = new Date(fallbackIso);
        if (!Number.isNaN(parsed.getTime())) {
          timeStr = `${String(parsed.getHours()).padStart(2, '0')}:${String(parsed.getMinutes()).padStart(2, '0')}`;
        }
      }
    }
    if (!timeStr) return dateLabel;
    const [hh, mm] = String(timeStr).split(':').map(Number);
    if (Number.isNaN(hh) || Number.isNaN(mm)) return dateLabel;
    const formattedTime = new Date(2000, 0, 1, hh, mm).toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    });
    return `${dateLabel} · ${formattedTime}`;
  }

  function esc(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  // ---------- Widget State ----------
  const DEFAULT_SEARCH_W = 328;
  const DEFAULT_SEARCH_H = 380;
  const MIN_SEARCH_W = 268;
  const MIN_SEARCH_H = 240;

  let state = {
    auth: null,
    apps: [],
    portals: [...APPLYTRACK_CONFIG.DEFAULT_PORTALS],
    profileLinks: { ...APPLYTRACK_CONFIG.DEFAULT_PROFILE_LINKS },
    copiedKey: null,
    widget: {
      enabled: true,
      open: false,
      x: null,
      y: 18,
      width: DEFAULT_SEARCH_W,
      height: DEFAULT_SEARCH_H,
    },
    mode: 'search', // 'search' | 'add'
    search: '',
    toast: null,
    syncing: false,
    saving: false,
    deletingId: null,
    formCompany: '',
    formRole: '',
    formPortal: detectPortalFromUrl(window.location.href),
    formJobType: 'internship',
    formWorkMode: 'remote',
    formUrl: window.location.href,
  };

  // Create Shadow DOM host
  const host = document.createElement('div');
  host.id = 'applytrack-floating-host';
  host.style.cssText = 'position:fixed;z-index:2147483647;top:0;left:0;width:0;height:0;pointer-events:none;';
  document.documentElement.appendChild(host);
  const shadow = host.attachShadow({ mode: 'open' });

  const styleEl = document.createElement('style');
  styleEl.textContent = `
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif; }
    .at-root {
      position: fixed;
      pointer-events: auto;
      z-index: 2147483647;
      user-select: none;
    }
    .at-pill {
      display: flex;
      align-items: center;
      gap: 6px;
      padding: 7px 12px;
      border-radius: 999px;
      background: #0f766e;
      color: #ffffff;
      border: 1px solid rgba(255,255,255,0.22);
      box-shadow: 0 6px 20px rgba(15, 23, 42, 0.25);
      cursor: grab;
      font-size: 12.5px;
      font-weight: 700;
      letter-spacing: -0.01em;
      transition: transform 0.12s ease, background 0.12s ease;
    }
    .at-pill:hover { background: #0d625b; transform: translateY(-1px); }
    .at-pill:active { cursor: grabbing; }
    .at-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #5eead4;
    }
    .at-dot.off { background: #fca5a5; }
    .at-card {
      position: relative;
      display: flex;
      flex-direction: column;
      background: #ffffff;
      color: #111827;
      border: 1px solid #d8dee6;
      border-radius: 12px;
      box-shadow: 0 16px 40px rgba(15, 23, 42, 0.24);
      overflow: hidden;
      font-size: 13px;
      line-height: 1.4;
    }
    .at-card.add-mode {
      width: 320px;
    }
    .at-header {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 9px 11px;
      background: #0f766e;
      color: #ffffff;
      cursor: grab;
    }
    .at-header:active { cursor: grabbing; }
    .at-title { display: flex; align-items: center; gap: 6px; font-weight: 700; font-size: 13px; }
    .at-hbtns { display: flex; align-items: center; gap: 3px; }
    .at-hbtn {
      border: none;
      background: rgba(255,255,255,0.16);
      color: #fff;
      width: 24px;
      height: 24px;
      border-radius: 6px;
      cursor: pointer;
      display: grid;
      place-items: center;
      font-size: 13px;
      padding: 0;
    }
    .at-hbtn:hover { background: rgba(255,255,255,0.28); }
    .at-body {
      flex: 1;
      min-height: 0;
      padding: 10px 10px 8px;
      display: flex;
      flex-direction: column;
      gap: 8px;
      user-select: text;
      overflow: hidden;
    }
    .at-body.scrollable {
      overflow-y: auto;
    }
    .at-search-wrap {
      position: relative;
      flex-shrink: 0;
    }
    .at-search-clear {
      position: absolute;
      right: 6px;
      top: 50%;
      transform: translateY(-50%);
      border: none;
      background: transparent;
      color: #6b7280;
      width: 22px;
      height: 22px;
      border-radius: 50%;
      cursor: pointer;
      display: grid;
      place-items: center;
      font-size: 14px;
      padding: 0;
    }
    .at-search-clear:hover { background: #e5e7eb; color: #111827; }
    .at-input, .at-select {
      width: 100%;
      padding: 7px 10px;
      border: 1px solid #cbd2dc;
      border-radius: 7px;
      font-size: 12.5px;
      color: #111827;
      background: #fff;
      outline: none;
    }
    .at-input.has-clear { padding-right: 30px; }
    .at-input:focus, .at-select:focus {
      border-color: #0f766e;
      box-shadow: 0 0 0 2px rgba(15, 118, 110, 0.16);
    }
    .at-row { display: flex; gap: 6px; flex-shrink: 0; }
    .at-btn {
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 5px;
      padding: 7px 11px;
      border-radius: 7px;
      border: 1px solid transparent;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
    }
    .at-btn-primary { background: #0f766e; color: #fff; }
    .at-btn-primary:hover { background: #0d625b; }
    .at-btn-primary:disabled { opacity: 0.6; cursor: not-allowed; }
    .at-btn-sec { background: #f3f5f8; color: #1f2937; border-color: #d8dee6; }
    .at-btn-sec:hover { background: #e8ecf1; }
    .at-list {
      flex: 1;
      min-height: 0;
      display: flex;
      flex-direction: column;
      gap: 5px;
      overflow-y: auto;
      padding-right: 3px;
    }
    /* Slim, modern scrollbar */
    .at-list::-webkit-scrollbar,
    .at-body::-webkit-scrollbar {
      width: 5px;
    }
    .at-list::-webkit-scrollbar-track,
    .at-body::-webkit-scrollbar-track {
      background: transparent;
    }
    .at-list::-webkit-scrollbar-thumb,
    .at-body::-webkit-scrollbar-thumb {
      background: #cbd2dc;
      border-radius: 999px;
    }
    .at-list::-webkit-scrollbar-thumb:hover,
    .at-body::-webkit-scrollbar-thumb:hover {
      background: #94a3b8;
    }
    .at-day-header {
      font-size: 10.5px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: #6b7280;
      padding: 4px 2px 1px;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
    .at-item {
      position: relative;
      padding: 7px 9px;
      border: 1px solid #e5e9ef;
      border-radius: 8px;
      background: #f9fafb;
      transition: border-color 0.12s ease, background 0.12s ease;
    }
    .at-item:hover {
      border-color: #cbd2dc;
      background: #f3f6f9;
    }
    .at-item-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
      font-weight: 600;
      font-size: 12.5px;
      color: #111827;
    }
    .at-item-name {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      min-width: 0;
    }
    .at-item-right {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }
    .at-item-sub {
      font-size: 11px;
      color: #6b7280;
      margin-top: 2px;
      display: flex;
      align-items: center;
      gap: 4px;
      flex-wrap: wrap;
    }
    .at-date-hover {
      border-bottom: 1px dashed transparent;
      cursor: default;
    }
    .at-date-hover:hover {
      color: #111827;
      border-bottom-color: #94a3b8;
    }
    .at-badge {
      font-size: 10px;
      font-weight: 600;
      padding: 1px 6px;
      border-radius: 999px;
      background: #eaf2ff;
      color: #1d4ed8;
      text-transform: capitalize;
    }
    .at-del-btn {
      border: none;
      background: transparent;
      color: #9ca3af;
      width: 18px;
      height: 18px;
      border-radius: 4px;
      cursor: pointer;
      display: grid;
      place-items: center;
      font-size: 13px;
      line-height: 1;
      padding: 0;
      opacity: 0;
      transition: opacity 0.12s ease, background 0.12s ease, color 0.12s ease;
    }
    .at-item:hover .at-del-btn,
    .at-del-btn:focus {
      opacity: 1;
    }
    .at-del-btn:hover {
      background: #fdecec;
      color: #b91c1c;
    }
    .at-alert {
      padding: 7px 9px;
      border-radius: 7px;
      font-size: 11.5px;
      font-weight: 600;
      flex-shrink: 0;
    }
    .at-alert-dup { background: #fdecec; color: #b91c1c; border: 1px solid #f7c7c7; }
    .at-alert-info { background: #eaf2ff; color: #1d4ed8; border: 1px solid #c7ddff; }
    .at-alert-ok { background: #e8f8ee; color: #15803d; border: 1px solid #b8e8ca; }
    .at-label { font-size: 11px; font-weight: 600; color: #4b5563; display: block; margin-bottom: 3px; }
    .at-muted { font-size: 11.5px; color: #6b7280; text-align: center; padding: 10px 6px; }
    .at-footer {
      flex-shrink: 0;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 6px 14px 6px 10px;
      border-top: 1px solid #e5e9ef;
      background: #f9fafb;
      font-size: 11px;
      color: #6b7280;
    }
    .at-footer-right {
      display: flex;
      align-items: center;
      gap: 7px;
      flex-shrink: 0;
    }
    .at-copy-group {
      display: inline-flex;
      align-items: center;
      gap: 3px;
    }
    .at-copy-btn {
      width: 22px;
      height: 22px;
      border-radius: 5px;
      border: 1px solid transparent;
      background: transparent;
      color: #4b5563;
      cursor: pointer;
      display: grid;
      place-items: center;
      padding: 0;
      transition: background 0.12s ease, color 0.12s ease, border-color 0.12s ease;
    }
    .at-copy-btn:hover {
      background: #e6f6f4;
      border-color: #b4e6df;
      color: #0f766e;
    }
    .at-copy-btn.copied {
      background: #e8f8ee;
      border-color: #b8e8ca;
      color: #15803d;
    }
    .at-copy-btn:disabled {
      opacity: 0.35;
      cursor: not-allowed;
    }
    .at-link { border: none; background: transparent; color: #0f766e; font-weight: 600; cursor: pointer; font-size: 11px; padding: 0; }
    .at-link:hover { text-decoration: underline; }
    .at-toast {
      flex-shrink: 0;
      background: #111827;
      color: #fff;
      font-size: 11.5px;
      padding: 5px 9px;
      border-radius: 6px;
      text-align: center;
    }
    .at-resize-handle {
      position: absolute;
      right: 1px;
      bottom: 1px;
      width: 14px;
      height: 14px;
      cursor: nwse-resize;
      display: grid;
      place-items: center;
      z-index: 5;
      color: #94a3b8;
    }
    .at-resize-handle:hover {
      color: #0f766e;
    }
  `;
  shadow.appendChild(styleEl);

  const root = document.createElement('div');
  root.className = 'at-root';
  shadow.appendChild(root);

  function clampSize(w, h) {
    const maxW = Math.max(MIN_SEARCH_W, Math.min(540, window.innerWidth - 20));
    const maxH = Math.max(MIN_SEARCH_H, Math.min(680, window.innerHeight - 24));
    return {
      width: Math.round(Math.min(maxW, Math.max(MIN_SEARCH_W, w || DEFAULT_SEARCH_W))),
      height: Math.round(Math.min(maxH, Math.max(MIN_SEARCH_H, h || DEFAULT_SEARCH_H))),
    };
  }

  function clampPosition(x, y) {
    const sz = clampSize(state.widget.width, state.widget.height);
    const w = state.widget.open ? (state.mode === 'add' ? 324 : sz.width + 4) : 88;
    const h = state.widget.open ? (state.mode === 'add' ? 280 : Math.min(sz.height, 260)) : 38;
    const maxX = Math.max(8, window.innerWidth - w - 8);
    const maxY = Math.max(8, window.innerHeight - h - 8);
    return {
      x: Math.min(maxX, Math.max(8, x)),
      y: Math.min(maxY, Math.max(8, y)),
    };
  }

  function applyPosition() {
    const w = state.widget;
    const sz = clampSize(w.width, w.height);
    const cardW = state.mode === 'add' ? 320 : sz.width;
    const rawX = w.x === null || w.x === undefined ? window.innerWidth - (w.open ? cardW + 16 : 96) : w.x;
    const rawY = w.y === null || w.y === undefined ? 18 : w.y;
    const pos = clampPosition(rawX, rawY);
    root.style.left = `${pos.x}px`;
    root.style.top = `${pos.y}px`;
  }

  function saveWidgetState(patch) {
    state.widget = { ...state.widget, ...patch };
    chrome.storage.local.set({ [STORAGE_KEYS.WIDGET]: state.widget });
    render();
  }

  function showToast(msg) {
    state.toast = msg;
    render();
    setTimeout(() => {
      if (state.toast === msg) {
        state.toast = null;
        render();
      }
    }, 2200);
  }

  function attachDrag(el, isPill) {
    el.addEventListener('pointerdown', (e) => {
      if (e.target.closest('button')) return;
      const startX = e.clientX;
      const startY = e.clientY;
      const rect = root.getBoundingClientRect();
      let moved = false;

      const onMove = (ev) => {
        const dx = ev.clientX - startX;
        const dy = ev.clientY - startY;
        if (Math.abs(dx) > 4 || Math.abs(dy) > 4) moved = true;
        if (moved) {
          const pos = clampPosition(rect.left + dx, rect.top + dy);
          root.style.left = `${pos.x}px`;
          root.style.top = `${pos.y}px`;
        }
      };

      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        if (moved) {
          const finalRect = root.getBoundingClientRect();
          saveWidgetState({ x: Math.round(finalRect.left), y: Math.round(finalRect.top) });
        } else if (isPill) {
          saveWidgetState({ open: true });
        }
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  }

  function attachResize(handleEl, cardEl) {
    if (!handleEl || !cardEl) return;
    handleEl.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      const startX = e.clientX;
      const startY = e.clientY;
      const startRect = cardEl.getBoundingClientRect();

      const onMove = (ev) => {
        const sz = clampSize(startRect.width + (ev.clientX - startX), startRect.height + (ev.clientY - startY));
        cardEl.style.width = `${sz.width}px`;
        cardEl.style.height = `${sz.height}px`;
      };

      const onUp = (ev) => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        const sz = clampSize(startRect.width + (ev.clientX - startX), startRect.height + (ev.clientY - startY));
        saveWidgetState({ width: sz.width, height: sz.height });
      };

      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    });
  }

  function sortApps(list) {
    return list.slice().sort((a, b) => {
      return (
        String(b.appliedDate || '').localeCompare(String(a.appliedDate || '')) ||
        String(a.companyName || '').localeCompare(String(b.companyName || ''), undefined, { sensitivity: 'base' }) ||
        String(a.role || '').localeCompare(String(b.role || ''), undefined, { sensitivity: 'base' })
      );
    });
  }

  function getLast3DaysApps() {
    const allowedDates = new Set([offsetDateISO(0), offsetDateISO(1), offsetDateISO(2)]);
    return sortApps(state.apps.filter((a) => allowedDates.has(a.appliedDate)));
  }

  function getSearchMatches(q) {
    const trimmed = String(q || '').trim().toLowerCase();
    const norm = normalizeCompany(trimmed);
    return sortApps(
      state.apps.filter((a) => {
        const hay = `${a.companyName} ${a.companyKey} ${a.role} ${a.sourcePortal} ${a.notes || ''}`.toLowerCase();
        return hay.includes(trimmed) || (norm.length >= 2 && (a.companyKey || '').includes(norm));
      })
    );
  }

  function getFormDuplicates() {
    const key = normalizeCompany(state.formCompany);
    if (!key || key.length < 2) return { exact: [], sameCompany: [] };
    const same = state.apps.filter((a) => (a.companyKey || normalizeCompany(a.companyName)) === key);
    const exact = [];
    const sameCompany = [];
    for (const a of same) {
      if (state.formRole.trim() && rolesSimilar(state.formRole, a.role)) exact.push(a);
      else sameCompany.push(a);
    }
    return { exact, sameCompany };
  }

  function renderAppCardHtml(a) {
    const hoverText = esc(`Applied: ${fmtHoverTimestamp(a)}`);
    const isDeleting = state.deletingId === a.id;
    return `
      <div class="at-item">
        <div class="at-item-top">
          <span class="at-item-name" title="${esc(a.companyName)}">${esc(a.companyName)}</span>
          <div class="at-item-right">
            <span class="at-badge">${esc(a.status)}</span>
            <button
              type="button"
              class="at-del-btn"
              data-del-id="${esc(a.id)}"
              data-del-name="${esc(a.companyName)}"
              title="Delete application"
              ${isDeleting ? 'disabled' : ''}
            >${isDeleting ? '…' : '×'}</button>
          </div>
        </div>
        <div class="at-item-sub">
          <span>${esc(a.role)}</span>
          <span>·</span>
          <span>${esc(a.sourcePortal)}</span>
          <span>·</span>
          <span class="at-date-hover" title="${hoverText}">${esc(fmtDate(a.appliedDate))}</span>
        </div>
      </div>`;
  }

  function render() {
    if (!state.widget.enabled) {
      root.innerHTML = '';
      return;
    }

    applyPosition();

    if (!state.widget.open) {
      const dotClass = state.auth ? 'at-dot' : 'at-dot off';
      root.innerHTML = `
        <div class="at-pill" id="at-pill" title="ApplyTrack — click to open or drag (Alt+A)">
          <span class="${dotClass}"></span>
          <span>AT</span>
        </div>
      `;
      attachDrag(shadow.getElementById('at-pill'), true);
      return;
    }

    const signedIn = Boolean(state.auth && state.auth.uid);
    const sz = clampSize(state.widget.width, state.widget.height);
    const isSearchCard = signedIn && state.mode === 'search';
    const cardStyle = isSearchCard ? `width:${sz.width}px;height:${sz.height}px;` : '';
    const cardClass = state.mode === 'add' ? 'at-card add-mode' : 'at-card';

    let bodyHtml = '';

    if (!signedIn) {
      bodyHtml = `
        <div class="at-muted">
          Connect your Google account once to check duplicates &amp; save straight to your ApplyTrack cloud database.
        </div>
        <button class="at-btn at-btn-primary" id="at-connect-btn" style="width:100%">
          Sign in with Google
        </button>
      `;
    } else if (state.mode === 'search') {
      const q = state.search.trim();
      let listHtml = '';

      if (q) {
        // Searching searches ALL history regardless of date!
        const matches = getSearchMatches(q);
        if (matches.length > 0) {
          listHtml = `
            <div class="at-day-header">
              <span>All-time matches</span>
              <span>${matches.length} found</span>
            </div>
            ${matches.map(renderAppCardHtml).join('')}
          `;
        } else {
          listHtml = `<div class="at-alert at-alert-ok">No record for "${esc(q)}" in your full history — safe to apply!</div>`;
        }
      } else {
        // Default view: only last 3 days (today, yesterday, 2 days ago), grouped by day!
        const recent = getLast3DaysApps();
        if (recent.length > 0) {
          const groups = new Map();
          for (const app of recent) {
            const d = app.appliedDate || todayISO();
            if (!groups.has(d)) groups.set(d, []);
            groups.get(d).push(app);
          }
          listHtml = [...groups.entries()]
            .map(
              ([dateStr, items]) => `
                <div class="at-day-header">
                  <span>${esc(fmtDayGroupLabel(dateStr))}</span>
                  <span>${items.length}</span>
                </div>
                ${items.map(renderAppCardHtml).join('')}
              `
            )
            .join('');
        } else {
          listHtml = `<div class="at-muted">No applications in the last 3 days.<br/>Type a company above to search all history or click Quick Add!</div>`;
        }
      }

      bodyHtml = `
        <div class="at-search-wrap">
          <input
            id="at-search"
            class="at-input ${state.search ? 'has-clear' : ''}"
            type="text"
            placeholder="Search all companies… (Enter to Apply)"
            value="${esc(state.search)}"
          />
          ${
            state.search
              ? `<button type="button" class="at-search-clear" id="at-search-clear" title="Clear search">×</button>`
              : ''
          }
        </div>
        ${
          q
            ? `<button class="at-btn at-btn-primary" id="at-quick-apply" style="width:100%">+ Apply: ${esc(q)}</button>`
            : `<button class="at-btn at-btn-sec" id="at-new-btn" style="width:100%">+ Quick Add Application</button>`
        }
        <div class="at-list">${listHtml}</div>
      `;
    } else {
      const dup = getFormDuplicates();
      let alertHtml = '';
      if (dup.exact.length > 0) {
        const first = dup.exact[0];
        alertHtml = `<div class="at-alert at-alert-dup">⚠ Likely duplicate: ${esc(first.companyName)} — ${esc(first.role)} (${esc(first.sourcePortal)}, ${esc(fmtDate(first.appliedDate))})</div>`;
      } else if (dup.sameCompany.length > 0) {
        alertHtml = `<div class="at-alert at-alert-info">ℹ Already applied here ${dup.sameCompany.length}× (different role)</div>`;
      }

      const portalOpts = state.portals
        .map((p) => `<option value="${esc(p)}" ${state.formPortal === p ? 'selected' : ''}>${esc(p)}</option>`)
        .join('');

      bodyHtml = `
        ${alertHtml}
        <div>
          <label class="at-label">Company *</label>
          <input id="at-f-company" class="at-input" value="${esc(state.formCompany)}" placeholder="e.g. Razorpay" />
        </div>
        <div>
          <label class="at-label">Role *</label>
          <input id="at-f-role" class="at-input" value="${esc(state.formRole)}" placeholder="e.g. SDE Intern" />
        </div>
        <div class="at-row">
          <div style="flex:1">
            <label class="at-label">Portal</label>
            <select id="at-f-portal" class="at-select">${portalOpts}</select>
          </div>
          <div style="flex:1">
            <label class="at-label">Type</label>
            <select id="at-f-type" class="at-select">
              <option value="internship" ${state.formJobType === 'internship' ? 'selected' : ''}>Internship</option>
              <option value="fresher" ${state.formJobType === 'fresher' ? 'selected' : ''}>Fresher</option>
              <option value="ppo" ${state.formJobType === 'ppo' ? 'selected' : ''}>PPO</option>
              <option value="apprenticeship" ${state.formJobType === 'apprenticeship' ? 'selected' : ''}>Apprenticeship</option>
            </select>
          </div>
        </div>
        <div>
          <label class="at-label">Page URL (auto-filled)</label>
          <input id="at-f-url" class="at-input" value="${esc(state.formUrl)}" />
        </div>
        <div class="at-row">
          <button class="at-btn at-btn-sec" id="at-cancel-add" style="flex:1">Back</button>
          <button class="at-btn at-btn-primary" id="at-save-btn" style="flex:2" ${state.saving ? 'disabled' : ''}>
            ${state.saving ? 'Saving…' : dup.exact.length ? 'Save Anyway' : 'Save'}
          </button>
        </div>
      `;
    }

    const resizeGripHtml = isSearchCard
      ? `<div class="at-resize-handle" id="at-resize-handle" title="Drag to resize">
           <svg width="10" height="10" viewBox="0 0 10 10" fill="none">
             <path d="M9 1L1 9M9 5L5 9" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>
           </svg>
         </div>`
      : '';

    const LINK_ICONS = [
      {
        key: 'linkedin',
        label: 'LinkedIn',
        svg: '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M19 3A2 2 0 0 1 21 5V19A2 2 0 0 1 19 21H5A2 2 0 0 1 3 19V5A2 2 0 0 1 5 3H19M18.5 18.5V13.2A3.26 3.26 0 0 0 15.24 9.94C14.39 9.94 13.4 10.46 12.92 11.24V10.13H10.13V18.5H12.92V13.57C12.92 12.8 13.54 12.17 14.31 12.17A1.4 1.4 0 0 1 15.71 13.57V18.5H18.5M6.88 8.56A1.68 1.68 0 0 0 8.56 6.88C8.56 5.95 7.81 5.19 6.88 5.19A1.69 1.69 0 0 0 5.19 6.88C5.19 7.81 5.95 8.56 6.88 8.56M8.27 18.5V10.13H5.5V18.5H8.27Z"/></svg>',
      },
      {
        key: 'github',
        label: 'GitHub',
        svg: '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M12 2A10 10 0 0 0 2 12C2 16.42 4.87 20.17 8.84 21.5C9.34 21.58 9.5 21.27 9.5 21V19.31C6.73 19.91 6.14 17.97 6.14 17.97C5.68 16.81 5.03 16.5 5.03 16.5C4.12 15.88 5.1 15.9 5.1 15.9C6.1 15.97 6.63 16.93 6.63 16.93C7.5 18.45 8.97 18 9.54 17.76C9.63 17.11 9.89 16.67 10.17 16.42C7.95 16.17 5.62 15.31 5.62 11.5C5.62 10.39 6 9.5 6.65 8.79C6.55 8.54 6.2 7.5 6.75 6.15C6.75 6.15 7.59 5.88 9.5 7.17C10.29 6.95 11.15 6.84 12 6.84C12.85 6.84 13.71 6.95 14.5 7.17C16.41 5.88 17.25 6.15 17.25 6.15C17.8 7.5 17.45 8.54 17.35 8.79C18 9.5 18.38 10.39 18.38 11.5C18.38 15.32 16.04 16.16 13.81 16.41C14.17 16.72 14.5 17.33 14.5 18.26V21C14.5 21.27 14.66 21.59 15.17 21.5C19.14 20.16 22 16.42 22 12A10 10 0 0 0 12 2Z"/></svg>',
      },
      {
        key: 'leetcode',
        label: 'LeetCode',
        svg: '<svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor"><path d="M13.483 0a1.374 1.374 0 0 0-.961.438L7.116 6.226l-3.854 4.126a5.266 5.266 0 0 0-1.209 2.104 5.35 5.35 0 0 0-.125.513 5.527 5.527 0 0 0 .062 2.362 5.83 5.83 0 0 0 .349 1.017 5.938 5.938 0 0 0 1.271 1.818l4.277 4.193.039.038c2.248 2.165 5.852 2.133 8.063-.074l2.396-2.392c.54-.54.54-1.414.003-1.955a1.378 1.378 0 0 0-1.951-.003l-2.396 2.392a3.021 3.021 0 0 1-4.205.038l-.02-.019-4.276-4.193c-.652-.64-.972-1.469-.948-2.263a2.68 2.68 0 0 1 .066-.523 2.545 2.545 0 0 1 .619-1.164L9.13 8.114c1.058-1.134 3.204-1.27 4.43-.278l3.501 2.831c.593.48 1.461.387 1.94-.207a1.384 1.384 0 0 0-.207-1.943l-3.5-2.831c-.8-.647-1.766-1.045-2.774-1.202l2.015-2.158A1.384 1.384 0 0 0 13.483 0zm-2.866 12.815a1.38 1.38 0 0 0-1.38 1.382 1.38 1.38 0 0 0 1.38 1.382H20.79a1.38 1.38 0 0 0 1.38-1.382 1.38 1.38 0 0 0-1.38-1.382z"/></svg>',
      },
      {
        key: 'portfolio',
        label: 'Portfolio',
        svg: '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3.6 9h16.8M3.6 15h16.8"/><path d="M12 3a14 14 0 0 0 0 18M12 3a14 14 0 0 1 0 18"/></svg>',
      },
    ];
    const CHECK_SVG = '<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>';
    const copyButtonsHtml = LINK_ICONS.map(({ key, label, svg }) => {
      const url = (state.profileLinks && state.profileLinks[key]) || '';
      const isCopied = state.copiedKey === key;
      return `<button
        type="button"
        class="at-copy-btn ${isCopied ? 'copied' : ''}"
        data-copy-key="${key}"
        data-copy-label="${label}"
        title="${url ? `Copy ${label} URL` : `${label} URL not set`}"
        aria-label="Copy ${label} URL"
        ${url ? '' : 'disabled'}
      >${isCopied ? CHECK_SVG : svg}</button>`;
    }).join('');

    root.innerHTML = `
      <div class="${cardClass}" id="at-card" style="${cardStyle}">
        <div class="at-header" id="at-header">
          <span class="at-title">ApplyTrack</span>
          <div class="at-hbtns">
            ${signedIn ? `<button class="at-hbtn" id="at-sync-btn" title="Sync from cloud">${state.syncing ? '…' : '↻'}</button>` : ''}
            <button class="at-hbtn" id="at-min-btn" title="Collapse (Alt+A)">−</button>
            <button class="at-hbtn" id="at-hide-btn" title="Hide on all tabs">×</button>
          </div>
        </div>
        <div class="at-body ${state.mode === 'add' ? 'scrollable' : ''}">
          ${state.toast ? `<div class="at-toast">${esc(state.toast)}</div>` : ''}
          ${bodyHtml}
        </div>
        <div class="at-footer">
          <div class="at-copy-group" aria-label="Quick copy profile links">
            ${copyButtonsHtml}
          </div>
          <div class="at-footer-right">
            <button class="at-link" id="at-open-app" title="${signedIn ? `${state.apps.length} synced` : 'Open ApplyTrack'}">Open App ↗</button>
            ${signedIn ? `<button class="at-link" id="at-signout">Sign out</button>` : ''}
          </div>
        </div>
        ${resizeGripHtml}
      </div>
    `;

    attachDrag(shadow.getElementById('at-header'), false);
    if (isSearchCard) {
      attachResize(shadow.getElementById('at-resize-handle'), shadow.getElementById('at-card'));
    }

    shadow.getElementById('at-min-btn')?.addEventListener('click', () => saveWidgetState({ open: false }));
    shadow.getElementById('at-hide-btn')?.addEventListener('click', () => saveWidgetState({ enabled: false, open: false }));
    shadow.getElementById('at-open-app')?.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'OPEN_APP_TAB' }));
    shadow.getElementById('at-connect-btn')?.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'OPEN_AUTH_TAB' }));
    shadow.getElementById('at-signout')?.addEventListener('click', () => chrome.runtime.sendMessage({ type: 'SIGN_OUT' }));

    shadow.querySelectorAll('.at-copy-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const key = btn.getAttribute('data-copy-key');
        const label = btn.getAttribute('data-copy-label') || key;
        const url = key && state.profileLinks ? state.profileLinks[key] : '';
        if (!url) return;
        let ok = false;
        try {
          await navigator.clipboard.writeText(url);
          ok = true;
        } catch {
          try {
            const ta = document.createElement('textarea');
            ta.value = url;
            ta.style.cssText = 'position:fixed;opacity:0;top:-9999px;';
            document.body.appendChild(ta);
            ta.select();
            ok = document.execCommand('copy');
            document.body.removeChild(ta);
          } catch {
            ok = false;
          }
        }
        if (ok) {
          state.copiedKey = key;
          showToast(`Copied ${label}!`);
          setTimeout(() => {
            if (state.copiedKey === key) {
              state.copiedKey = null;
              render();
            }
          }, 1500);
        } else {
          showToast(`Could not copy ${label}`);
        }
      });
    });

    shadow.getElementById('at-sync-btn')?.addEventListener('click', () => {
      state.syncing = true;
      render();
      chrome.runtime.sendMessage({ type: 'SYNC_APPS' }, (res) => {
        state.syncing = false;
        showToast(res?.ok ? 'Synced with cloud' : 'Sync failed — try signing in');
      });
    });

    if (signedIn && state.mode === 'search') {
      const searchEl = shadow.getElementById('at-search');
      searchEl?.addEventListener('input', (e) => {
        state.search = e.target.value;
        const caret = e.target.selectionStart;
        render();
        const nextEl = shadow.getElementById('at-search');
        if (nextEl) {
          nextEl.focus();
          nextEl.setSelectionRange(caret, caret);
        }
      });
      searchEl?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && state.search.trim()) {
          e.preventDefault();
          openAddForm(state.search.trim());
        }
      });

      shadow.getElementById('at-search-clear')?.addEventListener('click', () => {
        state.search = '';
        render();
        shadow.getElementById('at-search')?.focus();
      });

      shadow.getElementById('at-quick-apply')?.addEventListener('click', () => openAddForm(state.search.trim()));
      shadow.getElementById('at-new-btn')?.addEventListener('click', () => openAddForm(''));

      // Quick delete handlers on cards
      shadow.querySelectorAll('.at-del-btn').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const id = btn.getAttribute('data-del-id');
          const name = btn.getAttribute('data-del-name') || 'application';
          if (!id) return;
          state.deletingId = id;
          render();
          chrome.runtime.sendMessage({ type: 'DELETE_APP', id }, (res) => {
            state.deletingId = null;
            if (res?.ok) {
              showToast(`Deleted ${name}`);
            } else {
              showToast('Delete failed — try again');
            }
          });
        });
      });
    }

    if (signedIn && state.mode === 'add') {
      const bindInput = (id, key) => {
        const el = shadow.getElementById(id);
        el?.addEventListener('input', (e) => {
          state[key] = e.target.value;
          if (key === 'formCompany' || key === 'formRole') {
            const caret = e.target.selectionStart;
            render();
            const nextEl = shadow.getElementById(id);
            if (nextEl) {
              nextEl.focus();
              nextEl.setSelectionRange(caret, caret);
            }
          }
        });
      };
      bindInput('at-f-company', 'formCompany');
      bindInput('at-f-role', 'formRole');
      bindInput('at-f-url', 'formUrl');
      shadow.getElementById('at-f-portal')?.addEventListener('change', (e) => { state.formPortal = e.target.value; });
      shadow.getElementById('at-f-type')?.addEventListener('change', (e) => { state.formJobType = e.target.value; });

      shadow.getElementById('at-cancel-add')?.addEventListener('click', () => {
        state.mode = 'search';
        render();
      });

      shadow.getElementById('at-save-btn')?.addEventListener('click', () => {
        if (!state.formCompany.trim() || !state.formRole.trim()) {
          showToast('Enter both Company and Role');
          return;
        }
        state.saving = true;
        render();
        const isAgg = isAggregatorPortal(state.formPortal);
        const payload = {
          companyName: state.formCompany.trim(),
          companyKey: normalizeCompany(state.formCompany),
          role: state.formRole.trim(),
          sourcePortal: state.formPortal,
          jobType: state.formJobType,
          workMode: state.formWorkMode,
          status: 'applied',
          appliedDate: todayISO(),
          appliedTime: nowHHMM(),
          portalUrl: isAgg ? state.formUrl.trim() : undefined,
          companyUrl: !isAgg ? state.formUrl.trim() : undefined,
        };
        chrome.runtime.sendMessage({ type: 'SAVE_APP', payload }, (res) => {
          state.saving = false;
          if (res?.ok) {
            state.search = ''; // Auto-clear search box after saving!
            state.mode = 'search';
            showToast(`Saved ${payload.companyName}`);
          } else {
            showToast('Save failed — check sign-in');
          }
        });
      });
    }
  }

  function openAddForm(prefillCompany) {
    state.mode = 'add';
    state.formCompany = prefillCompany;
    state.formRole = '';
    state.formPortal = detectPortalFromUrl(window.location.href);
    state.formUrl = window.location.href;
    render();
    setTimeout(() => {
      const target = prefillCompany ? shadow.getElementById('at-f-role') : shadow.getElementById('at-f-company');
      target?.focus();
    }, 10);
  }

  // Load initial state & listen for live changes across all tabs
  chrome.storage.local.get(
    [STORAGE_KEYS.AUTH, STORAGE_KEYS.APPS, STORAGE_KEYS.PORTALS, STORAGE_KEYS.PROFILE_LINKS, STORAGE_KEYS.WIDGET],
    (data) => {
      state.auth = data[STORAGE_KEYS.AUTH] || null;
      state.apps = Array.isArray(data[STORAGE_KEYS.APPS]) ? data[STORAGE_KEYS.APPS] : [];
      state.portals = Array.isArray(data[STORAGE_KEYS.PORTALS]) && data[STORAGE_KEYS.PORTALS].length
        ? data[STORAGE_KEYS.PORTALS]
        : [...APPLYTRACK_CONFIG.DEFAULT_PORTALS];
      state.profileLinks = data[STORAGE_KEYS.PROFILE_LINKS]
        ? { ...APPLYTRACK_CONFIG.DEFAULT_PROFILE_LINKS, ...data[STORAGE_KEYS.PROFILE_LINKS] }
        : { ...APPLYTRACK_CONFIG.DEFAULT_PROFILE_LINKS };
      if (data[STORAGE_KEYS.WIDGET]) {
        state.widget = { ...state.widget, ...data[STORAGE_KEYS.WIDGET] };
      }
      render();
    }
  );

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area !== 'local') return;
    if (changes[STORAGE_KEYS.AUTH]) state.auth = changes[STORAGE_KEYS.AUTH].newValue || null;
    if (changes[STORAGE_KEYS.APPS]) state.apps = Array.isArray(changes[STORAGE_KEYS.APPS].newValue) ? changes[STORAGE_KEYS.APPS].newValue : [];
    if (changes[STORAGE_KEYS.PORTALS]) state.portals = changes[STORAGE_KEYS.PORTALS].newValue || [...APPLYTRACK_CONFIG.DEFAULT_PORTALS];
    if (changes[STORAGE_KEYS.PROFILE_LINKS]) {
      state.profileLinks = changes[STORAGE_KEYS.PROFILE_LINKS].newValue
        ? { ...APPLYTRACK_CONFIG.DEFAULT_PROFILE_LINKS, ...changes[STORAGE_KEYS.PROFILE_LINKS].newValue }
        : { ...APPLYTRACK_CONFIG.DEFAULT_PROFILE_LINKS };
    }
    if (changes[STORAGE_KEYS.WIDGET]) state.widget = { ...state.widget, ...(changes[STORAGE_KEYS.WIDGET].newValue || {}) };
    render();
  });

  window.addEventListener('resize', applyPosition);
})();
