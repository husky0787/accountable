import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import {
  api,
  type ActivityPayload,
  type ActivityType,
  type ContactDetail,
  type ContactPayload,
  type Organization,
} from '../../api';
import {
  ContactStatusBadge,
  OverdueBadge,
  StageBadge,
} from '../../components/Badges';
import { ConfirmDeleteModal } from '../../components/Modal';
import { Timeline } from '../../components/Timeline';
import { formatCalendarDate, formatCurrency } from '../../format';
import { ContactModal } from './ContactModal';

interface ContactDetailPageProps {
  refreshKey?: number;
}

function buildContactDeleteImpacts(contact: ContactDetail): string[] {
  const sharedCount = Math.max(
    0,
    contact.activities.length - contact.sole_activities_count,
  );
  return [
    `${contact.deals.length} linked deal${contact.deals.length === 1 ? '' : 's'} will remain unlinked.`,
    `${contact.sole_activities_count} contact-only activit${contact.sole_activities_count === 1 ? 'y' : 'ies'} will be deleted.`,
    `${sharedCount} shared activit${sharedCount === 1 ? 'y' : 'ies'} will remain on their deal (unlinked from this contact).`,
  ];
}

function ContactDetailsCard({ contact }: { contact: ContactDetail }) {
  return (
    <section className="panel">
      <h2 className="panel-title">Contact details</h2>
      <div className="meta-list">
        <div className="meta-row">
          <span className="meta-label">Organization</span>
          <span className="meta-value">
            {contact.organization ? (
              <Link
                to={`/organizations/${contact.organization.id}`}
                className="record-link"
              >
                {contact.organization.name}
              </Link>
            ) : (
              '—'
            )}
          </span>
        </div>
        <div className="meta-row">
          <span className="meta-label">Email</span>
          <span className="meta-value">{contact.email ?? '—'}</span>
        </div>
        <div className="meta-row">
          <span className="meta-label">Phone</span>
          <span className="meta-value mono">{contact.phone ?? '—'}</span>
        </div>
        <div className="meta-row">
          <span className="meta-label">Job title</span>
          <span className="meta-value">{contact.job_title ?? '—'}</span>
        </div>
        <div className="meta-row">
          <span className="meta-label">Added by</span>
          <span className="meta-value">{contact.created_by}</span>
        </div>
        <div className="meta-row">
          <span className="meta-label">Last updated by</span>
          <span className="meta-value">{contact.updated_by}</span>
        </div>
      </div>
    </section>
  );
}

function ContactLinkedDealsCard({ deals }: { deals: ContactDetail['deals'] }) {
  return (
    <section className="panel">
      <div className="panel-header">
        <h2 className="panel-title">Linked deals</h2>
        <span className="panel-meta mono">{deals.length}</span>
      </div>
      {deals.length === 0 ? (
        <p style={{ color: 'var(--ink-muted)' }}>
          No deals linked to this contact.
        </p>
      ) : (
        <div className="timeline-list">
          {deals.map((deal) => (
            <div key={deal.id} className="panel-soft">
              <div className="timeline-top">
                <Link to={`/deals/${deal.id}`} className="record-link">
                  {deal.name}
                </Link>
                <StageBadge stage={deal.stage} />
              </div>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  marginTop: 6,
                  fontSize: 13,
                  color: 'var(--ink-muted)',
                }}
              >
                <span className="mono">{formatCurrency(deal.value)}</span>
                <span className="mono">
                  {formatCalendarDate(deal.close_date)}{' '}
                  {deal.is_overdue && <OverdueBadge />}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}

export function ContactDetailPage({ refreshKey = 0 }: ContactDetailPageProps) {
  const { id } = useParams();
  return (
    <ContactDetailContent
      key={id ?? ''}
      contactId={Number(id)}
      refreshKey={refreshKey}
    />
  );
}

function ContactDetailContent({
  contactId,
  refreshKey,
}: {
  contactId: number;
  refreshKey: number;
}) {
  const navigate = useNavigate();

  const [contact, setContact] = useState<ContactDetail | null>(null);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadContact = useCallback(async () => {
    try {
      const [detail, orgs] = await Promise.all([
        api.contacts.get(contactId),
        api.organizations.list(),
      ]);
      setContact(detail);
      setOrganizations(orgs);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load contact.');
    } finally {
      setLoading(false);
    }
  }, [contactId]);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.contacts.get(contactId), api.organizations.list()])
      .then(([detail, orgs]) => {
        if (cancelled) return;
        setContact(detail);
        setOrganizations(orgs);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : 'Unable to load contact.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [contactId, refreshKey]);

  async function handleSave(payload: ContactPayload) {
    await api.contacts.update(contactId, payload);
    await loadContact();
  }

  async function handleDelete() {
    setDeleting(true);
    setActionError(null);
    try {
      await api.contacts.delete(contactId);
      navigate('/contacts');
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to delete contact.',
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
    await loadContact();
  }

  async function handleUpdateActivity(
    activityId: number,
    payload: ActivityPayload,
  ) {
    await api.activities.update(activityId, payload);
    await loadContact();
  }

  async function handleDeleteActivity(activityId: number) {
    await api.activities.delete(activityId);
    await loadContact();
  }

  if (loading) {
    return <div className="panel loading-state">Loading contact...</div>;
  }

  if (error || !contact) {
    return (
      <div className="panel">
        <div className="error-banner">{error ?? 'Contact not found.'}</div>
        <Link to="/contacts" className="btn btn-secondary">
          Back to contacts
        </Link>
      </div>
    );
  }

  return (
    <div>
      <Link to="/contacts" className="back-link">
        <ArrowLeft size={15} />
        Back to contacts
      </Link>

      <div className="section-header">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <h1 className="section-title">{contact.name}</h1>
            <ContactStatusBadge status={contact.status} />
          </div>
          <p className="section-subtitle">
            {contact.job_title ?? 'Contact'}
            {contact.organization ? ` at ${contact.organization.name}` : ''}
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
        <div className="detail-stack">
          <ContactDetailsCard contact={contact} />
          <ContactLinkedDealsCard deals={contact.deals} />
        </div>

        <section className="panel">
          <div className="panel-header">
            <h2 className="panel-title">Activity timeline</h2>
            <span className="panel-meta mono">
              {contact.activities.length} entries
            </span>
          </div>
          <Timeline
            activities={contact.activities}
            contactId={contact.id}
            onCreate={handleCreateActivity}
            onUpdate={handleUpdateActivity}
            onDelete={handleDeleteActivity}
          />
        </section>
      </div>

      <ContactModal
        open={editOpen}
        contact={contact}
        organizations={organizations}
        onClose={() => setEditOpen(false)}
        onSubmit={handleSave}
      />

      <ConfirmDeleteModal
        open={deleteOpen}
        title={`Delete ${contact.name}`}
        description="Are you sure you want to remove this contact?"
        impacts={buildContactDeleteImpacts(contact)}
        confirmLabel="Delete contact"
        busy={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
