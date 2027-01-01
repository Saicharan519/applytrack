import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Briefcase,
  CheckCircle2,
  Database,
  Moon,
  Plus,
  Sun,
} from 'lucide-react';
import {
  STATUS_MAP,
  type ApplicationStatus,
  type JobApplication,
  type JobType,
  type SortField,
  type ViewMode,
  type WorkMode,
} from './types/application';
import {
  generateId,
  loadState,
  loadTheme,
  mergeUniquePortals,
  saveApplications,
  savePortals,
  saveTheme,
  type ThemeMode,
} from './lib/storage';
import { createSampleApplications } from './lib/sampleData';
import { daysUntil } from './lib/normalize';
import { StatsStrip } from './components/StatsStrip';
import { FilterBar } from './components/FilterBar';
import { TableView } from './components/TableView';
import { CompanyView } from './components/CompanyView';
import { KanbanView } from './components/KanbanView';
import { InsightsView } from './components/InsightsView';
import { ApplicationModal } from './components/ApplicationModal';
import { DataToolsModal } from './components/DataToolsModal';

export default function App() {
  const initial = useMemo(() => loadState(), []);
  const [applications, setApplications] = useState<JobApplication[]>(() =>
    initial.hasInitialized ? initial.applications : createSampleApplications()
  );
  const [portals, setPortals] = useState<string[]>(initial.portals);
  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [isShowingSampleBanner, setIsShowingSampleBanner] = useState(!initial.hasInitialized);

  // Filters & view state
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortField>('appliedDate_desc');
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | 'all'>('all');
  const [portalFilter, setPortalFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<JobType | 'all'>('all');
  const [modeFilter, setModeFilter] = useState<WorkMode | 'all'>('all');
  const [multiApplyOnly, setMultiApplyOnly] = useState(false);
  const [deadlinesOnly, setDeadlinesOnly] = useState(false);

  // Modals & toast
  const [modalOpen, setModalOpen] = useState(false);
  const [editingApp, setEditingApp] = useState<JobApplication | null>(null);
  const [initialCompanyName, setInitialCompanyName] = useState('');
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Persist changes
  useEffect(() => {
    saveApplications(applications);
  }, [applications]);

  useEffect(() => {
    savePortals(portals);
  }, [portals]);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    saveTheme(theme);
  }, [theme]);

  // Keyboard shortcuts: N = new application, / = search, Esc = close modals
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT' ||
        target?.isContentEditable;

      if (e.key === 'Escape') {
        setModalOpen(false);
        setEditingApp(null);
        setDataModalOpen(false);
        return;
      }

      if (isTyping || modalOpen || dataModalOpen) return;

      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setEditingApp(null);
        setModalOpen(true);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen, dataModalOpen]);

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2600);
  }

  // Normalized company application counts
  const companyCounts = useMemo(() => {
    const map = new Map<string, number>();
    for (const app of applications) {
      map.set(app.companyKey, (map.get(app.companyKey) || 0) + 1);
    }
    return map;
  }, [applications]);

  // Filter & sort applications
  const filteredApps = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = applications.filter((app) => {
      if (statusFilter !== 'all' && app.status !== statusFilter) return false;
      if (portalFilter !== 'all' && app.sourcePortal !== portalFilter) return false;
      if (typeFilter !== 'all' && app.jobType !== typeFilter) return false;
      if (modeFilter !== 'all' && app.workMode !== modeFilter) return false;
      if (multiApplyOnly && (companyCounts.get(app.companyKey) || 0) < 2) return false;
      if (deadlinesOnly) {
        if (!app.deadline) return false;
        if (app.status === 'rejected' || app.status === 'withdrawn' || app.status === 'offer') return false;
        const d = daysUntil(app.deadline);
        if (d === null || d > 7 || d < -1) return false;
      }
      if (q) {
        const haystack = [
          app.companyName,
          app.companyKey,
          app.role,
          app.sourcePortal,
          app.location,
          app.compensation,
          app.resumeVersion,
          app.referral,
          app.notes,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return list.sort((a, b) => {
      switch (sortBy) {
        case 'appliedDate_desc':
          return (
            b.appliedDate.localeCompare(a.appliedDate) ||
            a.companyName.localeCompare(b.companyName, undefined, { sensitivity: 'base' }) ||
            a.role.localeCompare(b.role, undefined, { sensitivity: 'base' })
          );
        case 'appliedDate_asc':
          return (
            a.appliedDate.localeCompare(b.appliedDate) ||
            a.companyName.localeCompare(b.companyName, undefined, { sensitivity: 'base' }) ||
            a.role.localeCompare(b.role, undefined, { sensitivity: 'base' })
          );
        case 'company_asc':
          return a.companyName.localeCompare(b.companyName, undefined, { sensitivity: 'base' });
        case 'company_desc':
          return b.companyName.localeCompare(a.companyName, undefined, { sensitivity: 'base' });
        case 'updatedAt_desc':
          return b.updatedAt.localeCompare(a.updatedAt);
        case 'status':
          return STATUS_MAP[a.status].order - STATUS_MAP[b.status].order;
        case 'portal_asc':
          return a.sourcePortal.localeCompare(b.sourcePortal);
        case 'deadline_asc': {
          const da = a.deadline || '9999-12-31';
          const db = b.deadline || '9999-12-31';
          return da.localeCompare(db);
        }
        default:
          return 0;
      }
    });
  }, [
    applications,
    search,
    sortBy,
    statusFilter,
    portalFilter,
    typeFilter,
    modeFilter,
    multiApplyOnly,
    deadlinesOnly,
    companyCounts,
  ]);

  function handleSaveApplication(
    data: Omit<JobApplication, 'id' | 'updatedAt' | 'history'>,
    existingId?: string
  ) {
    const nowIso = new Date().toISOString();
    setPortals((prev) => mergeUniquePortals(prev, [data.sourcePortal]));

    if (existingId) {
      setApplications((prev) =>
        prev.map((app) => {
          if (app.id !== existingId) return app;
          const statusChanged = app.status !== data.status;
          return {
            ...app,
            ...data,
            updatedAt: nowIso,
            history: statusChanged
              ? [...app.history, { status: data.status, date: nowIso }]
              : app.history,
          };
        })
      );
      showToast(`Updated ${data.companyName}`);
    } else {
      const newApp: JobApplication = {
        ...data,
        id: generateId(),
        updatedAt: nowIso,
        history: [{ status: data.status, date: nowIso, note: `Logged via ${data.sourcePortal}` }],
      };
      setApplications((prev) => [newApp, ...prev]);
      showToast(`Saved ${data.companyName} — ${data.role}`);
    }
    setModalOpen(false);
    setEditingApp(null);
  }

  function handleStatusChange(id: string, status: ApplicationStatus) {
    const nowIso = new Date().toISOString();
    setApplications((prev) =>
      prev.map((app) => {
        if (app.id !== id || app.status === status) return app;
        return {
          ...app,
          status,
          updatedAt: nowIso,
          history: [...app.history, { status, date: nowIso }],
        };
      })
    );
    showToast(`Status updated to ${STATUS_MAP[status].shortLabel}`);
  }

  function handleDelete(app: JobApplication) {
    setApplications((prev) => prev.filter((item) => item.id !== app.id));
    showToast(`Removed ${app.companyName} — ${app.role}`);
  }

  function handleAddPortal(portal: string) {
    setPortals((prev) => mergeUniquePortals(prev, [portal]));
  }

  function handleClearFilters() {
    setSearch('');
    setStatusFilter('all');
    setPortalFilter('all');
    setTypeFilter('all');
    setModeFilter('all');
    setMultiApplyOnly(false);
    setDeadlinesOnly(false);
  }

  function handleImport(newApps: JobApplication[], newPortals: string[]) {
    if (newPortals.length > 0) setPortals((prev) => mergeUniquePortals(prev, newPortals));
    setApplications((prev) => [...newApps, ...prev]);
    setIsShowingSampleBanner(false);
    showToast(`Imported ${newApps.length} application${newApps.length === 1 ? '' : 's'}`);
  }

  function handleLoadSample() {
    setApplications(createSampleApplications());
    setIsShowingSampleBanner(true);
    showToast('Loaded sample applications');
  }

  function handleClearAll() {
    setApplications([]);
    setIsShowingSampleBanner(false);
    handleClearFilters();
    showToast('Cleared all applications');
  }

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-inner">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              <Briefcase size={18} />
            </div>
            <div className="brand-text">
              <h1>ApplyTrack</h1>
              <p>Internship &amp; Fresher Application Tracker</p>
            </div>
          </div>

          <div className="header-actions">
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => setDataModalOpen(true)}
              title="Export CSV/JSON or Import backup"
            >
              <Database size={14} />
              <span>Backup / Import</span>
            </button>

            <button
              type="button"
              className="btn btn-secondary btn-icon"
              onClick={() => setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))}
              aria-label="Toggle dark mode"
              title="Toggle light / dark theme"
            >
              {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
            </button>

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setEditingApp(null);
                setModalOpen(true);
              }}
            >
              <Plus size={15} />
              <span>Quick Add</span>
              <span className="kbd-hint">N</span>
            </button>
          </div>
        </div>
      </header>

      <main className="main-content">
        {isShowingSampleBanner && (
          <div className="notice-banner" role="status">
            <span>
              <strong>Sample preview loaded</strong> — explore sorting, duplicate alerts (try adding{' '}
              <em>Razorpay — SDE Intern</em>), Company grouping, and Insights. Saved automatically in your browser.
            </span>
            <div className="notice-actions">
              <button type="button" className="btn btn-secondary btn-sm" onClick={handleClearAll}>
                Clear Samples &amp; Start Fresh
              </button>
              <button
                type="button"
                className="btn btn-ghost btn-sm"
                onClick={() => setIsShowingSampleBanner(false)}
              >
                Dismiss
              </button>
            </div>
          </div>
        )}

        <StatsStrip
          applications={applications}
          multiApplyOnly={multiApplyOnly}
          onToggleMultiApply={() => setMultiApplyOnly((v) => !v)}
          deadlinesOnly={deadlinesOnly}
          onToggleDeadlines={() => setDeadlinesOnly((v) => !v)}
        />

        <FilterBar
          searchInputRef={searchInputRef}
          search={search}
          onSearchChange={setSearch}
          sortBy={sortBy}
          onSortChange={setSortBy}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          portalFilter={portalFilter}
          onPortalFilterChange={setPortalFilter}
          typeFilter={typeFilter}
          onTypeFilterChange={setTypeFilter}
          modeFilter={modeFilter}
          onModeFilterChange={setModeFilter}
          multiApplyOnly={multiApplyOnly}
          onToggleMultiApply={() => setMultiApplyOnly((v) => !v)}
          deadlinesOnly={deadlinesOnly}
          onToggleDeadlines={() => setDeadlinesOnly((v) => !v)}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          portals={portals}
          filteredCount={filteredApps.length}
          totalCount={applications.length}
          onClearFilters={handleClearFilters}
          onQuickApplyFromSearch={(company) => {
            setEditingApp(null);
            setInitialCompanyName(company);
            setModalOpen(true);
          }}
        />

        {viewMode === 'insights' ? (
          <InsightsView applications={applications} />
        ) : filteredApps.length === 0 ? (
          <div className="table-card">
            <div className="empty-state">
              <h3>
                {applications.length === 0
                  ? 'No applications tracked yet'
                  : search.trim()
                  ? `No record found for "${search.trim()}"`
                  : 'No matching applications'}
              </h3>
              <p>
                {applications.length === 0
                  ? 'Click Quick Add (or press N) to log your first internship or fresher job application.'
                  : search.trim()
                  ? 'Looks like you have not applied yet — add it right now with the company name pre-filled.'
                  : 'Try adjusting your search or resetting the active filters.'}
              </p>
              <div className="data-actions-row" style={{ marginTop: 6 }}>
                {applications.length === 0 ? (
                  <>
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => {
                        setEditingApp(null);
                        setInitialCompanyName('');
                        setModalOpen(true);
                      }}
                    >
                      <Plus size={14} /> Add First Application
                    </button>
                    <button type="button" className="btn btn-secondary" onClick={handleLoadSample}>
                      Load Sample Data
                    </button>
                  </>
                ) : (
                  <>
                    {search.trim() && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => {
                          setEditingApp(null);
                          setInitialCompanyName(search.trim());
                          setModalOpen(true);
                        }}
                      >
                        <Plus size={14} /> Apply: {search.trim()}
                      </button>
                    )}
                    <button type="button" className="btn btn-secondary" onClick={handleClearFilters}>
                      Reset Filters
                    </button>
                  </>
                )}
              </div>
            </div>
          </div>
        ) : viewMode === 'table' ? (
          <TableView
            applications={filteredApps}
            companyCounts={companyCounts}
            sortBy={sortBy}
            onSortChange={setSortBy}
            onStatusChange={handleStatusChange}
            onEdit={(app) => {
              setEditingApp(app);
              setInitialCompanyName('');
              setModalOpen(true);
            }}
            onDelete={handleDelete}
            onFilterCompany={(companyName) => {
              setSearch(companyName);
              setViewMode('table');
            }}
          />
        ) : viewMode === 'company' ? (
          <CompanyView
            applications={filteredApps}
            onStatusChange={handleStatusChange}
            onEdit={(app) => {
              setEditingApp(app);
              setInitialCompanyName('');
              setModalOpen(true);
            }}
            onDelete={handleDelete}
          />
        ) : (
          <KanbanView
            applications={filteredApps}
            companyCounts={companyCounts}
            onStatusChange={handleStatusChange}
            onEdit={(app) => {
              setEditingApp(app);
              setInitialCompanyName('');
              setModalOpen(true);
            }}
          />
        )}
      </main>

      {modalOpen && (
        <ApplicationModal
          existing={editingApp}
          initialCompanyName={initialCompanyName}
          applications={applications}
          portals={portals}
          onAddPortal={handleAddPortal}
          onSave={(data, existingId) => {
            handleSaveApplication(data, existingId);
            setInitialCompanyName('');
          }}
          onClose={() => {
            setModalOpen(false);
            setEditingApp(null);
            setInitialCompanyName('');
          }}
        />
      )}

      {dataModalOpen && (
        <DataToolsModal
          applications={applications}
          portals={portals}
          onImport={handleImport}
          onLoadSample={handleLoadSample}
          onClearAll={handleClearAll}
          onClose={() => setDataModalOpen(false)}
        />
      )}

      {toast && (
        <div className="toast" role="status" aria-live="polite">
          <CheckCircle2 size={15} />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
}
