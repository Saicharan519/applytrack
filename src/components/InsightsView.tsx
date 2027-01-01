import { useMemo } from 'react';
import { STATUS_LIST, type JobApplication } from '../types/application';

interface InsightsViewProps {
  applications: JobApplication[];
}

export function InsightsView({ applications }: InsightsViewProps) {
  const portalStats = useMemo(() => {
    const map = new Map<string, { total: number; progressed: number }>();
    for (const app of applications) {
      const cur = map.get(app.sourcePortal) || { total: 0, progressed: 0 };
      cur.total += 1;
      if (app.status === 'oa' || app.status === 'interview' || app.status === 'offer') {
        cur.progressed += 1;
      }
      map.set(app.sourcePortal, cur);
    }
    return [...map.entries()]
      .map(([portal, data]) => ({ portal, ...data }))
      .sort((a, b) => b.total - a.total);
  }, [applications]);

  const statusFunnel = useMemo(() => {
    return STATUS_LIST.map((s) => ({
      ...s,
      count: applications.filter((a) => a.status === s.id).length,
    })).filter((s) => s.count > 0 || ['applied', 'oa', 'interview', 'offer'].includes(s.id));
  }, [applications]);

  const weeklyActivity = useMemo(() => {
    const now = new Date();
    const weeks: { label: string; start: Date; end: Date; count: number }[] = [];
    for (let i = 7; i >= 0; i--) {
      const end = new Date(now);
      end.setHours(23, 59, 59, 999);
      end.setDate(now.getDate() - i * 7);
      const start = new Date(end);
      start.setHours(0, 0, 0, 0);
      start.setDate(end.getDate() - 6);
      const label = start.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
      weeks.push({ label, start, end, count: 0 });
    }
    for (const app of applications) {
      const [y, m, d] = app.appliedDate.split('-').map(Number);
      if (!y || !m || !d) continue;
      const dt = new Date(y, m - 1, d);
      for (const w of weeks) {
        if (dt >= w.start && dt <= w.end) {
          w.count += 1;
          break;
        }
      }
    }
    return weeks;
  }, [applications]);

  const resumeStats = useMemo(() => {
    const map = new Map<string, { total: number; progressed: number }>();
    for (const app of applications) {
      const key = app.resumeVersion || 'Not specified';
      const cur = map.get(key) || { total: 0, progressed: 0 };
      cur.total += 1;
      if (app.status === 'oa' || app.status === 'interview' || app.status === 'offer') {
        cur.progressed += 1;
      }
      map.set(key, cur);
    }
    return [...map.entries()]
      .map(([name, data]) => ({ name, ...data }))
      .sort((a, b) => b.total - a.total);
  }, [applications]);

  const maxPortal = Math.max(1, ...portalStats.map((p) => p.total));
  const maxStatus = Math.max(1, ...statusFunnel.map((s) => s.count));
  const maxWeek = Math.max(1, ...weeklyActivity.map((w) => w.count));

  if (applications.length === 0) {
    return (
      <div className="table-card">
        <div className="empty-state">
          <h3>No data yet for insights</h3>
          <p>Add a few applications to see which portals and resumes give you the best response rates.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="insights-grid">
      <div className="insight-card">
        <div className="insight-header">
          <h3>Applications by Source Portal</h3>
          <p>Total applications submitted and how many reached OA, Interview, or Offer.</p>
        </div>
        <div className="bar-list">
          {portalStats.map((p) => {
            const pct = (p.total / maxPortal) * 100;
            const conv = p.total > 0 ? Math.round((p.progressed / p.total) * 100) : 0;
            return (
              <div key={p.portal} className="bar-row">
                <div className="bar-meta">
                  <strong>{p.portal}</strong>
                  <span>
                    {p.total} applied · {p.progressed} moved forward ({conv}%)
                  </span>
                </div>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="insight-card">
        <div className="insight-header">
          <h3>Status Breakdown</h3>
          <p>Where all your tracked applications currently stand.</p>
        </div>
        <div className="bar-list">
          {statusFunnel.map((s) => (
            <div key={s.id} className="bar-row">
              <div className="bar-meta">
                <span>{s.label}</span>
                <strong>{s.count}</strong>
              </div>
              <div className="bar-track">
                <div className="bar-fill secondary" style={{ width: `${(s.count / maxStatus) * 100}%` }} />
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="insight-card full">
        <div className="insight-header">
          <h3>Weekly Activity (Last 8 Weeks)</h3>
          <p>Keep a steady cadence of applications every week.</p>
        </div>
        <div className="weekly-chart">
          {weeklyActivity.map((w) => (
            <div key={w.label} className="week-col">
              <span className="week-count">{w.count > 0 ? w.count : ''}</span>
              <div className="week-bar-wrap">
                <div
                  className="week-bar"
                  style={{
                    height: `${w.count > 0 ? Math.max(10, (w.count / maxWeek) * 100) : 3}%`,
                    opacity: w.count > 0 ? 1 : 0.25,
                  }}
                />
              </div>
              <span className="week-label">{w.label}</span>
            </div>
          ))}
        </div>
      </div>

      <div className="insight-card full">
        <div className="insight-header">
          <h3>Resume Version Response</h3>
          <p>Compare which resume version is getting OAs and interviews.</p>
        </div>
        <div className="bar-list">
          {resumeStats.map((r) => {
            const conv = r.total > 0 ? Math.round((r.progressed / r.total) * 100) : 0;
            return (
              <div key={r.name} className="bar-row">
                <div className="bar-meta">
                  <strong>{r.name}</strong>
                  <span>
                    {r.total} used · {r.progressed} OA/Interview/Offer ({conv}%)
                  </span>
                </div>
                <div className="bar-track">
                  <div className="bar-fill" style={{ width: `${(r.total / Math.max(1, applications.length)) * 100}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
