import { useRef, useState, type ChangeEvent } from 'react';
import { Download, FileSpreadsheet, FileJson, Sparkles, Trash2, Upload, X } from 'lucide-react';
import type { JobApplication } from '../types/application';
import { exportToCSV, exportToJSON, parseImportFile } from '../lib/storage';
import { findMatches } from '../lib/normalize';

interface DataToolsModalProps {
  applications: JobApplication[];
  portals: string[];
  onImport: (newApps: JobApplication[], newPortals: string[]) => void;
  onLoadSample: () => void;
  onClearAll: () => void;
  onClose: () => void;
}

interface PendingImport {
  apps: JobApplication[];
  portals: string[];
  duplicateCount: number;
  freshApps: JobApplication[];
  filename: string;
}

export function DataToolsModal({
  applications,
  portals,
  onImport,
  onLoadSample,
  onClearAll,
  onClose,
}: DataToolsModalProps) {
  const fileRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<PendingImport | null>(null);

  async function handleFileSelect(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    try {
      const text = await file.text();
      const parsed = parseImportFile(text, file.name);
      if (parsed.applications.length === 0) {
        setError('No valid applications found in this file. Make sure it has Company and Role columns.');
        return;
      }
      const freshApps: JobApplication[] = [];
      let duplicateCount = 0;
      for (const candidate of parsed.applications) {
        const match = findMatches(candidate.companyName, candidate.role, applications);
        if (match.exactRoleDuplicates.length > 0) {
          duplicateCount += 1;
        } else {
          freshApps.push(candidate);
        }
      }
      setPending({
        apps: parsed.applications,
        portals: parsed.portals,
        duplicateCount,
        freshApps,
        filename: file.name,
      });
    } catch {
      setError('Could not parse this file. Please upload a valid CSV or JSON export.');
    }
    e.target.value = '';
  }

  return (
    <div className="modal-backdrop" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="data-modal-title">
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h2 id="data-modal-title">Backup, Export &amp; Import</h2>
          <button type="button" className="icon-link" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <div className="modal-body">
          <div className="data-section">
            <h4>Export Your Records</h4>
            <p>Download a spreadsheet (CSV) for Excel / Google Sheets, or a full backup (JSON) including status history.</p>
            <div className="data-actions-row">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => exportToCSV(applications)}
                disabled={applications.length === 0}
              >
                <FileSpreadsheet size={15} /> Export CSV
              </button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => exportToJSON(applications, portals)}
                disabled={applications.length === 0}
              >
                <FileJson size={15} /> Export JSON Backup
              </button>
            </div>
          </div>

          <div className="data-section">
            <h4>Import from CSV or JSON</h4>
            <p>Import an existing sheet or backup file. Duplicates are detected before merging.</p>
            <input
              ref={fileRef}
              type="file"
              accept=".csv,.json,text/csv,application/json"
              style={{ display: 'none' }}
              onChange={handleFileSelect}
            />
            <div className="data-actions-row">
              <button type="button" className="btn btn-primary" onClick={() => fileRef.current?.click()}>
                <Upload size={15} /> Choose File
              </button>
            </div>
            {error && (
              <div className="dup-alert danger" role="alert">
                {error}
              </div>
            )}
            {pending && (
              <div className="dup-alert info" role="status">
                <div className="dup-alert-title">
                  <Download size={14} />
                  Ready to import from {pending.filename}
                </div>
                <div>
                  Found <strong>{pending.apps.length}</strong> rows ·{' '}
                  <strong>{pending.freshApps.length}</strong> new ·{' '}
                  <strong>{pending.duplicateCount}</strong> likely duplicate(s).
                </div>
                <div className="data-actions-row" style={{ marginTop: 4 }}>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => {
                      onImport(pending.freshApps, pending.portals);
                      setPending(null);
                      onClose();
                    }}
                    disabled={pending.freshApps.length === 0}
                  >
                    Import {pending.freshApps.length} New Only
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      onImport(pending.apps, pending.portals);
                      setPending(null);
                      onClose();
                    }}
                  >
                    Import All ({pending.apps.length})
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setPending(null)}>
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="data-section">
            <h4>Sample Data &amp; Reset</h4>
            <p>
              Load realistic examples across Hiredoor, CareerLift, FreshersHunt, Internshala, Unstop, and Wellfound — or clear everything to start fresh.
            </p>
            <div className="data-actions-row">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  onLoadSample();
                  onClose();
                }}
              >
                <Sparkles size={15} /> Load Sample Data
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  onClearAll();
                  onClose();
                }}
                disabled={applications.length === 0}
              >
                <Trash2 size={15} /> Clear All Data
              </button>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
