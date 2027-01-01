import type {
  ApplicationStatus,
  JobApplication,
  JobType,
  WorkMode,
} from '../types/application';
import { DEFAULT_PORTALS } from '../types/application';
import { getTodayISO, normalizeCompanyName } from './normalize';

const APPS_KEY = 'applytrack_applications_v1';
const PORTALS_KEY = 'applytrack_portals_v1';
const THEME_KEY = 'applytrack_theme_v1';

export type ThemeMode = 'light' | 'dark';

export interface AppStateSnapshot {
  applications: JobApplication[];
  portals: string[];
  hasInitialized: boolean;
}

export function loadState(): AppStateSnapshot {
  try {
    const rawApps = localStorage.getItem(APPS_KEY);
    const rawPortals = localStorage.getItem(PORTALS_KEY);
    const portals = rawPortals ? mergeUniquePortals(DEFAULT_PORTALS, JSON.parse(rawPortals)) : [...DEFAULT_PORTALS];
    if (rawApps === null) {
      return { applications: [], portals, hasInitialized: false };
    }
    const parsed = JSON.parse(rawApps);
    const applications: JobApplication[] = Array.isArray(parsed)
      ? parsed.map((item) => ({
          ...item,
          companyKey: item.companyKey || normalizeCompanyName(item.companyName || ''),
          history: Array.isArray(item.history)
            ? item.history
            : [{ status: item.status || 'applied', date: item.updatedAt || new Date().toISOString() }],
        }))
      : [];
    return { applications, portals, hasInitialized: true };
  } catch {
    return { applications: [], portals: [...DEFAULT_PORTALS], hasInitialized: false };
  }
}

