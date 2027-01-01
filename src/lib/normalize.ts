import type { JobApplication } from '../types/application';

const SUFFIXES_TO_STRIP = [
  'private limited',
  'pvt ltd',
  'pvt limited',
  'limited',
  'ltd',
  'incorporated',
  'inc',
  'llc',
  'llp',
  'corp',
  'corporation',
  'technologies',
  'technology',
  'tech',
  'solutions',
  'systems',
  'services',
  'labs',
  'india',
  'software',
  'consulting',
];

const COMMON_ALIASES: Record<string, string> = {
  'tata consultancy services': 'tcs',
  'tcs digital': 'tcs',
  'tcs ninja': 'tcs',
  'tcs prime': 'tcs',
  'international business machines': 'ibm',
  'hewlett packard': 'hp',
  'hewlett packard enterprise': 'hpe',
  'google india': 'google',
  'microsoft india': 'microsoft',
  'amazon india': 'amazon',
  'flipkart internet': 'flipkart',
};

const ROLE_STOPWORDS = new Set([
  'the',
  'a',
  'an',
  'and',
  'for',
  'of',
  'in',
  'at',
  'to',
  'i',
  'ii',
  'iii',
  '2025',
  '2026',
  '2027',
  'batch',
  'role',
  'opening',
  'job',
]);

export function normalizeCompanyName(name: string): string {
  const cleaned = name
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned) return '';
  if (COMMON_ALIASES[cleaned]) return COMMON_ALIASES[cleaned];

  let result = cleaned;
  let changed = true;
  while (changed) {
    changed = false;
    for (const suffix of SUFFIXES_TO_STRIP) {
      if (result.endsWith(` ${suffix}`)) {
        result = result.slice(0, -(suffix.length + 1)).trim();
        changed = true;
      }
    }
  }

  const finalKey = result.replace(/\s+/g, ' ').trim();
  return COMMON_ALIASES[finalKey] || finalKey || cleaned;
}

export function normalizeRoleTokens(role: string): Set<string> {
  const expanded = role
    .toLowerCase()
    .replace(/\bsde\b/g, 'software development engineer')
    .replace(/\bswe\b/g, 'software engineer')
    .replace(/\bfe\b/g, 'frontend')
    .replace(/\bbe\b/g, 'backend')
    .replace(/\bfs\b/g, 'fullstack')
    .replace(/full[\s-]?stack/g, 'fullstack')
    .replace(/front[\s-]?end/g, 'frontend')
    .replace(/back[\s-]?end/g, 'backend')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((token) => token.length > 1 && !ROLE_STOPWORDS.has(token));
  return new Set(expanded);
}

export function areRolesSimilar(roleA: string, roleB: string): boolean {
  const a = roleA.trim().toLowerCase();
  const b = roleB.trim().toLowerCase();
  if (!a || !b) return false;
  if (a === b) return true;

  const tokensA = normalizeRoleTokens(a);
  const tokensB = normalizeRoleTokens(b);
  if (tokensA.size === 0 || tokensB.size === 0) return false;

  let overlap = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) overlap++;
  }
  const union = new Set([...tokensA, ...tokensB]).size;
  const jaccard = overlap / union;
  const minRatio = overlap / Math.min(tokensA.size, tokensB.size);

  return jaccard >= 0.55 || (overlap >= 2 && minRatio >= 0.75);
}

export interface DuplicateMatchResult {
  companyKey: string;
  exactRoleDuplicates: JobApplication[];
  sameCompanyOthers: JobApplication[];
}

export function findMatches(
  companyName: string,
  role: string,
  applications: JobApplication[],
  excludeId?: string
): DuplicateMatchResult {
  const companyKey = normalizeCompanyName(companyName);
  if (!companyKey || companyKey.length < 2) {
    return { companyKey, exactRoleDuplicates: [], sameCompanyOthers: [] };
  }

  const sameCompany = applications.filter((app) => {
    if (excludeId && app.id === excludeId) return false;
    const appKey = app.companyKey || normalizeCompanyName(app.companyName);
    return appKey === companyKey;
  });

  const exactRoleDuplicates: JobApplication[] = [];
  const sameCompanyOthers: JobApplication[] = [];

  for (const app of sameCompany) {
    if (role.trim() && areRolesSimilar(role, app.role)) {
      exactRoleDuplicates.push(app);
    } else {
      sameCompanyOthers.push(app);
    }
  }

  return { companyKey, exactRoleDuplicates, sameCompanyOthers };
}

export function formatShortDate(dateStr?: string): string {
  if (!dateStr) return '—';
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const date = new Date(y, m - 1, d);
  return date.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getCurrentTimeHHMM(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function formatHoverTimestamp(app: { appliedDate: string; appliedTime?: string; history?: { date: string }[]; updatedAt?: string }): string {
  const dateLabel = formatShortDate(app.appliedDate);
  let timeStr = app.appliedTime;

  if (!timeStr) {
    const fallbackIso = app.history?.[0]?.date || app.updatedAt;
    if (fallbackIso) {
      const parsed = new Date(fallbackIso);
      if (!Number.isNaN(parsed.getTime())) {
        const hh = String(parsed.getHours()).padStart(2, '0');
        const mm = String(parsed.getMinutes()).padStart(2, '0');
        timeStr = `${hh}:${mm}`;
      }
    }
  }

  if (!timeStr) return dateLabel;
  const [hh, mm] = timeStr.split(':').map(Number);
  if (Number.isNaN(hh) || Number.isNaN(mm)) return dateLabel;
  const d = new Date(2000, 0, 1, hh, mm);
  const formattedTime = d.toLocaleTimeString('en-IN', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
  return `${dateLabel} · ${formattedTime}`;
}

export function daysUntil(dateStr?: string): number | null {
  if (!dateStr) return null;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return null;
  const target = new Date(y, m - 1, d);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function safeUrl(url?: string): string | undefined {
  if (!url) return undefined;
  const trimmed = url.trim();
  if (!trimmed) return undefined;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}
