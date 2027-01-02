import { useState, type FormEvent } from 'react';
import { Check, Copy, X } from 'lucide-react';
import type { ProfileLinks } from '../types/application';

interface ProfileLinksModalProps {
  links: ProfileLinks;
  onSave: (next: ProfileLinks) => void;
  onClose: () => void;
}

const FIELDS: { key: keyof ProfileLinks; label: string; placeholder: string }[] = [
  { key: 'linkedin', label: 'LinkedIn URL', placeholder: 'https://www.linkedin.com/in/...' },
  { key: 'github', label: 'GitHub URL', placeholder: 'https://github.com/...' },
  { key: 'leetcode', label: 'LeetCode URL', placeholder: 'https://leetcode.com/u/...' },
  { key: 'portfolio', label: 'Portfolio URL', placeholder: 'https://your-portfolio.com' },
];

export function ProfileLinksModal({ links, onSave, onClose }: ProfileLinksModalProps) {
  const [form, setForm] = useState<ProfileLinks>({ ...links });
  const [copiedKey, setCopiedKey] = useState<keyof ProfileLinks | null>(null);

  function handleCopy(key: keyof ProfileLinks) {
    const val = form[key].trim();
    if (!val) return;
    navigator.clipboard?.writeText(val).catch(() => {});
    setCopiedKey(key);
    window.setTimeout(() => {
      setCopiedKey((prev) => (prev === key ? null : prev));
    }, 1500);
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    onSave({
      linkedin: form.linkedin.trim(),
      github: form.github.trim(),
      leetcode: form.leetcode.trim(),
      portfolio: form.portfolio.trim(),
    });
  }

  return (
    <div
      className="modal-backdrop"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="links-modal-title"
    >
      <div className="modal-panel" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 500 }}>
        <div className="modal-header">
          <h2 id="links-modal-title">Quick Profile Links</h2>
          <button type="button" className="icon-link" onClick={onClose} aria-label="Close modal">
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          <div className="modal-body">
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-muted)' }}>
              Any changes you save here automatically sync to your Chrome Extension&apos;s 4 quick-copy buttons.
            </p>

            {FIELDS.map(({ key, label, placeholder }) => (
              <div key={key} className="form-field">
                <label className="form-label" htmlFor={`profile-link-${key}`}>
                  {label}
                </label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    id={`profile-link-${key}`}
                    type="url"
                    className="form-input"
                    placeholder={placeholder}
                    value={form[key]}
                    onChange={(e) => setForm((prev) => ({ ...prev, [key]: e.target.value }))}
                  />
                  <button
                    type="button"
                    className="btn btn-secondary btn-icon"
                    style={{ width: 38, height: 38, flexShrink: 0 }}
                    onClick={() => handleCopy(key)}
                    title={`Copy ${label}`}
                    disabled={!form[key].trim()}
                  >
                    {copiedKey === key ? <Check size={14} /> : <Copy size={14} />}
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="modal-footer">
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Save Links
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
