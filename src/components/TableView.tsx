import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarClock,
  ExternalLink,
  Globe,
  Pencil,
  Trash2,
} from 'lucide-react';
import {
  JOB_TYPE_LABELS,
  STATUS_LIST,
  STATUS_MAP,
  WORK_MODE_LABELS,
  getPortalStyle,
  type ApplicationStatus,
  type JobApplication,
  type SortField,
} from '../types/application';
import { daysUntil, formatHoverTimestamp, formatShortDate, safeUrl } from '../lib/normalize';

interface TableViewProps {
  applications: JobApplication[];
  companyCounts: Map<string, number>;
  sortBy: SortField;
  onSortChange: (field: SortField) => void;
  onStatusChange: (id: string, status: ApplicationStatus) => void;
  onEdit: (app: JobApplication) => void;
  onDelete: (app: JobApplication) => void;
  onFilterCompany: (companyName: string) => void;
}

function SortIcon({ active, asc }: { active: boolean; asc: boolean }) {
  if (!active) return <ArrowUpDown size={12} style={{ opacity: 0.45 }} />;
  return asc ? <ArrowUp size={12} /> : <ArrowDown size={12} />;
}

export function TableView({
  applications,
  companyCounts,
  sortBy,
  onSortChange,
  onStatusChange,
  onEdit,
  onDelete,
  onFilterCompany,
}: TableViewProps) {
  function toggleCompanySort() {
    onSortChange(sortBy === 'company_asc' ? 'company_desc' : 'company_asc');
  }

  function toggleDateSort() {
    onSortChange(sortBy === 'appliedDate_desc' ? 'appliedDate_asc' : 'appliedDate_desc');
  }

  return (
    <div className="table-card">
      <div className="table-scroll">
        <table className="app-table">
          <thead>
            <tr>
              <th>
                <button type="button" className="th-sort-btn" onClick={toggleCompanySort}>
                  Company
                  <SortIcon
                    active={sortBy === 'company_asc' || sortBy === 'company_desc'}
                    asc={sortBy === 'company_asc'}
                  />
                </button>
              </th>
              <th>Role &amp; Details</th>
              <th>
                <button
                  type="button"
                  className="th-sort-btn"
                  onClick={() => onSortChange('portal_asc')}
                >
                  Source Portal
                  <SortIcon active={sortBy === 'portal_asc'} asc={true} />
                </button>
              </th>
              <th>
                <button type="button" className="th-sort-btn" onClick={toggleDateSort}>
                  Applied Date
                  <SortIcon
                    active={sortBy === 'appliedDate_desc' || sortBy === 'appliedDate_asc'}
                    asc={sortBy === 'appliedDate_asc'}
                  />
                </button>
              </th>
              <th>
                <button type="button" className="th-sort-btn" onClick={() => onSortChange('status')}>
                  Status
                  <SortIcon active={sortBy === 'status'} asc={true} />
                </button>
              </th>
              <th style={{ textAlign: 'right' }}>Links &amp; Actions</th>
            </tr>
          </thead>
          <tbody>
            {applications.map((app) => {
              const count = companyCounts.get(app.companyKey) || 1;
              const statusMeta = STATUS_MAP[app.status];
              const portalStyle = getPortalStyle(app.sourcePortal);
              const due = daysUntil(app.deadline);
              const showDue =
                app.deadline &&
                app.status !== 'rejected' &&
                app.status !== 'withdrawn' &&
                app.status !== 'offer';
              const companyHref = safeUrl(app.companyUrl);
              const portalHref = safeUrl(app.portalUrl);

              return (
                <tr key={app.id}>
                  <td>
                    <div className="company-cell">
                      <div className="company-row">
                        <span className="company-name">{app.companyName}</span>
                        {count > 1 && (
                          <button
                            type="button"
                            className="multi-badge"
                            onClick={() => onFilterCompany(app.companyName)}
                            title={`You have ${count} applications to this company — click to filter`}
                          >
                            Applied {count}×
                          </button>
                        )}
                      </div>
                      {(app.location || app.compensation) && (
                        <span className="company-sub">
                          {[app.location, app.compensation].filter(Boolean).join(' · ')}
                        </span>
                      )}
                    </div>
                  </td>

                  <td>
                    <div className="role-title">{app.role}</div>
                    <div className="role-meta">
                      <span>{JOB_TYPE_LABELS[app.jobType]}</span>
                      <span>·</span>
                      <span>{WORK_MODE_LABELS[app.workMode]}</span>
                      {app.resumeVersion && (
                        <>
                          <span>·</span>
                          <span title="Resume version used">{app.resumeVersion}</span>
                        </>
                      )}
                    </div>
                  </td>

                  <td>
                    <span
                      className="portal-pill"
                      style={{
                        backgroundColor: portalStyle.bg,
                        color: portalStyle.fg,
                        borderColor: portalStyle.border,
                      }}
                    >
                      {app.sourcePortal}
                    </span>
                  </td>

                  <td>
                    <div
                      className="date-hover-wrap"
                      title={`Applied: ${formatHoverTimestamp(app)}`}
                    >
                      <span>{formatShortDate(app.appliedDate)}</span>
                      <span className="date-tooltip" role="tooltip">
                        {formatHoverTimestamp(app)}
                      </span>
                    </div>
                    {showDue && due !== null && (
                      <div
                        className={`deadline-chip ${
                          due < 0 ? 'deadline-overdue' : due <= 3 ? 'deadline-soon' : 'deadline-later'
                        }`}
                      >
                        <CalendarClock size={11} />
                        {due < 0
                          ? `Overdue ${Math.abs(due)}d`
                          : due === 0
                          ? 'Due today'
                          : due === 1
                          ? 'Due tomorrow'
                          : `Due in ${due}d`}
                      </div>
                    )}
                  </td>

                  <td>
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
                  </td>

                  <td>
                    <div className="row-actions">
                      {companyHref && (
                        <a
                          href={companyHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="icon-link"
                          title="Open company career page"
                        >
                          <Globe size={14} />
                        </a>
                      )}
                      {portalHref && (
                        <a
                          href={portalHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="icon-link"
                          title={`Open ${app.sourcePortal} post`}
                        >
                          <ExternalLink size={14} />
                        </a>
                      )}
                      <button
                        type="button"
                        className="icon-link"
                        onClick={() => onEdit(app)}
                        title="Edit application"
                      >
                        <Pencil size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-link danger"
                        onClick={() => onDelete(app)}
                        title="Delete application"
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
