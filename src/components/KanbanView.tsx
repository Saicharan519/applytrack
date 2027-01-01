import { useState } from 'react';
import {
  KANBAN_COLUMNS,
  STATUS_MAP,
  getPortalStyle,
  type ApplicationStatus,
  type JobApplication,
} from '../types/application';
import { formatShortDate } from '../lib/normalize';

interface KanbanViewProps {
  applications: JobApplication[];
  companyCounts: Map<string, number>;
  onStatusChange: (id: string, status: ApplicationStatus) => void;
  onEdit: (app: JobApplication) => void;
}

export function KanbanView({ applications, companyCounts, onStatusChange, onEdit }: KanbanViewProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [overCol, setOverCol] = useState<string | null>(null);

  return (
    <div className="kanban-board">
      {KANBAN_COLUMNS.map((col) => {
        const items = applications.filter((a) => STATUS_MAP[a.status].column === col.id);
        return (
          <div
            key={col.id}
            className={`kanban-col ${overCol === col.id ? 'drag-over' : ''}`}
            onDragOver={(e) => {
              e.preventDefault();
              setOverCol(col.id);
            }}
            onDragLeave={() => setOverCol(null)}
            onDrop={(e) => {
              e.preventDefault();
              setOverCol(null);
              const id = e.dataTransfer.getData('text/plain') || draggingId;
              if (id) onStatusChange(id, col.defaultStatus);
              setDraggingId(null);
            }}
          >
            <div className="kanban-col-header">
              <span className="kanban-col-title">{col.title}</span>
              <span className="kanban-count">{items.length}</span>
            </div>

            {items.map((app) => {
              const portalStyle = getPortalStyle(app.sourcePortal);
              const count = companyCounts.get(app.companyKey) || 1;
              return (
                <div
                  key={app.id}
                  className="kanban-card"
                  draggable
                  onDragStart={(e) => {
                    setDraggingId(app.id);
                    e.dataTransfer.setData('text/plain', app.id);
                  }}
                  onDragEnd={() => {
                    setDraggingId(null);
                    setOverCol(null);
                  }}
                  onClick={() => onEdit(app)}
                >
                  <div className="kanban-card-top">
                    <span className="kanban-card-company">{app.companyName}</span>
                    {count > 1 && <span className="multi-badge">{count}×</span>}
                  </div>
                  <div className="kanban-card-role">{app.role}</div>
                  <div className="kanban-card-footer">
                    <span
                      className="portal-pill"
                      style={{
                        backgroundColor: portalStyle.bg,
                        color: portalStyle.fg,
                        borderColor: portalStyle.border,
                        fontSize: 10.5,
                        padding: '1px 7px',
                      }}
                    >
                      {app.sourcePortal}
                    </span>
                    <span>{formatShortDate(app.appliedDate).replace(/ \d{4}$/, '')}</span>
                  </div>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}
