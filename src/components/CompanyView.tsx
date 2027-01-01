import { useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, ExternalLink, Globe, Pencil, Trash2 } from 'lucide-react';
import {
  JOB_TYPE_LABELS,
  STATUS_LIST,
  STATUS_MAP,
  WORK_MODE_LABELS,
  getPortalStyle,
  type ApplicationStatus,
  type JobApplication,
} from '../types/application';
import { formatHoverTimestamp, formatShortDate, safeUrl } from '../lib/normalize';

interface CompanyViewProps {
  applications: JobApplication[];
  onStatusChange: (id: string, status: ApplicationStatus) => void;
  onEdit: (app: JobApplication) => void;
  onDelete: (app: JobApplication) => void;
}

interface CompanyGroup {
  companyKey: string;
  displayName: string;
  entries: JobApplication[];
  portals: string[];
  latestDate: string;
}

export function CompanyView({ applications, onStatusChange, onEdit, onDelete }: CompanyViewProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});

  const groups = useMemo<CompanyGroup[]>(() => {
    const map = new Map<string, CompanyGroup>();
    for (const app of applications) {
      const existing = map.get(app.companyKey);
      if (!existing) {
        map.set(app.companyKey, {
          companyKey: app.companyKey,
          displayName: app.companyName,
          entries: [app],
          portals: [app.sourcePortal],
          latestDate: app.appliedDate,
        });
      } else {
        existing.entries.push(app);
        if (!existing.portals.includes(app.sourcePortal)) existing.portals.push(app.sourcePortal);
        if (app.appliedDate > existing.latestDate) existing.latestDate = app.appliedDate;
        if (app.companyName.length < existing.displayName.length) {
          existing.displayName = app.companyName;
        }
      }
    }
    return [...map.values()].sort((a, b) => {
      if (b.entries.length !== a.entries.length) return b.entries.length - a.entries.length;
      return b.latestDate.localeCompare(a.latestDate);
    });
  }, [applications]);

  function toggle(key: string) {
    setExpanded((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  return (
    <div className="company-grid">
      {groups.map((group) => {
        const isOpen = expanded[group.companyKey] ?? group.entries.length > 1;
        const initials = group.displayName.slice(0, 2).toUpperCase();
        return (
          <div key={group.companyKey} className="company-card">
            <div
              className="company-card-header"
              onClick={() => toggle(group.companyKey)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && toggle(group.companyKey)}
            >
              <div className="company-card-left">
                <div className="company-avatar">{initials}</div>
                <div>
                  <div className="company-card-title">
                    <h3>{group.displayName}</h3>
                    {group.entries.length > 1 && (
                      <span className="multi-badge">{group.entries.length} applications</span>
                    )}
                  </div>
                  <div className="company-card-meta">
                    Last applied {formatShortDate(group.latestDate)} · Portals: {group.portals.join(', ')}
                  </div>
                </div>
              </div>

              <div className="company-card-right">
                {group.portals.slice(0, 2).map((p) => {
                  const style = getPortalStyle(p);
                  return (
                    <span
                      key={p}
                      className="portal-pill"
                      style={{ backgroundColor: style.bg, color: style.fg, borderColor: style.border }}
                    >
                      {p}
                    </span>
                  );
                })}
                {isOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
              </div>
            </div>

            {isOpen && (
              <div className="company-entries">
                {group.entries
                  .slice()
                  .sort((a, b) => b.appliedDate.localeCompare(a.appliedDate))
                  .map((app) => {
                    const statusMeta = STATUS_MAP[app.status];
                    const companyHref = safeUrl(app.companyUrl);
                    const portalHref = safeUrl(app.portalUrl);
                    return (
                      <div key={app.id} className="company-entry-row">
                        <div>
                          <div className="role-title">{app.role}</div>
                          <div className="role-meta">
                            <span
                              className="date-hover-wrap"
                              title={`Applied: ${formatHoverTimestamp(app)}`}
                            >
                              {formatShortDate(app.appliedDate)}
                              <span className="date-tooltip" role="tooltip">
                                {formatHoverTimestamp(app)}
                              </span>
                            </span>
                            <span>·</span>
                            <span>via {app.sourcePortal}</span>
                            <span>·</span>
                            <span>{JOB_TYPE_LABELS[app.jobType]}</span>
                            <span>·</span>
                            <span>{WORK_MODE_LABELS[app.workMode]}</span>
                            {app.compensation && (
                              <>
                                <span>·</span>
                                <span>{app.compensation}</span>
                              </>
                            )}
                          </div>
                        </div>

                        <div className="row-actions">
                          <select
                            className={`status-select tone-${statusMeta.tone}`}
                            value={app.status}
                            onChange={(e) => onStatusChange(app.id, e.target.value as ApplicationStatus)}
                            aria-label={`Status for ${app.companyName} ${app.role}`}
                          >
                            {STATUS_LIST.map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.shortLabel}
                              </option>
                            ))}
                          </select>
                          {companyHref && (
                            <a href={companyHref} target="_blank" rel="noopener noreferrer" className="icon-link" title="Company page">
                              <Globe size={14} />
                            </a>
                          )}
                          {portalHref && (
                            <a href={portalHref} target="_blank" rel="noopener noreferrer" className="icon-link" title="Portal post">
                              <ExternalLink size={14} />
                            </a>
                          )}
                          <button type="button" className="icon-link" onClick={() => onEdit(app)} title="Edit">
                            <Pencil size={14} />
                          </button>
                          <button type="button" className="icon-link danger" onClick={() => onDelete(app)} title="Delete">
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
