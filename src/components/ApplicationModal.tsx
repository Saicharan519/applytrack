import { useMemo, useState, type FormEvent } from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Info, Plus, X } from 'lucide-react';
import {
  JOB_TYPE_LABELS,
  STATUS_LIST,
  STATUS_MAP,
  WORK_MODE_LABELS,
  type ApplicationStatus,
  type JobApplication,
  type JobType,
  type WorkMode,
} from '../types/application';
import {
  findMatches,
  formatShortDate,
  getCurrentTimeHHMM,
  getTodayISO,
  normalizeCompanyName,
} from '../lib/normalize';

interface ApplicationModalProps {
  existing?: JobApplication | null;
  initialCompanyName?: string;
  applications: JobApplication[];
  portals: string[];
  onAddPortal: (portal: string) => void;
  onSave: (data: Omit<JobApplication, 'id' | 'updatedAt' | 'history'>, existingId?: string) => void;
  onClose: () => void;
}

export function ApplicationModal({
  existing,
  initialCompanyName = '',
  applications,
  portals,
  onAddPortal,
  onSave,
  onClose,
}: ApplicationModalProps) {
  const [companyName, setCompanyName] = useState(existing?.companyName || initialCompanyName);
  const [role, setRole] = useState(existing?.role || '');
  const [sourcePortal, setSourcePortal] = useState(existing?.sourcePortal || portals[0] || 'Internshala');
  const [status, setStatus] = useState<ApplicationStatus>(existing?.status || 'applied');
  const [jobType, setJobType] = useState<JobType>(existing?.jobType || 'internship');
  const [workMode, setWorkMode] = useState<WorkMode>(existing?.workMode || 'remote');
  const [appliedDate, setAppliedDate] = useState(existing?.appliedDate || getTodayISO());
  const [appliedTime, setAppliedTime] = useState(existing?.appliedTime || getCurrentTimeHHMM());

  // Collapsible optional fields
  const hasOptionalInitial = Boolean(
    existing?.location ||
      existing?.compensation ||
      existing?.companyUrl ||
      existing?.portalUrl ||
      existing?.deadline ||
      existing?.resumeVersion ||
      existing?.referral ||
      existing?.notes
  );
  const [showOptional, setShowOptional] = useState(hasOptionalInitial);
  const [location, setLocation] = useState(existing?.location || '');
  const [compensation, setCompensation] = useState(existing?.compensation || '');
  const [companyUrl, setCompanyUrl] = useState(existing?.companyUrl || '');
  const [portalUrl, setPortalUrl] = useState(existing?.portalUrl || '');
  const [deadline, setDeadline] = useState(existing?.deadline || '');
  const [resumeVersion, setResumeVersion] = useState(existing?.resumeVersion || '');
  const [referral, setReferral] = useState(existing?.referral || '');
  const [notes, setNotes] = useState(existing?.notes || '');

  const [newPortalName, setNewPortalName] = useState('');
  const [showAddPortal, setShowAddPortal] = useState(false);

  const matches = useMemo(
    () => findMatches(companyName, role, applications, existing?.id),
    [companyName, role, applications, existing?.id]
  );

  function handleAddCustomPortal() {
    const trimmed = newPortalName.trim();
    if (!trimmed) return;
    onAddPortal(trimmed);
    setSourcePortal(trimmed);
    setNewPortalName('');
    setShowAddPortal(false);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!companyName.trim() || !role.trim()) return;
    onSave(
      {
        companyName: companyName.trim(),
        companyKey: normalizeCompanyName(companyName),
        role: role.trim(),
        jobType,
        workMode,
        location: location.trim() || undefined,
        compensation: compensation.trim() || undefined,
        sourcePortal: sourcePortal.trim() || 'Other',
        portalUrl: portalUrl.trim() || undefined,
        companyUrl: companyUrl.trim() || undefined,
        status,
        appliedDate: appliedDate || getTodayISO(),
        appliedTime: appliedTime || getCurrentTimeHHMM(),
        deadline: deadline || undefined,
        resumeVersion: resumeVersion.trim() || undefined,
        referral: referral.trim() || undefined,
        notes: notes.trim() || undefined,
      },
      existing?.id
    );
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="modal-title">{existing ? 'Edit Application' : 'Quick Add Application'}</h2>
          <button type="button" className="icon-link" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div className="modal-body">
            {/* Live Duplicate Warning Banner */}
            {matches.exactRoleDuplicates.length > 0 && (
              <div className="dup-alert danger" role="alert">
                <div className="dup-alert-title">
                  <AlertTriangle size={15} />
                  Likely duplicate — you already applied to this role!
                </div>
                <ul className="dup-list">
                  {matches.exactRoleDuplicates.map((m) => (
                    <li key={m.id}>
                      <strong>{m.companyName}</strong> — {m.role} · via <strong>{m.sourcePortal}</strong> on{' '}
                      {formatShortDate(m.appliedDate)} ({STATUS_MAP[m.status].shortLabel})
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {matches.sameCompanyOthers.length > 0 && (
              <div className="dup-alert info" role="status">
                <div className="dup-alert-title">
                  <Info size={15} />
                  Company history — you previously applied here ({matches.sameCompanyOthers.length}×)
                </div>
                <ul className="dup-list">
                  {matches.sameCompanyOthers.map((m) => (
                    <li key={m.id}>
                      <strong>{m.companyName}</strong> — {m.role} · via <strong>{m.sourcePortal}</strong> on{' '}
                      {formatShortDate(m.appliedDate)} ({STATUS_MAP[m.status].shortLabel})
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="form-grid">
              <div className="form-field">
                <label className="form-label" htmlFor="app-company">
                  Company Name *
                </label>
                <input
                  id="app-company"
                  type="text"
                  className="form-input"
                  placeholder="e.g. Razorpay, TCS, Zoho"
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  autoFocus
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="app-role">
                  Role / Position *
                </label>
                <input
                  id="app-role"
                  type="text"
                  className="form-input"
                  placeholder="e.g. SDE Intern, Frontend Fresher"
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  required
                />
              </div>

              <div className="form-field full">
                <label className="form-label">Source Portal (Where you found it)</label>
                <div className="portal-picker">
                  {portals.map((p) => (
                    <button
                      key={p}
                      type="button"
                      className={`portal-choice ${sourcePortal === p ? 'selected' : ''}`}
                      onClick={() => setSourcePortal(p)}
                    >
                      {p}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="portal-choice"
                    onClick={() => setShowAddPortal((prev) => !prev)}
                  >
                    <Plus size={12} style={{ verticalAlign: -1 }} /> Custom
                  </button>
                </div>
                {showAddPortal && (
                  <div className="add-portal-inline">
                    <input
                      type="text"
                      className="form-input"
                      placeholder="New site name (e.g. Cutshort, Superset)"
                      value={newPortalName}
                      onChange={(e) => setNewPortalName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddCustomPortal();
                        }
                      }}
                    />
                    <button type="button" className="btn btn-secondary" onClick={handleAddCustomPortal}>
                      Add
                    </button>
                  </div>
                )}
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="app-status">
                  Status
                </label>
                <select
                  id="app-status"
                  className="form-select"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as ApplicationStatus)}
                >
                  {STATUS_LIST.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="app-date">
                  Applied Date
                </label>
                <input
                  id="app-date"
                  type="date"
                  className="form-input"
                  value={appliedDate}
                  onChange={(e) => setAppliedDate(e.target.value)}
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="app-type">
                  Job Type
                </label>
                <select
                  id="app-type"
                  className="form-select"
                  value={jobType}
                  onChange={(e) => setJobType(e.target.value as JobType)}
                >
                  {(Object.keys(JOB_TYPE_LABELS) as JobType[]).map((key) => (
                    <option key={key} value={key}>
                      {JOB_TYPE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="app-mode">
                  Work Mode
                </label>
                <select
                  id="app-mode"
                  className="form-select"
                  value={workMode}
                  onChange={(e) => setWorkMode(e.target.value as WorkMode)}
                >
                  {(Object.keys(WORK_MODE_LABELS) as WorkMode[]).map((key) => (
                    <option key={key} value={key}>
                      {WORK_MODE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <button
                type="button"
                className="expand-toggle"
                onClick={() => setShowOptional((prev) => !prev)}
              >
                {showOptional ? <ChevronUp size={15} /> : <ChevronDown size={15} />}
                {showOptional ? 'Hide optional details' : 'Add links, stipend/CTC, deadline, resume & notes'}
              </button>
            </div>

            {showOptional && (
              <div className="form-grid">
                <div className="form-field">
                  <label className="form-label" htmlFor="app-time">
                    Applied Time (shown on hover)
                  </label>
                  <input
                    id="app-time"
                    type="time"
                    className="form-input"
                    value={appliedTime}
                    onChange={(e) => setAppliedTime(e.target.value)}
                  />
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="app-location">
                    Location
                  </label>
                  <input
                    id="app-location"
                    type="text"
                    className="form-input"
                    placeholder="e.g. Bengaluru, Hyderabad, Remote"
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                  />
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="app-comp">
                    Stipend / CTC
                  </label>
                  <input
                    id="app-comp"
                    type="text"
                    className="form-input"
                    placeholder="e.g. ₹25,000/mo or 8 LPA"
                    value={compensation}
                    onChange={(e) => setCompensation(e.target.value)}
                  />
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="app-company-url">
                    Company Career URL
                  </label>
                  <input
                    id="app-company-url"
                    type="text"
                    className="form-input"
                    placeholder="https://company.com/careers"
                    value={companyUrl}
                    onChange={(e) => setCompanyUrl(e.target.value)}
                  />
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="app-portal-url">
                    Aggregator Post URL
                  </label>
                  <input
                    id="app-portal-url"
                    type="text"
                    className="form-input"
                    placeholder="https://unstop.com/..."
                    value={portalUrl}
                    onChange={(e) => setPortalUrl(e.target.value)}
                  />
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="app-deadline">
                    OA / Follow-up Deadline
                  </label>
                  <input
                    id="app-deadline"
                    type="date"
                    className="form-input"
                    value={deadline}
                    onChange={(e) => setDeadline(e.target.value)}
                  />
                </div>

                <div className="form-field">
                  <label className="form-label" htmlFor="app-resume">
                    Resume Version
                  </label>
                  <input
                    id="app-resume"
                    type="text"
                    className="form-input"
                    placeholder="e.g. SDE_Intern_v3.pdf"
                    value={resumeVersion}
                    onChange={(e) => setResumeVersion(e.target.value)}
                  />
                </div>

                <div className="form-field full">
                  <label className="form-label" htmlFor="app-referral">
                    Referral Name (optional)
                  </label>
                  <input
                    id="app-referral"
                    type="text"
                    className="form-input"
                    placeholder="Who referred you?"
                    value={referral}
                    onChange={(e) => setReferral(e.target.value)}
                  />
                </div>

                <div className="form-field full">
                  <label className="form-label" htmlFor="app-notes">
                    Notes
                  </label>
                  <textarea
                    id="app-notes"
                    className="form-textarea"
                    placeholder="Interview prep topics, round details, recruiter email…"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                  />
                </div>
              </div>
            )}

            {existing && existing.history.length > 0 && (
              <div className="history-list">
                <span className="form-label">Status History</span>
                {existing.history
                  .slice()
                  .reverse()
                  .map((h, i) => (
                    <div key={i} className="history-item">
                      <span>
                        <strong>{STATUS_MAP[h.status]?.label || h.status}</strong>
                        {h.note ? ` — ${h.note}` : ''}
                      </span>
                      <span>
                        {new Date(h.date).toLocaleDateString('en-IN', {
                          day: 'numeric',
                          month: 'short',
                          year: 'numeric',
                        })}
                      </span>
                    </div>
                  ))}
              </div>
            )}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={!companyName.trim() || !role.trim()}>
              {existing ? 'Save Changes' : matches.exactRoleDuplicates.length > 0 ? 'Save Anyway' : 'Save Application'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
