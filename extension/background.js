importScripts('config.js');

const STORAGE_KEYS = {
  AUTH: 'at_auth',
  APPS: 'at_apps',
  PORTALS: 'at_portals',
  PROFILE_LINKS: 'at_profile_links',
  WIDGET: 'at_widget',
  LAST_SYNC: 'at_last_sync',
};

const DEFAULT_WIDGET_STATE = {
  enabled: true,
  open: false,
  x: null, // null => top-right default
  y: 18,
};

function firestoreBaseUrl() {
  return `https://firestore.googleapis.com/v1/projects/${APPLYTRACK_CONFIG.PROJECT_ID}/databases/${APPLYTRACK_CONFIG.DATABASE_ID}/documents`;
}

// ---------- Firestore Value Codec ----------

function toFirestoreValue(val) {
  if (val === null || val === undefined) return { nullValue: null };
  if (typeof val === 'string') return { stringValue: val };
  if (typeof val === 'boolean') return { booleanValue: val };
  if (typeof val === 'number') {
    return Number.isInteger(val) ? { integerValue: String(val) } : { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return { arrayValue: { values: val.map(toFirestoreValue) } };
  }
  if (typeof val === 'object') {
    const fields = {};
    for (const [k, v] of Object.entries(val)) {
      if (v !== undefined) fields[k] = toFirestoreValue(v);
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFirestoreValue(v) {
  if (!v || typeof v !== 'object') return undefined;
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('arrayValue' in v) {
    return (v.arrayValue.values || []).map(fromFirestoreValue);
  }
  if ('mapValue' in v) {
    const obj = {};
    for (const [k, fv] of Object.entries(v.mapValue.fields || {})) {
      obj[k] = fromFirestoreValue(fv);
    }
    return obj;
  }
  return undefined;
}

function docToObject(doc) {
  const obj = {};
  for (const [k, v] of Object.entries(doc.fields || {})) {
    obj[k] = fromFirestoreValue(v);
  }
  const parts = (doc.name || '').split('/');
  obj.id = parts[parts.length - 1];
  return obj;
}

// ---------- Auth & Token Refresh ----------

async function getValidAuth() {
  const data = await chrome.storage.local.get(STORAGE_KEYS.AUTH);
  const auth = data[STORAGE_KEYS.AUTH];
  if (!auth || !auth.uid) return null;

  // Refresh if token expires within 2 minutes
  if (auth.expiresAt && Date.now() < auth.expiresAt - 2 * 60 * 1000 && auth.idToken) {
    return auth;
  }

  if (!auth.refreshToken) {
    return auth.idToken ? auth : null;
  }

  try {
    const res = await fetch(
      `https://securetoken.googleapis.com/v1/token?key=${encodeURIComponent(APPLYTRACK_CONFIG.API_KEY)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'refresh_token',
          refresh_token: auth.refreshToken,
        }),
      }
    );
    if (!res.ok) {
      return null;
    }
    const json = await res.json();
    const updated = {
      ...auth,
      idToken: json.id_token,
      refreshToken: json.refresh_token || auth.refreshToken,
      expiresAt: Date.now() + Number(json.expires_in || 3600) * 1000,
    };
    await chrome.storage.local.set({ [STORAGE_KEYS.AUTH]: updated });
    return updated;
  } catch {
    return auth;
  }
}

// ---------- Firestore Operations ----------

async function syncApplicationsFromCloud() {
  const auth = await getValidAuth();
  if (!auth) throw new Error('NOT_SIGNED_IN');

  const queryBody = {
    structuredQuery: {
      from: [{ collectionId: 'applications' }],
      where: {
        fieldFilter: {
          field: { fieldPath: 'ownerId' },
          op: 'EQUAL',
          value: { stringValue: auth.uid },
        },
      },
    },
  };

  const res = await fetch(`${firestoreBaseUrl()}:runQuery`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${auth.idToken}`,
    },
    body: JSON.stringify(queryBody),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Sync failed (${res.status}): ${text}`);
  }

  const rows = await res.json();
  const apps = rows
    .filter((r) => r.document)
    .map((r) => docToObject(r.document))
    .sort((a, b) => {
      return (
        String(b.appliedDate || '').localeCompare(String(a.appliedDate || '')) ||
        String(a.companyName || '').localeCompare(String(b.companyName || ''), undefined, {
          sensitivity: 'base',
        })
      );
    });

  // Also fetch custom portals and profile links from user_prefs
  let portals = [...APPLYTRACK_CONFIG.DEFAULT_PORTALS];
  let profileLinks = { ...APPLYTRACK_CONFIG.DEFAULT_PROFILE_LINKS };
  try {
    const prefsRes = await fetch(`${firestoreBaseUrl()}/user_prefs/${encodeURIComponent(auth.uid)}`, {
      headers: { Authorization: `Bearer ${auth.idToken}` },
    });
    if (prefsRes.ok) {
      const prefsDoc = await prefsRes.json();
      const prefs = docToObject(prefsDoc);
      if (Array.isArray(prefs.portals) && prefs.portals.length > 0) {
        const seen = new Set();
        portals = [];
        for (const p of [...APPLYTRACK_CONFIG.DEFAULT_PORTALS, ...prefs.portals]) {
          const k = String(p).trim().toLowerCase();
          if (k && !seen.has(k)) {
            seen.add(k);
            portals.push(String(p).trim());
          }
        }
      }
      if (prefs.profileLinks && typeof prefs.profileLinks === 'object') {
        profileLinks = {
          linkedin: typeof prefs.profileLinks.linkedin === 'string' ? prefs.profileLinks.linkedin : profileLinks.linkedin,
          github: typeof prefs.profileLinks.github === 'string' ? prefs.profileLinks.github : profileLinks.github,
          leetcode: typeof prefs.profileLinks.leetcode === 'string' ? prefs.profileLinks.leetcode : profileLinks.leetcode,
          portfolio: typeof prefs.profileLinks.portfolio === 'string' ? prefs.profileLinks.portfolio : profileLinks.portfolio,
        };
      }
    }
  } catch {
    // Non-critical
  }

  await chrome.storage.local.set({
    [STORAGE_KEYS.APPS]: apps,
    [STORAGE_KEYS.PORTALS]: portals,
    [STORAGE_KEYS.PROFILE_LINKS]: profileLinks,
    [STORAGE_KEYS.LAST_SYNC]: Date.now(),
  });

  return { apps, portals, profileLinks };
}

async function saveApplicationToCloud(appPayload) {
  const auth = await getValidAuth();
  if (!auth) throw new Error('NOT_SIGNED_IN');

  const id = appPayload.id || (crypto.randomUUID ? crypto.randomUUID() : `ext_${Date.now()}`);
  const nowIso = new Date().toISOString();

  const docData = {
    ownerId: auth.uid,
    companyName: String(appPayload.companyName || '').trim(),
    companyKey: String(appPayload.companyKey || '').trim(),
    role: String(appPayload.role || '').trim(),
    jobType: appPayload.jobType || 'internship',
    workMode: appPayload.workMode || 'remote',
    sourcePortal: String(appPayload.sourcePortal || 'Other').trim(),
    status: appPayload.status || 'applied',
    appliedDate: appPayload.appliedDate,
    updatedAt: nowIso,
    history: [
      {
        status: appPayload.status || 'applied',
        date: nowIso,
        note: `Logged via extension (${appPayload.sourcePortal || 'Other'})`,
      },
    ],
  };

  if (appPayload.appliedTime) docData.appliedTime = String(appPayload.appliedTime);
  if (appPayload.companyUrl) docData.companyUrl = String(appPayload.companyUrl).slice(0, 2048);
  if (appPayload.portalUrl) docData.portalUrl = String(appPayload.portalUrl).slice(0, 2048);
  if (appPayload.notes) docData.notes = String(appPayload.notes).slice(0, 4000);

  const fields = {};
  for (const [k, v] of Object.entries(docData)) {
    fields[k] = toFirestoreValue(v);
  }

  const res = await fetch(`${firestoreBaseUrl()}/applications/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${auth.idToken}`,
    },
    body: JSON.stringify({ fields }),
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Save failed (${res.status}): ${text}`);
  }

  const saved = { ...docData, id };
  const store = await chrome.storage.local.get(STORAGE_KEYS.APPS);
  const existing = Array.isArray(store[STORAGE_KEYS.APPS]) ? store[STORAGE_KEYS.APPS] : [];
  const nextApps = [saved, ...existing.filter((a) => a.id !== id)].sort((a, b) => {
    return (
      String(b.appliedDate || '').localeCompare(String(a.appliedDate || '')) ||
      String(a.companyName || '').localeCompare(String(b.companyName || ''), undefined, {
        sensitivity: 'base',
      })
    );
  });

  await chrome.storage.local.set({
    [STORAGE_KEYS.APPS]: nextApps,
    [STORAGE_KEYS.LAST_SYNC]: Date.now(),
  });

  return saved;
}

async function deleteApplicationFromCloud(appId) {
  const auth = await getValidAuth();
  if (!auth) throw new Error('NOT_SIGNED_IN');
  if (!appId) throw new Error('MISSING_ID');

  const res = await fetch(`${firestoreBaseUrl()}/applications/${encodeURIComponent(appId)}`, {
    method: 'DELETE',
    headers: {
      Authorization: `Bearer ${auth.idToken}`,
    },
  });

  if (!res.ok) {
    const text = await res.text();
    throw new Error(`Delete failed (${res.status}): ${text}`);
  }

  const store = await chrome.storage.local.get(STORAGE_KEYS.APPS);
  const existing = Array.isArray(store[STORAGE_KEYS.APPS]) ? store[STORAGE_KEYS.APPS] : [];
  const nextApps = existing.filter((a) => a.id !== appId);

  await chrome.storage.local.set({
    [STORAGE_KEYS.APPS]: nextApps,
    [STORAGE_KEYS.LAST_SYNC]: Date.now(),
  });

  return { id: appId };
}

// ---------- Widget Toggle ----------

async function toggleWidgetOpen() {
  const data = await chrome.storage.local.get(STORAGE_KEYS.WIDGET);
  const current = { ...DEFAULT_WIDGET_STATE, ...(data[STORAGE_KEYS.WIDGET] || {}) };
  if (!current.enabled) {
    await chrome.storage.local.set({
      [STORAGE_KEYS.WIDGET]: { ...current, enabled: true, open: true },
    });
  } else {
    await chrome.storage.local.set({
      [STORAGE_KEYS.WIDGET]: { ...current, open: !current.open },
    });
  }
}

chrome.runtime.onInstalled.addListener(async () => {
  const data = await chrome.storage.local.get(STORAGE_KEYS.WIDGET);
  if (!data[STORAGE_KEYS.WIDGET]) {
    await chrome.storage.local.set({ [STORAGE_KEYS.WIDGET]: DEFAULT_WIDGET_STATE });
  }
});

chrome.action.onClicked.addListener(() => {
  void toggleWidgetOpen();
});

chrome.commands.onCommand.addListener((command) => {
  if (command === 'toggle-widget') {
    void toggleWidgetOpen();
  }
});

// ---------- Message Router ----------

chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
  if (!msg || typeof msg !== 'object') return false;

  if (msg.type === 'SET_AUTH') {
    (async () => {
      await chrome.storage.local.set({ [STORAGE_KEYS.AUTH]: msg.payload });
      try {
        await syncApplicationsFromCloud();
      } catch {
        // User can retry sync manually
      }
      sendResponse({ ok: true });
    })();
    return true;
  }

  if (msg.type === 'SIGN_OUT') {
    (async () => {
      await chrome.storage.local.remove([STORAGE_KEYS.AUTH, STORAGE_KEYS.APPS, STORAGE_KEYS.LAST_SYNC]);
      sendResponse({ ok: true });
    })();
    return true;
  }

  if (msg.type === 'OPEN_AUTH_TAB') {
    chrome.tabs.create({ url: `${APPLYTRACK_CONFIG.APP_URL}/?ext_auth=1` });
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === 'OPEN_APP_TAB') {
    chrome.tabs.create({ url: APPLYTRACK_CONFIG.APP_URL });
    sendResponse({ ok: true });
    return false;
  }

  if (msg.type === 'SYNC_APPS') {
    syncApplicationsFromCloud()
      .then((data) => sendResponse({ ok: true, ...data }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg.type === 'SAVE_APP') {
    saveApplicationToCloud(msg.payload)
      .then((saved) => sendResponse({ ok: true, saved }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  if (msg.type === 'DELETE_APP') {
    deleteApplicationFromCloud(msg.id)
      .then((deleted) => sendResponse({ ok: true, deleted }))
      .catch((err) => sendResponse({ ok: false, error: err.message }));
    return true;
  }

  return false;
});
