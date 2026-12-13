import { useCallback, useEffect, useState } from 'react';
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

export function DealDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const dealId = Number(id);

  const [deal, setDeal] = useState<DealDetail | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadDeal = useCallback(async () => {
    setError(null);
    try {
      const [detail, orgs, contactList] = await Promise.all([
        api.deals.get(dealId),
        api.organizations.list(),
        api.contacts.list(),
      ]);
      setDeal(detail);
      setOrganizations(orgs);
      setContacts(contactList);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load deal.');
    } finally {
      setLoading(false);
    }
  }, [dealId]);

  useEffect(() => {
    void loadDeal();
  }, [loadDeal]);

  async function handleSave(payload: DealPayload & { name: string }) {
    await api.deals.update(dealId, payload);
    await loadDeal();
  }

  async function handleQuickStageChange(nextStage: DealStage) {
    if (!deal || nextStage === deal.stage) return;
    await api.deals.update(dealId, { stage: nextStage });
    await loadDeal();
  }

  async function handleDelete() {
    setDeleting(true);
    try {
      await api.deals.delete(dealId);
      navigate('/deals');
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

  async function handleUpdateActivity(activityId: number, payload: ActivityPayload) {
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
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <h1 className="section-title">{deal.name}</h1>
            <StageBadge stage={deal.stage} />
            {deal.is_overdue && <OverdueBadge />}
          </div>
          <p className="section-subtitle">
            {deal.organization ? deal.organization.name : 'No organization linked'}
          </p>
        </div>
        <div className="header-actions">
          <button type="button" className="btn btn-secondary" onClick={() => setEditOpen(true)}>
            <Pencil size={15} />
            Edit
          </button>
          <button type="button" className="btn btn-danger" onClick={() => setDeleteOpen(true)}>
            <Trash2 size={15} />
            Delete
          </button>
        </div>
      </div>

      <div className="detail-grid">
        <section className="panel">
          <h2 className="panel-title">Deal summary</h2>

          <div className="form-field" style={{ marginTop: 14 }}>
            <label htmlFor="quick-stage">Quick stage update</label>
            <select
              id="quick-stage"
              value={deal.stage}
              onChange={(e) => void handleQuickStageChange(e.target.value as DealStage)}
            >
              {DEAL_STAGES.map((stage) => (
                <option key={stage} value={stage}>
                  {stage}
                </option>
              ))}
            </select>
          </div>

          <div className="meta-list">
            <div className="meta-row">
              <span className="meta-label">Value</span>
              <span className="meta-value mono">{formatCurrency(deal.value)}</span>
            </div>
            <div className="meta-row">
              <span className="meta-label">Probability</span>
              <span className="meta-value mono">{deal.probability}%</span>
            </div>
            <div className="meta-row">
              <span className="meta-label">Expected revenue</span>
              <span className="meta-value mono">{formatCurrency(deal.expected_revenue)}</span>
            </div>
            <div className="meta-row">
              <span className="meta-label">Close date</span>
              <span className="meta-value mono">{formatCalendarDate(deal.close_date)}</span>
            </div>
            <div className="meta-row">
              <span className="meta-label">Organization</span>
              <span className="meta-value">
                {deal.organization ? (
                  <Link to={`/organizations/${deal.organization.id}`} className="record-link">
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
                  <Link to={`/contacts/${deal.contact.id}`} className="record-link">
                    {deal.contact.name}
                  </Link>
                ) : (
                  '—'
                )}
              </span>
            </div>
          </div>
        </section>

        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Activity timeline</h2>
            <span className="panel-meta mono">{deal.activities.length} entries</span>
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
        ]}
        confirmLabel="Delete deal"
        busy={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
