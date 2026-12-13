import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, Pencil, Trash2 } from 'lucide-react';
import { api, type OrganizationDetail, type OrganizationPayload } from '../../api';
import { ContactStatusBadge, OverdueBadge, StageBadge } from '../../components/Badges';
import { ConfirmDeleteModal } from '../../components/Modal';
import { formatCalendarDate, formatCurrency, isSafeHttpUrl } from '../../format';
import { OrganizationModal } from './OrganizationModal';

interface OrganizationDetailPageProps {
  refreshKey?: number;
}

export function OrganizationDetailPage({ refreshKey = 0 }: OrganizationDetailPageProps) {
  const { id } = useParams();
  const navigate = useNavigate();
  const orgId = Number(id);

  const [org, setOrg] = useState<OrganizationDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadOrg = useCallback(async () => {
    setError(null);
    try {
      const data = await api.organizations.get(orgId);
      setOrg(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load organization.');
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    void loadOrg();
  }, [loadOrg, refreshKey]);

  async function handleSave(payload: OrganizationPayload) {
    await api.organizations.update(orgId, payload);
    await loadOrg();
  }

  async function handleDelete() {
    setDeleting(true);
    setActionError(null);
    try {
      await api.organizations.delete(orgId);
      navigate('/organizations');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Unable to delete organization.');
      setDeleteOpen(false);
    } finally {
      setDeleting(false);
    }
  }

  if (loading) {
    return <div className="panel loading-state">Loading organization...</div>;
  }

  if (error || !org) {
    return (
      <div className="panel">
        <div className="error-banner">{error ?? 'Organization not found.'}</div>
        <Link to="/organizations" className="btn btn-secondary">
          Back to organizations
        </Link>
      </div>
    );
  }

  return (
    <div>
      <Link to="/organizations" className="back-link">
        <ArrowLeft size={15} />
        Back to organizations
      </Link>

      <div className="section-header">
        <div>
          <h1 className="section-title">{org.name}</h1>
          <p className="section-subtitle">{org.industry ?? 'Organization account'}</p>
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

      {actionError && <div className="error-banner">{actionError}</div>}

      <div className="detail-grid">
        <section className="panel">
          <h2 className="panel-title">Account details</h2>
          <div className="meta-list">
            <div className="meta-row">
              <span className="meta-label">Industry</span>
              <span className="meta-value">{org.industry ?? '—'}</span>
            </div>
            <div className="meta-row">
              <span className="meta-label">Website</span>
              <span className="meta-value">
                {isSafeHttpUrl(org.website) ? (
                  <a
                    href={org.website!}
                    target="_blank"
                    rel="noreferrer"
                    style={{ color: 'var(--cerulean)' }}
                  >
                    {org.website!.replace(/^https?:\/\//, '')}
                  </a>
                ) : (
                  org.website ?? '—'
                )}
              </span>
            </div>
            <div className="meta-row">
              <span className="meta-label">Contacts</span>
              <span className="meta-value mono">{org.contacts_count}</span>
            </div>
            <div className="meta-row">
              <span className="meta-label">Deals</span>
              <span className="meta-value mono">{org.deals_count}</span>
            </div>
          </div>
          {org.notes && (
            <div className="panel-soft" style={{ marginTop: 16 }}>
              <div className="meta-label" style={{ marginBottom: 4 }}>
                Notes
              </div>
              <p>{org.notes}</p>
            </div>
          )}
        </section>

        <div className="detail-stack">
          <section className="panel">
            <div className="panel-header">
              <h2 className="panel-title">Linked contacts</h2>
              <span className="panel-meta mono">{org.contacts.length}</span>
            </div>
            {org.contacts.length === 0 ? (
              <div className="empty-state">
                <p>No contacts linked to this organization yet.</p>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Status</th>
                      <th>Job title</th>
                      <th>Email</th>
                    </tr>
                  </thead>
                  <tbody>
                    {org.contacts.map((contact) => (
                      <tr key={contact.id}>
                        <td>
                          <Link to={`/contacts/${contact.id}`} className="record-link">
                            {contact.name}
                          </Link>
                        </td>
                        <td>
                          <ContactStatusBadge status={contact.status} />
                        </td>
                        <td>{contact.job_title ?? '—'}</td>
                        <td>{contact.email ?? '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="panel">
            <div className="panel-header">
              <h2 className="panel-title">Linked deals</h2>
              <span className="panel-meta mono">{org.deals.length}</span>
            </div>
            {org.deals.length === 0 ? (
              <div className="empty-state">
                <p>No deals linked to this organization yet.</p>
              </div>
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Deal</th>
                      <th>Stage</th>
                      <th>Value</th>
                      <th>Probability</th>
                      <th>Close date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {org.deals.map((deal) => (
                      <tr key={deal.id}>
                        <td>
                          <Link to={`/deals/${deal.id}`} className="record-link">
                            {deal.name}
                          </Link>
                        </td>
                        <td>
                          <StageBadge stage={deal.stage} />
                        </td>
                        <td className="mono">{formatCurrency(deal.value)}</td>
                        <td className="mono">{deal.probability}%</td>
                        <td>
                          <span className="mono">{formatCalendarDate(deal.close_date)}</span>{' '}
                          {deal.is_overdue && <OverdueBadge />}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      </div>

      <OrganizationModal
        open={editOpen}
        organization={org}
        onClose={() => setEditOpen(false)}
        onSubmit={handleSave}
      />

      <ConfirmDeleteModal
        open={deleteOpen}
        title={`Delete ${org.name}`}
        description="Are you sure you want to remove this organization?"
        impacts={[
          `${org.contacts_count} linked contact${org.contacts_count === 1 ? '' : 's'} will remain unlinked.`,
          `${org.deals_count} linked deal${org.deals_count === 1 ? '' : 's'} will remain unlinked.`,
        ]}
        confirmLabel="Delete organization"
        busy={deleting}
        onCancel={() => setDeleteOpen(false)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