export function saveApplications(applications: JobApplication[]): void {
  try {
    localStorage.setItem(APPS_KEY, JSON.stringify(applications));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function savePortals(portals: string[]): void {
  try {
    localStorage.setItem(PORTALS_KEY, JSON.stringify(portals));
  } catch {
    // Ignore storage errors cleanly
  }
}

export function loadTheme(): ThemeMode {
  try {
    const stored = localStorage.getItem(THEME_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    // ignore
  }
  return 'light';
}

export function saveTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}

export function mergeUniquePortals(base: string[], extra: string[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of [...base, ...extra]) {
    const trimmed = String(p || '').trim();
    if (!trimmed) continue;
    const key = trimmed.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(trimmed);
    }
  }
  return out;
}

export function generateId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `app_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

// ---------- Export ----------

export function exportToJSON(applications: JobApplication[], portals: string[]): void {
  const payload = {
    app: 'ApplyTrack',
    version: 1,
    exportedAt: new Date().toISOString(),
    portals,
    applications,
  };
  triggerDownload(
    JSON.stringify(payload, null, 2),
    `applytrack-backup-${getTodayISO()}.json`,
    'application/json'
  );
}

const CSV_HEADERS = [
  'Company',
  'Role',
  'Job Type',
  'Work Mode',
  'Location',
  'Compensation',
  'Source Portal',
  'Status',
  'Applied Date',
  'Applied Time',
  'Deadline',
  'Resume Version',
  'Referral',
  'Company URL',
  'Portal URL',
  'Notes',
];

function escapeCsvCell(value: string | undefined): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function exportToCSV(applications: JobApplication[]): void {
  const rows = applications.map((a) =>
    [
      a.companyName,
      a.role,
      a.jobType,
      a.workMode,
      a.location,
      a.compensation,
      a.sourcePortal,
      a.status,
      a.appliedDate,
      a.appliedTime,
      a.deadline,
      a.resumeVersion,
      a.referral,
      a.companyUrl,
      a.portalUrl,
      a.notes,
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  const csv = [CSV_HEADERS.join(','), ...rows].join('\r\n');
  triggerDownload(csv, `applytrack-applications-${getTodayISO()}.csv`, 'text/csv;charset=utf-8;');
}

function triggerDownload(content: string, filename: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

// ---------- Import ----------

function parseCsvLines(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];
    if (inQuotes) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && next === '\n') i++;
      row.push(cell);
      cell = '';
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
    } else {
      cell += ch;
    }
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

const VALID_STATUSES: ApplicationStatus[] = [
  'saved',
  'applied',
  'oa',
  'interview',
  'offer',
  'rejected',
  'withdrawn',
  'ghosted',
];
const VALID_TYPES: JobType[] = ['internship', 'fresher', 'ppo', 'apprenticeship'];
const VALID_MODES: WorkMode[] = ['remote', 'hybrid', 'onsite'];

function safeStatus(val?: string): ApplicationStatus {
  const lower = (val || '').trim().toLowerCase() as ApplicationStatus;
  return VALID_STATUSES.includes(lower) ? lower : 'applied';
}

function safeJobType(val?: string): JobType {
  const lower = (val || '').trim().toLowerCase() as JobType;
  return VALID_TYPES.includes(lower) ? lower : 'internship';
}

function safeWorkMode(val?: string): WorkMode {
  const lower = (val || '').trim().toLowerCase() as WorkMode;
  return VALID_MODES.includes(lower) ? lower : 'remote';
}

export function parseImportFile(text: string, filename: string): {
  applications: JobApplication[];
  portals: string[];
} {
  const isJson = filename.toLowerCase().endsWith('.json') || text.trim().startsWith('{') || text.trim().startsWith('[');
  const nowIso = new Date().toISOString();

  if (isJson) {
    const parsed = JSON.parse(text);
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed.applications) ? parsed.applications : [];
    const portals = Array.isArray(parsed.portals) ? parsed.portals : [];
    const apps: JobApplication[] = list
      .filter((item: Partial<JobApplication>) => item && item.companyName && item.role)
      .map((item: Partial<JobApplication>) => ({
        id: item.id || generateId(),
        companyName: String(item.companyName).trim(),
        companyKey: normalizeCompanyName(String(item.companyName)),
        role: String(item.role).trim(),
        jobType: safeJobType(item.jobType),
        workMode: safeWorkMode(item.workMode),
        location: item.location ? String(item.location).trim() : undefined,
        compensation: item.compensation ? String(item.compensation).trim() : undefined,
        sourcePortal: item.sourcePortal ? String(item.sourcePortal).trim() : 'Other',
        portalUrl: item.portalUrl ? String(item.portalUrl).trim() : undefined,
        companyUrl: item.companyUrl ? String(item.companyUrl).trim() : undefined,
        status: safeStatus(item.status),
        appliedDate: item.appliedDate ? String(item.appliedDate).trim() : getTodayISO(),
        appliedTime: item.appliedTime ? String(item.appliedTime).trim() : undefined,
        deadline: item.deadline ? String(item.deadline).trim() : undefined,
        resumeVersion: item.resumeVersion ? String(item.resumeVersion).trim() : undefined,
        referral: item.referral ? String(item.referral).trim() : undefined,
        notes: item.notes ? String(item.notes).trim() : undefined,
        updatedAt: item.updatedAt || nowIso,
        history:
          Array.isArray(item.history) && item.history.length > 0
            ? item.history
            : [{ status: safeStatus(item.status), date: nowIso }],
      }));
    return { applications: apps, portals };
  }

  // CSV
  const rows = parseCsvLines(text);
  if (rows.length < 2) return { applications: [], portals: [] };
  const headers = rows[0].map((h) => h.trim().toLowerCase());
  const idx = (names: string[]) => headers.findIndex((h) => names.includes(h));

  const cIdx = idx(['company', 'company name', 'companyname']);
  const rIdx = idx(['role', 'position', 'title', 'job title']);
  const tIdx = idx(['job type', 'type', 'jobtype']);
  const mIdx = idx(['work mode', 'mode', 'workmode']);
  const lIdx = idx(['location', 'city']);
  const compIdx = idx(['compensation', 'stipend', 'ctc', 'salary']);
  const pIdx = idx(['source portal', 'portal', 'source', 'sourceportal']);
  const sIdx = idx(['status', 'stage']);
  const dIdx = idx(['applied date', 'date', 'applieddate']);
  const tmIdx = idx(['applied time', 'time', 'appliedtime']);
  const dlIdx = idx(['deadline', 'due date']);
  const resIdx = idx(['resume version', 'resume', 'resumeversion']);
  const refIdx = idx(['referral']);
  const cuIdx = idx(['company url', 'company link', 'companyurl']);
  const puIdx = idx(['portal url', 'link', 'portalurl']);
  const nIdx = idx(['notes', 'note']);

  const apps: JobApplication[] = [];
  const portals: string[] = [];

  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const companyName = (cIdx >= 0 ? r[cIdx] : r[0])?.trim();
    const role = (rIdx >= 0 ? r[rIdx] : r[1])?.trim();
    if (!companyName || !role) continue;
    const sourcePortal = (pIdx >= 0 ? r[pIdx] : '')?.trim() || 'Other';
    portals.push(sourcePortal);
    const status = safeStatus(sIdx >= 0 ? r[sIdx] : 'applied');
    apps.push({
      id: generateId(),
      companyName,
      companyKey: normalizeCompanyName(companyName),
      role,
      jobType: safeJobType(tIdx >= 0 ? r[tIdx] : 'internship'),
      workMode: safeWorkMode(mIdx >= 0 ? r[mIdx] : 'remote'),
      location: lIdx >= 0 ? r[lIdx]?.trim() || undefined : undefined,
      compensation: compIdx >= 0 ? r[compIdx]?.trim() || undefined : undefined,
      sourcePortal,
      status,
      appliedDate: (dIdx >= 0 ? r[dIdx]?.trim() : '') || getTodayISO(),
      appliedTime: tmIdx >= 0 ? r[tmIdx]?.trim() || undefined : undefined,
      deadline: dlIdx >= 0 ? r[dlIdx]?.trim() || undefined : undefined,
      resumeVersion: resIdx >= 0 ? r[resIdx]?.trim() || undefined : undefined,
      referral: refIdx >= 0 ? r[refIdx]?.trim() || undefined : undefined,
      companyUrl: cuIdx >= 0 ? r[cuIdx]?.trim() || undefined : undefined,
      portalUrl: puIdx >= 0 ? r[puIdx]?.trim() || undefined : undefined,
      notes: nIdx >= 0 ? r[nIdx]?.trim() || undefined : undefined,
      updatedAt: nowIso,
      history: [{ status, date: nowIso, note: 'Imported from CSV' }],
    });
  }

  return { applications: apps, portals: mergeUniquePortals([], portals) };
}
