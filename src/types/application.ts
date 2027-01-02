export type JobType = 'internship' | 'fresher' | 'ppo' | 'apprenticeship';
export type WorkMode = 'remote' | 'hybrid' | 'onsite';
export type ApplicationStatus =
  | 'saved'
  | 'applied'
  | 'oa'
  | 'interview'
  | 'offer'
  | 'rejected'
  | 'withdrawn'
  | 'ghosted';

export type SortField =
  | 'appliedDate_desc'
  | 'appliedDate_asc'
  | 'company_asc'
  | 'company_desc'
  | 'updatedAt_desc'
  | 'status'
  | 'portal_asc'
  | 'deadline_asc';

export type ViewMode = 'table' | 'company' | 'kanban' | 'insights';

export interface StatusHistoryEntry {
  status: ApplicationStatus;
  date: string; // ISO string
  note?: string;
}

export interface JobApplication {
  id: string;
  companyName: string;
  companyKey: string;
  role: string;
  jobType: JobType;
  workMode: WorkMode;
  location?: string;
  compensation?: string;
  sourcePortal: string;
  portalUrl?: string;
  companyUrl?: string;
  status: ApplicationStatus;
  appliedDate: string; // YYYY-MM-DD
  appliedTime?: string; // HH:MM (24-hour local time, shown on hover)
  deadline?: string; // YYYY-MM-DD
  resumeVersion?: string;
  referral?: string;
  notes?: string;
  updatedAt: string; // ISO string
  history: StatusHistoryEntry[];
}

export interface StatusMeta {
  id: ApplicationStatus;
  label: string;
  shortLabel: string;
  order: number;
  column: 'saved' | 'applied' | 'oa' | 'interview' | 'offer' | 'closed';
  tone: 'neutral' | 'blue' | 'amber' | 'teal' | 'green' | 'red' | 'muted';
}

export const STATUS_LIST: StatusMeta[] = [
  { id: 'saved', label: 'Saved / Wishlist', shortLabel: 'Saved', order: 0, column: 'saved', tone: 'neutral' },
  { id: 'applied', label: 'Applied', shortLabel: 'Applied', order: 1, column: 'applied', tone: 'blue' },
  { id: 'oa', label: 'OA / Assessment', shortLabel: 'OA', order: 2, column: 'oa', tone: 'amber' },
  { id: 'interview', label: 'Interview', shortLabel: 'Interview', order: 3, column: 'interview', tone: 'teal' },
  { id: 'offer', label: 'Offer Received', shortLabel: 'Offer', order: 4, column: 'offer', tone: 'green' },
  { id: 'rejected', label: 'Rejected', shortLabel: 'Rejected', order: 5, column: 'closed', tone: 'red' },
  { id: 'withdrawn', label: 'Withdrawn', shortLabel: 'Withdrawn', order: 6, column: 'closed', tone: 'muted' },
  { id: 'ghosted', label: 'Ghosted / No Reply', shortLabel: 'Ghosted', order: 7, column: 'closed', tone: 'muted' },
];

export const STATUS_MAP: Record<ApplicationStatus, StatusMeta> = STATUS_LIST.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<ApplicationStatus, StatusMeta>
);

export const JOB_TYPE_LABELS: Record<JobType, string> = {
  internship: 'Internship',
  fresher: 'Fresher',
  ppo: 'PPO',
  apprenticeship: 'Apprenticeship',
};

export const WORK_MODE_LABELS: Record<WorkMode, string> = {
  remote: 'Remote',
  hybrid: 'Hybrid',
  onsite: 'Onsite',
};

export interface ProfileLinks {
  linkedin: string;
  github: string;
  leetcode: string;
  portfolio: string;
}

export const DEFAULT_PROFILE_LINKS: ProfileLinks = {
  linkedin: 'https://www.linkedin.com/in/sai-charan-kukkala-447a822bb/',
  github: 'https://github.com/Saicharan519',
  leetcode: 'https://leetcode.com/u/Saicharan237/',
  portfolio: 'https://portfolio-drab-xi-bp5relor0h.vercel.app/',
};

export const DEFAULT_PORTALS: string[] = [
  'Hiredoor',
  'CareerLift',
  'FreshersHunt',
  'Internshala',
  'Unstop',
  'Wellfound',
  'LinkedIn',
  'Naukri',
  'Direct Career Site',
  'Other',
];

const PORTAL_STYLE_MAP: Record<string, { bg: string; fg: string; border: string }> = {
  hiredoor: { bg: '#e8f3ff', fg: '#0f4c81', border: '#c4defa' },
  careerlift: { bg: '#e6f6f4', fg: '#0f5c54', border: '#b8e4de' },
  freshershunt: { bg: '#fff3e6', fg: '#9a4a06', border: '#f9d7b3' },
  internshala: { bg: '#e8f6fb', fg: '#0d5e7a', border: '#bae2f0' },
  unstop: { bg: '#eef2ff', fg: '#2b4399', border: '#cdd7fa' },
  wellfound: { bg: '#fceeee', fg: '#8f2222', border: '#f3cccc' },
  linkedin: { bg: '#e6f0fa', fg: '#0a4d8c', border: '#bfd8f2' },
  naukri: { bg: '#e7f5ee', fg: '#14613b', border: '#bfe5d1' },
  'direct career site': { bg: '#f1f3f5', fg: '#334155', border: '#d8dee6' },
  other: { bg: '#f4f4f5', fg: '#4b5563', border: '#e2e4e8' },
};

const FALLBACK_PORTAL_STYLES = [
  { bg: '#e6f6f4', fg: '#0f5c54', border: '#b8e4de' },
  { bg: '#fff3e6', fg: '#9a4a06', border: '#f9d7b3' },
  { bg: '#e8f3ff', fg: '#0f4c81', border: '#c4defa' },
  { bg: '#e7f5ee', fg: '#14613b', border: '#bfe5d1' },
  { bg: '#fceeee', fg: '#8f2222', border: '#f3cccc' },
];

export function getPortalStyle(portal: string) {
  const key = portal.trim().toLowerCase();
  if (PORTAL_STYLE_MAP[key]) return PORTAL_STYLE_MAP[key];
  let hash = 0;
  for (let i = 0; i < key.length; i++) {
    hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  }
  return FALLBACK_PORTAL_STYLES[hash % FALLBACK_PORTAL_STYLES.length];
}

export const KANBAN_COLUMNS: {
  id: StatusMeta['column'];
  title: string;
  defaultStatus: ApplicationStatus;
}[] = [
  { id: 'saved', title: 'Saved', defaultStatus: 'saved' },
  { id: 'applied', title: 'Applied', defaultStatus: 'applied' },
  { id: 'oa', title: 'OA / Assessment', defaultStatus: 'oa' },
  { id: 'interview', title: 'Interview', defaultStatus: 'interview' },
  { id: 'offer', title: 'Offer', defaultStatus: 'offer' },
  { id: 'closed', title: 'Closed', defaultStatus: 'rejected' },
];
