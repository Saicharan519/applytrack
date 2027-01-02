import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  CheckCircle2,
  Database,
  Link2,
  LogIn,
  LogOut,
  Moon,
  Plus,
  Sun,
} from 'lucide-react';
import appIcon from './assets/icon128.png';
import {
  DEFAULT_PORTALS,
  DEFAULT_PROFILE_LINKS,
  STATUS_MAP,
  type ApplicationStatus,
  type JobApplication,
  type JobType,
  type ProfileLinks,
  type SortField,
  type ViewMode,
  type WorkMode,
} from './types/application';
import {
  generateId,
  mergeUniquePortals,
  type ThemeMode,
} from './lib/storage';
import { auth, signInWithGoogle, signOutUser } from './lib/firebase';
import {
  batchDeleteApplications,
  batchSaveApplications,
  deleteApplicationDoc,
  saveApplicationDoc,
  saveUserPrefsDoc,
  subscribeApplications,
  subscribeUserPrefs,
} from './lib/firestoreStore';
import { createSampleApplications } from './lib/sampleData';
import { daysUntil, getTodayISO } from './lib/normalize';
import { StatsStrip } from './components/StatsStrip';
import { FilterBar } from './components/FilterBar';
import { TableView } from './components/TableView';
import { CompanyView } from './components/CompanyView';
import { KanbanView } from './components/KanbanView';
import { InsightsView } from './components/InsightsView';
import { ApplicationModal } from './components/ApplicationModal';
import { DataToolsModal } from './components/DataToolsModal';
import { ProfileLinksModal } from './components/ProfileLinksModal';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [showOpenInBrowser, setShowOpenInBrowser] = useState(false);

  const [applications, setApplications] = useState<JobApplication[]>([]);
  const [portals, setPortals] = useState<string[]>([...DEFAULT_PORTALS]);
  const [profileLinks, setProfileLinks] = useState<ProfileLinks>({ ...DEFAULT_PROFILE_LINKS });
  const [theme, setTheme] = useState<ThemeMode>('light');
  const [syncLoading, setSyncLoading] = useState(false);

  // Filters & view state
  const [viewMode, setViewMode] = useState<ViewMode>('table');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortField>('appliedDate_desc');
  const [statusFilter, setStatusFilter] = useState<ApplicationStatus | 'all'>('all');
  const [portalFilter, setPortalFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<JobType | 'all'>('all');
  const [modeFilter, setModeFilter] = useState<WorkMode | 'all'>('all');
  const [multiApplyOnly, setMultiApplyOnly] = useState(false);
  const [todayOnly, setTodayOnly] = useState(false);
  const [deadlinesOnly, setDeadlinesOnly] = useState(false);

  // Modals & toast
  const [modalOpen, setModalOpen] = useState(false);
  const [editingApp, setEditingApp] = useState<JobApplication | null>(null);
  const [initialCompanyName, setInitialCompanyName] = useState('');
  const [dataModalOpen, setDataModalOpen] = useState(false);
  const [linksModalOpen, setLinksModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // Auth listener & owner-scoped real-time subscriptions
  useEffect(() => {
    let unsubApps: (() => void) | null = null;
    let unsubPrefs: (() => void) | null = null;

    const unsubAuth = onAuthStateChanged(auth, (nextUser) => {
      unsubApps?.();
      unsubPrefs?.();
      unsubApps = null;
      unsubPrefs = null;

      setUser(nextUser);
      setAuthReady(true);

      if (!nextUser) {
        setApplications([]);
        setPortals([...DEFAULT_PORTALS]);
        setProfileLinks({ ...DEFAULT_PROFILE_LINKS });
        setSyncLoading(false);
        return;
      }

      setAuthError(null);
      setShowOpenInBrowser(false);
      setSyncLoading(true);

      unsubApps = subscribeApplications(
        nextUser.uid,
        (apps) => {
          setApplications(apps);
          setSyncLoading(false);
        },
        (err) => {
          setSyncLoading(false);
          setAuthError(`Could not sync applications: ${err.message}`);
        }
      );

      unsubPrefs = subscribeUserPrefs(nextUser.uid, (prefs) => {
        setPortals(mergeUniquePortals(DEFAULT_PORTALS, prefs.portals));
        setTheme(prefs.theme);
        setProfileLinks(prefs.profileLinks);
      });
    });

    return () => {
      unsubApps?.();
      unsubPrefs?.();
      unsubAuth();
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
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
        setInitialCompanyName('');
        setDataModalOpen(false);
        setLinksModalOpen(false);
        return;
      }

      if (isTyping || modalOpen || dataModalOpen || linksModalOpen) return;

      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setEditingApp(null);
        setInitialCompanyName('');
        setModalOpen(true);
      }
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [modalOpen, dataModalOpen, linksModalOpen]);

  function showToast(msg: string) {
    setToast(msg);
    window.setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  }

  async function ensureSignedIn(): Promise<User | null> {
    if (auth.currentUser) return auth.currentUser;
    try {
      setAuthError(null);
      const result = await signInWithGoogle();
      return result.user;
    } catch (err: unknown) {
      const code = (err as { code?: string })?.code || '';
      const isEmbedded = typeof window !== 'undefined' && window.self !== window.top;
      if (
        isEmbedded ||
        code === 'auth/popup-blocked' ||
        code === 'auth/popup-closed-by-user' ||
        code === 'auth/cancelled-popup-request' ||
        code === 'auth/unauthorized-domain'
      ) {
        setShowOpenInBrowser(true);
        setAuthError(
          code === 'auth/unauthorized-domain'
            ? 'This domain is still being authorized for Google Sign-In. Please reload in a minute or open in your browser.'
            : 'Please allow the sign-in popup or open ApplyTrack in a new browser tab to sign in.'
        );
      } else {
        setAuthError('Sign-in was canceled or failed. Please try again.');
      }
      return null;
    }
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
      if (todayOnly && app.appliedDate !== getTodayISO()) return false;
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
    todayOnly,
    deadlinesOnly,
    companyCounts,
  ]);

  async function handleSaveApplication(
    data: Omit<JobApplication, 'id' | 'updatedAt' | 'history'>,
    existingId?: string
  ) {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;

    const nowIso = new Date().toISOString();
    const updatedPortals = mergeUniquePortals(portals, [data.sourcePortal]);
    if (updatedPortals.length !== portals.length) {
      setPortals(updatedPortals);
      void saveUserPrefsDoc(activeUser.uid, updatedPortals, theme, profileLinks);
    }

    try {
      if (existingId) {
        const prev = applications.find((a) => a.id === existingId);
        const statusChanged = prev && prev.status !== data.status;
        const nextApp: JobApplication = {
          ...(prev || ({} as JobApplication)),
          ...data,
          id: existingId,
          updatedAt: nowIso,
          history: prev
            ? statusChanged
              ? [...prev.history, { status: data.status, date: nowIso }]
              : prev.history
            : [{ status: data.status, date: nowIso }],
        };
        await saveApplicationDoc(activeUser.uid, nextApp);
        showToast(`Updated ${data.companyName}`);
      } else {
        const newApp: JobApplication = {
          ...data,
          id: generateId(),
          updatedAt: nowIso,
          history: [{ status: data.status, date: nowIso, note: `Logged via ${data.sourcePortal}` }],
        };
        await saveApplicationDoc(activeUser.uid, newApp);
        showToast(`Saved ${data.companyName} — ${data.role}`);
      }
      setModalOpen(false);
      setEditingApp(null);
      setInitialCompanyName('');
      setSearch('');
    } catch {
      showToast('Failed to save application. Please try again.');
    }
  }

  async function handleStatusChange(id: string, status: ApplicationStatus) {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    const prev = applications.find((a) => a.id === id);
    if (!prev || prev.status === status) return;
    const nowIso = new Date().toISOString();
    const updated: JobApplication = {
      ...prev,
      status,
      updatedAt: nowIso,
      history: [...prev.history, { status, date: nowIso }],
    };
    try {
      await saveApplicationDoc(activeUser.uid, updated);
      showToast(`Status updated to ${STATUS_MAP[status].shortLabel}`);
    } catch {
      showToast('Failed to update status.');
    }
  }

  async function handleDelete(app: JobApplication) {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    try {
      await deleteApplicationDoc(app.id);
      showToast(`Removed ${app.companyName} — ${app.role}`);
    } catch {
      showToast('Failed to delete application.');
    }
  }

  async function handleAddPortal(portal: string) {
    const nextPortals = mergeUniquePortals(portals, [portal]);
    setPortals(nextPortals);
    if (user) {
      try {
        await saveUserPrefsDoc(user.uid, nextPortals, theme, profileLinks);
      } catch {
        // Error already logged
      }
    }
  }

  async function handleToggleTheme() {
    const nextTheme: ThemeMode = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    if (user) {
      try {
        await saveUserPrefsDoc(user.uid, portals, nextTheme, profileLinks);
      } catch {
        // Error already logged
      }
    }
  }

  async function handleSaveProfileLinks(nextLinks: ProfileLinks) {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    setProfileLinks(nextLinks);
    try {
      await saveUserPrefsDoc(activeUser.uid, portals, theme, nextLinks);
      setLinksModalOpen(false);
      showToast('Profile links saved & synced');
    } catch {
      showToast('Failed to save profile links.');
    }
  }

  function handleClearFilters() {
    setSearch('');
    setStatusFilter('all');
    setPortalFilter('all');
    setTypeFilter('all');
    setModeFilter('all');
    setMultiApplyOnly(false);
    setTodayOnly(false);
    setDeadlinesOnly(false);
  }

  async function handleImport(newApps: JobApplication[], newPortals: string[]) {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    try {
      if (newPortals.length > 0) {
        const merged = mergeUniquePortals(portals, newPortals);
        setPortals(merged);
        await saveUserPrefsDoc(activeUser.uid, merged, theme, profileLinks);
      }
      await batchSaveApplications(activeUser.uid, newApps);
      showToast(`Imported ${newApps.length} application${newApps.length === 1 ? '' : 's'}`);
    } catch {
      showToast('Import failed. Please try again.');
    }
  }

  async function handleLoadSample() {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    try {
      await batchSaveApplications(activeUser.uid, createSampleApplications());
      showToast('Loaded sample applications to your account');
    } catch {
      showToast('Could not load sample data.');
    }
  }

  async function handleClearAll() {
    const activeUser = await ensureSignedIn();
    if (!activeUser) return;
    try {
      await batchDeleteApplications(applications.map((a) => a.id));
      handleClearFilters();
      showToast('Cleared all applications');
    } catch {
      showToast('Could not clear applications.');
    }
  }

  const standaloneUrl = typeof window !== 'undefined' ? window.location.href : '/';
  const userInitial = (user?.displayName || user?.email || 'U').slice(0, 1).toUpperCase();

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="header-inner">
          <div className="brand">
            <div className="brand-mark" aria-hidden="true">
              <img src={appIcon} alt="ApplyTrack" />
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
              onClick={() => setLinksModalOpen(true)}
              title="Edit LinkedIn, GitHub, LeetCode & Portfolio quick-copy links"
            >
              <Link2 size={14} />
              <span>Links</span>
            </button>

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
              onClick={handleToggleTheme}
              aria-label="Toggle dark mode"
              title="Toggle light / dark theme"
            >
              {theme === 'light' ? <Moon size={15} /> : <Sun size={15} />}
            </button>

            {user ? (
              <div className="user-chip" title={user.email || user.displayName || 'Signed in'}>
                {user.photoURL ? (
                  <img src={user.photoURL} alt="" className="user-avatar" />
                ) : (
                  <span className="user-avatar">{userInitial}</span>
                )}
                <span>{user.displayName?.split(' ')[0] || 'Account'}</span>
                <button
                  type="button"
                  className="icon-link"
                  style={{ width: 22, height: 22 }}
                  onClick={() => void signOutUser()}
                  title="Sign out"
                  aria-label="Sign out"
                >
                  <LogOut size={13} />
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => void ensureSignedIn()}
              >
                <LogIn size={14} />
                <span>Sign in with Google</span>
              </button>
            )}

            <button
              type="button"
              className="btn btn-primary"
              onClick={() => {
                setEditingApp(null);
                setInitialCompanyName('');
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
        {authError && (
          <div className="auth-error-bar" role="alert">
            <span>{authError}</span>
            {showOpenInBrowser && (
              <a href={standaloneUrl} target="_blank" rel="noopener noreferrer">
                Open in Browser to Sign In
              </a>
            )}
          </div>
        )}

        {authReady && !user && (
          <div className="notice-banner" role="status">
            <span>
              <strong>Sign in with Google</strong> to save your applications securely and sync automatically across your laptop and phone.
            </span>
            <div className="notice-actions">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => void ensureSignedIn()}
              >
                <LogIn size={13} /> Sign in with Google
              </button>
            </div>
          </div>
        )}

        <StatsStrip
          applications={applications}
          todayOnly={todayOnly}
          onToggleTodayOnly={() => setTodayOnly((v) => !v)}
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

        {syncLoading ? (
          <div className="table-card">
            <div className="empty-state">
              <h3>Loading your applications…</h3>
              <p>Syncing your personal list from the cloud.</p>
            </div>
          </div>
        ) : viewMode === 'insights' ? (
          <InsightsView applications={applications} />
        ) : filteredApps.length === 0 ? (
          <div className="table-card">
            <div className="empty-state">
              <h3>
                {!user
                  ? 'Your personal application tracker is ready'
                  : applications.length === 0
                  ? 'No applications tracked yet'
                  : search.trim()
                  ? `No record found for "${search.trim()}"`
                  : 'No matching applications'}
              </h3>
              <p>
                {!user
                  ? 'Sign in with Google or click Quick Add (press N) to start saving your job applications across all portals.'
                  : applications.length === 0
                  ? 'Click Quick Add (or press N) to log your first internship or fresher job application.'
                  : search.trim()
                  ? 'Looks like you have not applied yet — add it right now with the company name pre-filled.'
                  : 'Try adjusting your search or resetting the active filters.'}
              </p>
              <div className="data-actions-row" style={{ marginTop: 6 }}>
                {!user ? (
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => void ensureSignedIn()}
                  >
                    <LogIn size={14} /> Sign in with Google
                  </button>
                ) : applications.length === 0 ? (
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
                    <button type="button" className="btn btn-secondary" onClick={() => void handleLoadSample()}>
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
            onStatusChange={(id, status) => void handleStatusChange(id, status)}
            onEdit={(app) => {
              setEditingApp(app);
              setInitialCompanyName('');
              setModalOpen(true);
            }}
            onDelete={(app) => void handleDelete(app)}
            onFilterCompany={(companyName) => {
              setSearch(companyName);
              setViewMode('table');
            }}
          />
        ) : viewMode === 'company' ? (
          <CompanyView
            applications={filteredApps}
            onStatusChange={(id, status) => void handleStatusChange(id, status)}
            onEdit={(app) => {
              setEditingApp(app);
              setInitialCompanyName('');
              setModalOpen(true);
            }}
            onDelete={(app) => void handleDelete(app)}
          />
        ) : (
          <KanbanView
            applications={filteredApps}
            companyCounts={companyCounts}
            onStatusChange={(id, status) => void handleStatusChange(id, status)}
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
          onAddPortal={(p) => void handleAddPortal(p)}
          onSave={(data, existingId) => void handleSaveApplication(data, existingId)}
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
          onImport={(apps, newPortals) => void handleImport(apps, newPortals)}
          onLoadSample={() => void handleLoadSample()}
          onClearAll={() => void handleClearAll()}
          onClose={() => setDataModalOpen(false)}
        />
      )}

      {linksModalOpen && (
        <ProfileLinksModal
          links={profileLinks}
          onSave={(next) => void handleSaveProfileLinks(next)}
          onClose={() => setLinksModalOpen(false)}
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
