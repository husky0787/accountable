import { useEffect, useState, type FormEvent } from 'react';
import type { Organization, OrganizationPayload } from '../../api';
import { Modal } from '../../components/Modal';
import { isSafeHttpUrl } from '../../format';

interface OrganizationModalProps {
  open: boolean;
  organization: Organization | null;
  onClose: () => void;
  onSubmit: (payload: OrganizationPayload) => Promise<void>;
}

export function OrganizationModal({
  open,
  organization,
  onClose,
  onSubmit,
}: OrganizationModalProps) {
  const [name, setName] = useState('');
  const [industry, setIndustry] = useState('');
  const [website, setWebsite] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(organization?.name ?? '');
    setIndustry(organization?.industry ?? '');
    setWebsite(organization?.website ?? '');
    setNotes(organization?.notes ?? '');
    setError(null);
  }, [open, organization]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError('Organization name is required.');
      return;
    }
    const trimmedWebsite = website.trim();
    if (trimmedWebsite && !isSafeHttpUrl(trimmedWebsite)) {
      setError('Website must start with http:// or https://.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        name: name.trim(),
        industry: industry.trim() || null,
        website: website.trim() || null,
        notes: notes.trim() || null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save organization.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal
      open={open}
      title={organization ? 'Edit organization' : 'New organization'}
      onClose={onClose}
    >
      <form onSubmit={handleSubmit}>
        <div className="form-grid">
          <div className="form-field full">
            <label htmlFor="org-name">Name</label>
            <input
              id="org-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Northwind Logistics"
              autoFocus
            />
          </div>

          <div className="form-field">
            <label htmlFor="org-industry">Industry</label>
            <input
              id="org-industry"
              value={industry}
              onChange={(e) => setIndustry(e.target.value)}
              placeholder="Logistics"
            />
          </div>

          <div className="form-field">
            <label htmlFor="org-website">Website</label>
            <input
              id="org-website"
              value={website}
              onChange={(e) => setWebsite(e.target.value)}
              placeholder="https://example.com"
            />
          </div>

          <div className="form-field full">
            <label htmlFor="org-notes">Notes</label>
            <textarea
              id="org-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Key context about this account..."
            />
          </div>
        </div>

        {error && <div className="form-error">{error}</div>}

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : organization ? 'Save changes' : 'Create organization'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
