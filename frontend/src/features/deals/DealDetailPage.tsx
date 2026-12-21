import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import {
  api,
  type ActivityPayload,
  type ActivityType,
  type Contact,
  type DealDetail,
  type DealPayload,
  type DealStage,
  type Organization,
} from '../../api';
import { OverdueBadge, StageBadge } from '../../components/Badges';
import { ConfirmDeleteModal } from '../../components/Modal';
import { Timeline } from '../../components/Timeline';
import { DEAL_STAGES, formatCalendarDate, formatCurrency } from '../../format';
import { DealModal } from './DealModal';

interface DealDetailPageProps {
  refreshKey?: number;
}

export function DealDetailPage({ refreshKey = 0 }: DealDetailPageProps) {
  const { id } = useParams();
  return (
    <DealDetailContent
      key={id ?? ''}
      dealId={Number(id)}
      refreshKey={refreshKey}
    />
  );
}

function DealDetailContent({
  dealId,
  refreshKey,
}: {
  dealId: number;
  refreshKey: number;
}) {
  const navigate = useNavigate();

  const [deal, setDeal] = useState<DealDetail | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [quickValue, setQuickValue] = useState('');
  const [quickProb, setQuickProb] = useState('');
  const [savingQuick, setSavingQuick] = useState(false);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadDeal = useCallback(async () => {
    try {
      const [detail, orgs, contactList] = await Promise.all([
        api.deals.get(dealId),
        api.organizations.list(),
        api.contacts.list(),
      ]);
      setDeal(detail);
      setQuickValue(String(detail.value));
      setQuickProb(String(detail.probability));
      setOrganizations(orgs);
      setContacts(contactList);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load deal.');
    } finally {
      setLoading(false);
    }
  }, [dealId]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.deals.get(dealId),
      api.organizations.list(),
      api.contacts.list(),
    ])
      .then(([detail, orgs, contactList]) => {
        if (cancelled) return;
        setDeal(detail);
        setQuickValue(String(detail.value));
        setQuickProb(String(detail.probability));
        setOrganizations(orgs);
        setContacts(contactList);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load deal.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [dealId, refreshKey]);

  async function handleSave(payload: DealPayload & { name: string }) {
    await api.deals.update(dealId, payload);
    await loadDeal();
  }

  async function handleQuickStageChange(nextStage: DealStage) {
    if (!deal || nextStage === deal.stage) return;
    setActionError(null);
    try {
      await api.deals.update(dealId, { stage: nextStage });
      await loadDeal();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update deal stage.',
      );
    }
  }

  async function handleQuickMetricsSave(event: FormEvent) {
    event.preventDefault();
    if (!deal) return;
    const numericValue = quickValue.trim() === '' ? NaN : Number(quickValue);
    const numericProb = quickProb.trim() === '' ? NaN : Number(quickProb);
    if (!Number.isFinite(numericValue) || numericValue < 0) {
      setActionError('Deal value must be $0 or greater.');
      return;
    }
    if (!Number.isFinite(numericProb) || numericProb < 0 || numericProb > 100) {
      setActionError('Probability must be between 0 and 100.');
      return;
    }
    setSavingQuick(true);
    setActionError(null);
    try {
      await api.deals.update(dealId, {
        value: numericValue,
        probability: Math.round(numericProb),
      });
      await loadDeal();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update deal figures.',
      );
    } finally {
      setSavingQuick(false);
    }
  }

  async function handleDelete() {
    setDeleting(true);
    setActionError(null);
    try {
      await api.deals.delete(dealId);
      navigate('/deals');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to delete deal.',
      );
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  }

  async function handleCreateActivity(
    payload: ActivityPayload & { type: ActivityType; description: string },
  ) {
    await api.activities.create(payload);
    await loadDeal();
  }

  async function handleUpdateActivity(
    activityId: number,
    payload: ActivityPayload,
  ) {
    await api.activities.update(activityId, payload);
    await loadDeal();
  }

  async function handleDeleteActivity(activityId: number) {
    await api.activities.delete(activityId);
    await loadDeal();
  }

  if (loading) {
    return <div className="panel loading-state">Loading deal...</div>;
  }

  if (error || !deal) {
    return (
      <div className="panel">
        <div className="error-banner">{error ?? 'Deal not found.'}</div>
        <Link to="/deals" className="btn btn-secondary">
          Back to deals
        </Link>
      </div>
    );
  }

  return (
    <div>
      <Link to="/deals" className="back-link">
        <ArrowLeft size={15} />
        Back to deals
      </Link>

      <div className="section-header">
        <div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              flexWrap: 'wrap',
            }}
          >
            <h1 className="section-title">{deal.name}</h1>
            <StageBadge stage={deal.stage} />
            {deal.is_overdue && <OverdueBadge />}
          </div>
          <p className="section-subtitle">
            {deal.organization
              ? deal.organization.name
              : 'No organization linked'}
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => setEditOpen(true)}
          >
            <Pencil size={15} />
            Edit
          </button>
          <button
            type="button"
            className="btn btn-danger"
            onClick={() => setDeleteOpen(true)}
          >
            <Trash2 size={15} />
            Delete
          </button>
        </div>
      </div>

      {actionError && <div className="error-banner">{actionError}</div>}

      <div className="detail-grid">
        <section className="panel">
          <h2 className="panel-title">Deal summary</h2>

          <div className="form-field" style={{ marginTop: 14 }}>
            <label htmlFor="quick-stage">Quick stage update</label>
            <select
              id="quick-stage"
              value={deal.stage}
              onChange={(e) =>
                void handleQuickStageChange(e.target.value as DealStage)
              }
            >
              {DEAL_STAGES.map((stage) => (
                <option key={stage} value={stage}>
                  {stage}
                </option>
              ))}
            </select>
          </div>

          <form
            onSubmit={handleQuickMetricsSave}
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 1fr)',
              gap: 10,
              marginTop: 12,
            }}
          >
            <div className="form-field" style={{ minWidth: 0 }}>
              <label htmlFor="quick-value">Quick value ($)</label>
              <input
                id="quick-value"
                type="number"
                min="0"
                step="100"
                value={quickValue}
                onChange={(e) => setQuickValue(e.target.value)}
                className="mono"
                style={{ width: '100%' }}
              />
            </div>
            <div className="form-field" style={{ minWidth: 0 }}>
              <label htmlFor="quick-probability">Quick prob (%)</label>
              <input
                id="quick-probability"
                type="number"
                min="0"
                max="100"
                step="1"
                value={quickProb}
                onChange={(e) => setQuickProb(e.target.value)}
                className="mono"
                style={{ width: '100%' }}
              />
            </div>
            <button
              type="submit"
              className="btn btn-secondary btn-sm"
              disabled={savingQuick}
              style={{ gridColumn: '1 / -1' }}
            >
              {savingQuick ? 'Saving...' : 'Update'}
            </button>
          </form>

          <div className="meta-list">
            <div className="meta-row">
              <span className="meta-label">Value</span>
              <span className="meta-value mono">
                {formatCurrency(deal.value)}
              </span>
            </div>
            <div className="meta-row">
              <span className="meta-label">Probability</span>
              <span className="meta-value mono">{deal.probability}%</span>
            </div>
            <div className="meta-row">
              <span className="meta-label">Expected revenue</span>
              <span className="meta-value mono">
                {formatCurrency(deal.expected_revenue)}
              </span>
            </div>
            <div className="meta-row">
              <span className="meta-label">Close date</span>
              <span className="meta-value mono">
                {formatCalendarDate(deal.close_date)}
              </span>
            </div>
            <div className="meta-row">
              <span className="meta-label">Organization</span>
              <span className="meta-value">
                {deal.organization ? (
                  <Link
                    to={`/organizations/${deal.organization.id}`}
                    className="record-link"
                  >
                    {deal.organization.name}
                  </Link>
                ) : (
                  '—'
                )}
              </span>
            </div>
            <div className="meta-row">
              <span className="meta-label">Main contact</span>
              <span className="meta-value">
                {deal.contact ? (
                  <Link
                    to={`/contacts/${deal.contact.id}`}
                    className="record-link"
                  >
                    {deal.contact.name}
                  </Link>
                ) : (
                  '—'
                )}
              </span>
            </div>
            <div className="meta-row">
              <span className="meta-label">Added by</span>
              <span className="meta-value">{deal.created_by}</span>
            </div>
            <div className="meta-row">
              <span className="meta-label">Last updated by</span>
              <span className="meta-value">{deal.updated_by}</span>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Activity timeline</h2>
            <span className="panel-meta mono">
              {deal.activities.length} entries
            </span>
          </div>
          <Timeline
            activities={deal.activities}
            dealId={deal.id}
            contactId={deal.contact_id}
            onCreate={handleCreateActivity}
            onUpdate={handleUpdateActivity}
            onDelete={handleDeleteActivity}
          />
        </section>
      </div>

      <DealModal
        open={editOpen}
        deal={deal}
        organizations={organizations}
        contacts={contacts}
        onClose={() => setEditOpen(false)}
        onSubmit={handleSave}
      />

      <ConfirmDeleteModal
        open={deleteOpen}
        title={`Delete ${deal.name}`}
        description="Are you sure you want to remove this deal?"
        impacts={[
          `${deal.sole_activities_count} deal-only activit${deal.sole_activities_count === 1 ? 'y' : 'ies'} will be deleted.`,
          `${Math.max(0, deal.activities.length - deal.sole_activities_count)} shared activit${Math.max(0, deal.activities.length - deal.sole_activities_count) === 1 ? 'y' : 'ies'} will remain on their contact (unlinked from this deal).`,
        ]}
        confirmLabel="Delete deal"
        busy={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
