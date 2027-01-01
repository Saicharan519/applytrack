import type { RefObject } from 'react';
import {
  BarChart3,
  Building2,
  CalendarClock,
  Columns3,
  Copy,
  Plus,
  Search,
  Table2,
  X,
} from 'lucide-react';
import {
  JOB_TYPE_LABELS,
  STATUS_LIST,
  WORK_MODE_LABELS,
  type ApplicationStatus,
  type JobType,
  type SortField,
  type ViewMode,
  type WorkMode,
} from '../types/application';

interface FilterBarProps {
  searchInputRef: RefObject<HTMLInputElement>;
  search: string;
  onSearchChange: (val: string) => void;
  sortBy: SortField;
  onSortChange: (val: SortField) => void;
  statusFilter: ApplicationStatus | 'all';
  onStatusFilterChange: (val: ApplicationStatus | 'all') => void;
  portalFilter: string;
  onPortalFilterChange: (val: string) => void;
  typeFilter: JobType | 'all';
  onTypeFilterChange: (val: JobType | 'all') => void;
  modeFilter: WorkMode | 'all';
  onModeFilterChange: (val: WorkMode | 'all') => void;
  multiApplyOnly: boolean;
  onToggleMultiApply: () => void;
  deadlinesOnly: boolean;
  onToggleDeadlines: () => void;
  viewMode: ViewMode;
  onViewModeChange: (mode: ViewMode) => void;
  portals: string[];
  filteredCount: number;
  totalCount: number;
  onClearFilters: () => void;
  onQuickApplyFromSearch: (companyName: string) => void;
}

export function FilterBar({
  searchInputRef,
  search,
  onSearchChange,
  sortBy,
  onSortChange,
  statusFilter,
  onStatusFilterChange,
  portalFilter,
  onPortalFilterChange,
  typeFilter,
  onTypeFilterChange,
  modeFilter,
  onModeFilterChange,
  multiApplyOnly,
  onToggleMultiApply,
  deadlinesOnly,
  onToggleDeadlines,
  viewMode,
  onViewModeChange,
  portals,
  filteredCount,
  totalCount,
  onClearFilters,
  onQuickApplyFromSearch,
}: FilterBarProps) {
  const hasFilters =
    search.trim() !== '' ||
    statusFilter !== 'all' ||
    portalFilter !== 'all' ||
    typeFilter !== 'all' ||
    modeFilter !== 'all' ||
    multiApplyOnly ||
    deadlinesOnly;

  return (
    <section className="toolbar-card" aria-label="Search, Filter and Sort">
      <div className="toolbar-top">
        <div className="search-wrap">
          <Search size={15} className="search-icon" />
          <input
            ref={searchInputRef}
            id="search-applications"
            type="text"
            className="search-input"
            placeholder="Search company, role, portal, notes… (press /)"
            value={search}
            onChange={(e) => onSearchChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && search.trim()) {
                e.preventDefault();
                onQuickApplyFromSearch(search.trim());
              }
            }}
          />
          {search && (
            <button
              type="button"
              className="search-clear"
              onClick={() => onSearchChange('')}
              aria-label="Clear search"
            >
              <X size={14} />
            </button>
          )}
        </div>

        {search.trim() && (
          <button
            type="button"
            className="btn btn-primary search-apply-btn"
            onClick={() => onQuickApplyFromSearch(search.trim())}
            title={`Add a new application for "${search.trim()}"`}
          >
            <Plus size={14} />
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Apply: {search.trim()}
            </span>
          </button>
        )}

        <select
          id="sort-select"
          className="select-ctrl"
          style={{ height: 36 }}
          value={sortBy}
          onChange={(e) => onSortChange(e.target.value as SortField)}
          aria-label="Sort applications"
        >
          <option value="appliedDate_desc">Sort: Date (Newest first)</option>
          <option value="appliedDate_asc">Sort: Date (Oldest first)</option>
          <option value="company_asc">Sort: Company (A → Z)</option>
          <option value="company_desc">Sort: Company (Z → A)</option>
          <option value="updatedAt_desc">Sort: Recently Updated</option>
          <option value="status">Sort: Status Pipeline</option>
          <option value="portal_asc">Sort: Source Portal (A → Z)</option>
          <option value="deadline_asc">Sort: Deadline (Soonest)</option>
        </select>

        <div className="view-tabs" role="tablist" aria-label="View mode">
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'table'}
            className={`view-tab ${viewMode === 'table' ? 'active' : ''}`}
            onClick={() => onViewModeChange('table')}
          >
            <Table2 size={14} /> Table
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'company'}
            className={`view-tab ${viewMode === 'company' ? 'active' : ''}`}
            onClick={() => onViewModeChange('company')}
          >
            <Building2 size={14} /> Companies
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'kanban'}
            className={`view-tab ${viewMode === 'kanban' ? 'active' : ''}`}
            onClick={() => onViewModeChange('kanban')}
          >
            <Columns3 size={14} /> Pipeline
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={viewMode === 'insights'}
            className={`view-tab ${viewMode === 'insights' ? 'active' : ''}`}
            onClick={() => onViewModeChange('insights')}
          >
            <BarChart3 size={14} /> Insights
          </button>
        </div>
      </div>

      <div className="toolbar-filters">
        <select
          id="filter-status"
          className="select-ctrl"
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value as ApplicationStatus | 'all')}
          aria-label="Filter by status"
        >
          <option value="all">All Statuses</option>
          {STATUS_LIST.map((s) => (
            <option key={s.id} value={s.id}>
              {s.label}
            </option>
          ))}
        </select>

        <select
          id="filter-portal"
          className="select-ctrl"
          value={portalFilter}
          onChange={(e) => onPortalFilterChange(e.target.value)}
          aria-label="Filter by source portal"
        >
          <option value="all">All Portals</option>
          {portals.map((p) => (
            <option key={p} value={p}>
              {p}
            </option>
          ))}
        </select>

        <select
          id="filter-type"
          className="select-ctrl"
          value={typeFilter}
          onChange={(e) => onTypeFilterChange(e.target.value as JobType | 'all')}
          aria-label="Filter by job type"
        >
          <option value="all">All Types</option>
          {(Object.keys(JOB_TYPE_LABELS) as JobType[]).map((key) => (
            <option key={key} value={key}>
              {JOB_TYPE_LABELS[key]}
            </option>
          ))}
        </select>

        <select
          id="filter-mode"
          className="select-ctrl"
          value={modeFilter}
          onChange={(e) => onModeFilterChange(e.target.value as WorkMode | 'all')}
          aria-label="Filter by work mode"
        >
          <option value="all">All Modes</option>
          {(Object.keys(WORK_MODE_LABELS) as WorkMode[]).map((key) => (
            <option key={key} value={key}>
              {WORK_MODE_LABELS[key]}
            </option>
          ))}
        </select>

        <button
          type="button"
          className={`chip-toggle ${multiApplyOnly ? 'active' : ''}`}
          onClick={onToggleMultiApply}
        >
          <Copy size={12} /> Multi-applied only
        </button>

        <button
          type="button"
          className={`chip-toggle ${deadlinesOnly ? 'active' : ''}`}
          onClick={onToggleDeadlines}
        >
          <CalendarClock size={12} /> Upcoming deadlines
        </button>

        <div className="filter-meta">
          <span>
            Showing <strong>{filteredCount}</strong> of {totalCount}
          </span>
          {hasFilters && (
            <button type="button" className="btn btn-ghost btn-sm" onClick={onClearFilters}>
              Reset
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
