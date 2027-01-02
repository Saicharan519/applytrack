import { Briefcase, CalendarCheck, CalendarClock, Sparkles, TrendingUp } from 'lucide-react';
import type { JobApplication } from '../types/application';
import { daysUntil, getTodayISO } from '../lib/normalize';

interface StatsStripProps {
  applications: JobApplication[];
  todayOnly: boolean;
  onToggleTodayOnly: () => void;
  deadlinesOnly: boolean;
  onToggleDeadlines: () => void;
}

function computeDailyStreak(applications: JobApplication[]): number {
  const dates = new Set(applications.map((a) => a.appliedDate));
  if (dates.size === 0) return 0;

  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);

  const fmt = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

  // If nothing added today yet, allow streak ending yesterday to still show
  if (!dates.has(fmt(cursor))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!dates.has(fmt(cursor))) return 0;
  }

  let streak = 0;
  while (dates.has(fmt(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function StatsStrip({
  applications,
  todayOnly,
  onToggleTodayOnly,
  deadlinesOnly,
  onToggleDeadlines,
}: StatsStripProps) {
  const total = applications.length;
  const active = applications.filter((a) => a.status === 'oa' || a.status === 'interview').length;
  const offers = applications.filter((a) => a.status === 'offer').length;

  const todayStr = getTodayISO();
  const addedToday = applications.filter((a) => a.appliedDate === todayStr).length;

  const thisWeek = applications.filter((a) => {
    const d = daysUntil(a.appliedDate);
    return d !== null && d <= 0 && d >= -6;
  }).length;

  const streak = computeDailyStreak(applications);

  const uniqueCompanies = new Set(applications.map((a) => a.companyKey)).size;

  const upcomingDeadlines = applications.filter((a) => {
    if (!a.deadline) return false;
    if (a.status === 'rejected' || a.status === 'withdrawn' || a.status === 'offer') return false;
    const d = daysUntil(a.deadline);
    return d !== null && d >= -1 && d <= 7;
  }).length;

  return (
    <section className="stats-grid" aria-label="Application Summary">
      <div
        className={`stat-card clickable ${todayOnly ? 'active-filter' : ''}`}
        onClick={onToggleTodayOnly}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onToggleTodayOnly()}
        title="Click to filter applications added today"
      >
        <span className="stat-label">
          Applied Today
          <CalendarCheck size={14} />
        </span>
        <span className="stat-value">{addedToday}</span>
        <span className="stat-sub">
          {todayOnly
            ? 'Showing today only'
            : streak >= 2
            ? `${thisWeek} this week · ${streak}d streak`
            : `${thisWeek} this week`}
        </span>
      </div>

      <div className="stat-card">
        <span className="stat-label">
          Total Tracked
          <Briefcase size={14} />
        </span>
        <span className="stat-value">{total}</span>
        <span className="stat-sub">
          {uniqueCompanies} unique {uniqueCompanies === 1 ? 'company' : 'companies'}
        </span>
      </div>

      <div className="stat-card">
        <span className="stat-label">
          Active Pipeline
          <TrendingUp size={14} />
        </span>
        <span className="stat-value">{active}</span>
        <span className="stat-sub">OA / Assessment &amp; Interviews</span>
      </div>

      <div className="stat-card">
        <span className="stat-label">
          Offers
          <Sparkles size={14} />
        </span>
        <span className="stat-value">{offers}</span>
        <span className="stat-sub">
          {total > 0 ? `${Math.round((offers / total) * 100)}% conversion` : 'Keep applying!'}
        </span>
      </div>

      <div
        className={`stat-card clickable ${deadlinesOnly ? 'active-filter' : ''}`}
        onClick={onToggleDeadlines}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onToggleDeadlines()}
        title="Click to filter applications with deadlines within 7 days"
      >
        <span className="stat-label">
          Due Soon
          <CalendarClock size={14} />
        </span>
        <span className="stat-value">{upcomingDeadlines}</span>
        <span className="stat-sub">
          {deadlinesOnly ? 'Showing upcoming only' : 'Next 7 days'}
        </span>
      </div>
    </section>
  );
}
