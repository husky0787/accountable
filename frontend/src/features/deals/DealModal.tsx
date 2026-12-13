import { useEffect, useState, type FormEvent } from 'react';
import type { Contact, Deal, DealPayload, DealStage, Organization } from '../../api';
import { Modal } from '../../components/Modal';
import { DEAL_STAGES, STAGE_DEFAULT_PROBABILITIES, getLocalTodayIso } from '../../format';

interface DealModalProps {
  open: boolean;
  deal: Deal | null;
  defaultStage?: DealStage;
  organizations: Organization[];
  contacts: Contact[];
  onClose: () => void;
  onSubmit: (payload: DealPayload & { name: string }) => Promise<void>;
}

export function DealModal({
  open,
  deal,
  defaultStage = 'New',
  organizations,
  contacts,
  onClose,
  onSubmit,
}: DealModalProps) {
  const [name, setName] = useState('');
  const [organizationId, setOrganizationId] = useState('');
  const [contactId, setContactId] = useState('');
  const [stage, setStage] = useState<DealStage>(defaultStage);
  const [value, setValue] = useState('0');
  const [probability, setProbability] = useState(String(STAGE_DEFAULT_PROBABILITIES[defaultStage]));
  const [closeDate, setCloseDate] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const initialStage = deal?.stage ?? defaultStage;
    setName(deal?.name ?? '');
    setOrganizationId(deal?.organization_id ? String(deal.organization_id) : '');
    setContactId(deal?.contact_id ? String(deal.contact_id) : '');
    setStage(initialStage);
    setValue(deal ? String(deal.value) : '');
    setProbability(
      deal ? String(deal.probability) : String(STAGE_DEFAULT_PROBABILITIES[initialStage]),
    );
    setCloseDate(deal?.close_date ?? '');
    setError(null);
  }, [open, deal, defaultStage]);

  function handleStageChange(nextStage: DealStage) {
    setStage(nextStage);
    setProbability(String(STAGE_DEFAULT_PROBABILITIES[nextStage]));
    if (nextStage === 'Won' || nextStage === 'Lost') {
      const todayIso = getLocalTodayIso();
      if (!closeDate || closeDate > todayIso) {
        setCloseDate(todayIso);
      }
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError('Deal name is required.');
      return;
    }

    const numericValue = value === '' ? 0 : Number(value);
    if (!Number.isFinite(numericValue) || numericValue < 0) {
      setError('Deal value must be $0 or greater.');
      return;
    }
    if (probability.trim() === '') {
      setError('Probability must be between 0 and 100.');
      return;
    }
    const numericProb = Number(probability);
    if (!Number.isFinite(numericProb) || numericProb < 0 || numericProb > 100) {
      setError('Probability must be between 0 and 100.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        name: name.trim(),
        organization_id: organizationId ? Number(organizationId) : null,
        contact_id: contactId ? Number(contactId) : null,
        stage,
        value: numericValue,
        probability: Math.round(numericProb),
        close_date: closeDate || null,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to save deal.');
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} title={deal ? 'Edit deal' : 'New deal'} onClose={onClose}>
      <form onSubmit={handleSubmit}>
        <div className="form-grid">
          <div className="form-field full">
            <label htmlFor="deal-name">Deal name</label>
            <input
              id="deal-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Annual Fleet Service Contract"
              autoFocus
            />
          </div>

          <div className="form-field">
            <label htmlFor="deal-org">Organization</label>
            <select
              id="deal-org"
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
            <label htmlFor="deal-contact">Main contact</label>
            <select
              id="deal-contact"
              value={contactId}
              onChange={(e) => setContactId(e.target.value)}
            >
              <option value="">None</option>
              {contacts.map((contact) => (
                <option key={contact.id} value={contact.id}>
                  {contact.name}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="deal-stage">Stage</label>
            <select
              id="deal-stage"
              value={stage}
              onChange={(e) => handleStageChange(e.target.value as DealStage)}
            >
              {DEAL_STAGES.map((option) => (
                <option key={option} value={option}>
                  {option}
                </option>
              ))}
            </select>
          </div>

          <div className="form-field">
            <label htmlFor="deal-value">Value ($ USD)</label>
            <input
              id="deal-value"
              type="number"
              min="0"
              step="100"
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="25000"
              className="mono"
            />
          </div>

          <div className="form-field">
            <label htmlFor="deal-probability">Probability (%)</label>
            <input
              id="deal-probability"
              type="number"
              min="0"
              max="100"
              step="1"
              value={probability}
              onChange={(e) => setProbability(e.target.value)}
              className="mono"
            />
          </div>

          <div className="form-field">
            <label htmlFor="deal-close-date">Expected close date</label>
            <input
              id="deal-close-date"
              type="date"
              value={closeDate}
              onChange={(e) => setCloseDate(e.target.value)}
              className="mono"
            />
          </div>
        </div>

        {error && <div className="form-error">{error}</div>}

        <div className="modal-footer">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving...' : deal ? 'Save changes' : 'Create deal'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
