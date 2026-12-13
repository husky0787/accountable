import { useEffect, useState, type FormEvent } from 'react';
import type { Contact, ContactPayload, ContactStatus, Organization } from '../../api';
import { Modal } from '../../components/Modal';

interface ContactModalProps {
  open: boolean;
  contact: Contact | null;
  organizations: Organization[];
  onClose: () => void;
  onSubmit: (payload: ContactPayload) => Promise<void>;
}

export function ContactModal({
  open,
  contact,
  organizations,
  onClose,
  onSubmit,
}: ContactModalProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [jobTitle, setJobTitle] = useState('');
  const [organizationId, setOrganizationId] = useState('');
  const [status, setStatus] = useState<ContactStatus>('lead');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setName(contact?.name ?? '');
    setEmail(contact?.email ?? '');
    setPhone(contact?.phone ?? '');
    setJobTitle(contact?.job_title ?? '');
    setOrganizationId(contact?.organization_id ? String(contact.organization_id) : '');
    setStatus(contact?.status ?? 'lead');
    setError(null);
  }, [open, contact]);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError('Contact name is required.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        name: name.trim(),
        email: email.trim() || null,
        phone: phone.trim() || null,
        job_title: jobTitle.trim() || null,
        organization_id: organizationId ? Number(organizationId) : null,
        status,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save contact.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} title={contact ? 'Edit contact' : 'New contact'} onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <div className="form-grid">
          <div className="form-field full">
            <label htmlFor="contact-name">Full name</label>
            <input
              id="contact-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Hannah Lindqvist"
              autoFocus
            />
          </div>

          <div className="form-field">
            <label htmlFor="contact-status">Status</label>
            <select
              id="contact-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ContactStatus)}
            >
              <option value="lead">Lead</option>
              <option value="qualified">Qualified</option>
              <option value="customer">Customer</option>
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="contact-org">Organization</label>
            <select
              id="contact-org"
              value={organizationId}
              onChange={(e) => setOrganizationId(e.target.value)}
            >
              <option value="">None</option>
              {organizations.map((org) => (
                <option key={org.id} value={org.id}>
                  {org.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="contact-title">Job title</label>
            <input
              id="contact-title"
              value={jobTitle}
              onChange={(e) => setJobTitle(e.target.value)}
              placeholder="VP of Operations"
            />
          </div>

          <div className="form-field">
            <label htmlFor="contact-phone">Phone</label>
            <input
              id="contact-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="(312) 555-0142"
            />
          </div>

          <div className="form-field full">
            <label htmlFor="contact-email">Email</label>
            <input
              id="contact-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="hannah@example.com"
            />
          </div>
        </div>

        {error && <div className="form-error">{error}</div>}

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : contact ? 'Save changes' : 'Create contact'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
