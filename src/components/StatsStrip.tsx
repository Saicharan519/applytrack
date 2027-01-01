import { Briefcase, CalendarClock, Copy, Sparkles, TrendingUp } from 'lucide-react';
import type { JobApplication } from '../types/application';
import { daysUntil } from '../lib/normalize';

interface StatsStripProps {
  applications: JobApplication[];
  multiApplyOnly: boolean;
  onToggleMultiApply: () => void;
  deadlinesOnly: boolean;
  onToggleDeadlines: () => void;
}

export function StatsStrip({
  applications,
  multiApplyOnly,
  onToggleMultiApply,
  deadlinesOnly,
  onToggleDeadlines,
}: StatsStripProps) {
  const total = applications.length;
  const active = applications.filter((a) => a.status === 'oa' || a.status === 'interview').length;
  const offers = applications.filter((a) => a.status === 'offer').length;

  const companyCounts = new Map<string, number>();
  for (const app of applications) {
    companyCounts.set(app.companyKey, (companyCounts.get(app.companyKey) || 0) + 1);
  }
  const repeatedCompanies = [...companyCounts.values()].filter((count) => count > 1).length;

  const upcomingDeadlines = applications.filter((a) => {
    if (!a.deadline) return false;
    if (a.status === 'rejected' || a.status === 'withdrawn' || a.status === 'offer') return false;
    const d = daysUntil(a.deadline);
    return d !== null && d >= -1 && d <= 7;
  }).length;

  const thisWeek = applications.filter((a) => {
    const d = daysUntil(a.appliedDate);
    return d !== null && d <= 0 && d >= -6;
  }).length;

  return (
    <section className="stats-grid" aria-label="Application Summary">
      <div className="stat-card">
        <span className="stat-label">
          Total Tracked
          <Briefcase size={14} />
        </span>
        <span className="stat-value">{total}</span>
        <span className="stat-sub">{thisWeek} added this week</span>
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
        className={`stat-card clickable ${multiApplyOnly ? 'active-filter' : ''}`}
        onClick={onToggleMultiApply}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onToggleMultiApply()}
        title="Click to filter companies you applied to more than once"
      >
        <span className="stat-label">
          Multi-Applied
          <Copy size={14} />
        </span>
        <span className="stat-value">{repeatedCompanies}</span>
        <span className="stat-sub">
          {multiApplyOnly ? 'Showing repeats only' : 'Companies applied 2×+'}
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
