import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import {
  api,
  type Contact,
  type ContactPayload,
  type ContactStatus,
  type Organization,
} from '../../api';
import { ContactStatusBadge } from '../../components/Badges';
import { DataTable } from '../../components/DataTable';
import { ConfirmDeleteModal } from '../../components/Modal';
import { ContactModal } from './ContactModal';

const STATUS_FILTERS: Array<{ value: 'all' | ContactStatus; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 'lead', label: 'Lead' },
  { value: 'qualified', label: 'Qualified' },
  { value: 'customer', label: 'Customer' },
];

export function ContactsPage() {
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [statusFilter, setStatusFilter] = useState<'all' | ContactStatus>(
    'all',
  );
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Contact | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Contact | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [contactList, orgList] = await Promise.all([
        api.contacts.list(),
        api.organizations.list(),
      ]);
      setContacts(contactList);
      setOrganizations(orgList);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load contacts.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([api.contacts.list(), api.organizations.list()])
      .then(([contactList, orgList]) => {
        if (cancelled) return;
        setContacts(contactList);
        setOrganizations(orgList);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : 'Unable to load contacts.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const filteredContacts = useMemo(() => {
    if (statusFilter === 'all') return contacts;
    return contacts.filter((c) => c.status === statusFilter);
  }, [contacts, statusFilter]);

  async function handleSave(payload: ContactPayload) {
    if (editing) {
      await api.contacts.update(editing.id, payload);
    } else {
      await api.contacts.create(payload);
    }
    await loadData();
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await api.contacts.delete(deleteTarget.id);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete contact.',
      );
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const columns = useMemo<ColumnDef<Contact, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Name',
        cell: ({ row }) => (
          <Link to={`/contacts/${row.original.id}`} className="record-link">
            {row.original.name}
          </Link>
        ),
      },
      {
        accessorKey: 'status',
        header: 'Status',
        cell: ({ row }) => <ContactStatusBadge status={row.original.status} />,
      },
      {
        accessorKey: 'job_title',
        header: 'Job title',
        cell: ({ row }) => row.original.job_title ?? '—',
      },
      {
        accessorKey: 'organization_name',
        header: 'Organization',
        cell: ({ row }) =>
          row.original.organization_id && row.original.organization_name ? (
            <Link
              to={`/organizations/${row.original.organization_id}`}
              className="record-link"
            >
              {row.original.organization_name}
            </Link>
          ) : (
            '—'
          ),
      },
      {
        accessorKey: 'email',
        header: 'Email',
        cell: ({ row }) => row.original.email ?? '—',
      },
      {
        accessorKey: 'phone',
        header: 'Phone',
        cell: ({ row }) => (
          <span className="mono">{row.original.phone ?? '—'}</span>
        ),
      },
      {
        id: 'actions',
        header: '',
        enableSorting: false,
        cell: ({ row }) => (
          <div className="row-actions">
            <button
              type="button"
              className="btn-ghost btn-sm"
              aria-label={`Edit ${row.original.name}`}
              onClick={() => {
                setEditing(row.original);
                setModalOpen(true);
              }}
            >
              <Pencil size={15} />
            </button>
            <button
              type="button"
              className="btn-ghost btn-sm"
              aria-label={`Delete ${row.original.name}`}
              onClick={() => setDeleteTarget(row.original)}
            >
              <Trash2 size={15} />
            </button>
          </div>
        ),
      },
    ],
    [],
  );

  const deleteImpacts = useMemo(() => {
    if (!deleteTarget) return [];
    const dealsCount = deleteTarget.deals_count ?? 0;
    const totalActivities = deleteTarget.activities_count ?? 0;
    const soleActivities = deleteTarget.sole_activities_count ?? 0;
    const sharedActivities = Math.max(0, totalActivities - soleActivities);
    const lines: string[] = [];
    if (dealsCount > 0) {
      lines.push(
        `${dealsCount} linked deal${dealsCount === 1 ? '' : 's'} will remain in your CRM without a main contact.`,
      );
    }
    if (soleActivities > 0) {
      lines.push(
        `${soleActivities} contact-only activit${soleActivities === 1 ? 'y' : 'ies'} will be permanently deleted.`,
      );
    }
    if (sharedActivities > 0) {
      lines.push(
        `${sharedActivities} shared activit${sharedActivities === 1 ? 'y' : 'ies'} will remain on their deal (unlinked from this contact).`,
      );
    }
    if (lines.length === 0) {
      lines.push('No linked deals or activities are affected.');
    }
    return lines;
  }, [deleteTarget]);

  return (
    <div>
      <div className="section-header">
        <div>
          <h1 className="section-title">Contacts</h1>
          <p className="section-subtitle">
            Leads, qualified prospects, and active customers.
          </p>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => {
              setEditing(null);
              setModalOpen(true);
            }}
          >
            <Plus size={16} aria-hidden="true" />
            New contact
          </button>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <section className="panel">
        {loading ? (
          <div className="loading-state">Loading contacts...</div>
        ) : (
          <DataTable
            data={filteredContacts}
            columns={columns}
            searchPlaceholder="Search contacts..."
            initialSorting={[{ id: 'name', desc: false }]}
            toolbarExtra={
              <div
                className="filter-pills"
                role="group"
                aria-label="Filter contacts by status"
              >
                {STATUS_FILTERS.map((filter) => (
                  <button
                    key={filter.value}
                    type="button"
                    className={`filter-pill${statusFilter === filter.value ? ' active' : ''}`}
                    aria-pressed={statusFilter === filter.value}
                    onClick={() => setStatusFilter(filter.value)}
                  >
                    {filter.label}
                  </button>
                ))}
              </div>
            }
            emptyTitle="No contacts match this view"
            emptySubtitle="Try another status filter or add a new contact."
          />
        )}
      </section>

      <ContactModal
        open={modalOpen}
        contact={editing}
        organizations={organizations}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSave}
      />

      <ConfirmDeleteModal
        open={deleteTarget !== null}
        title={`Delete ${deleteTarget?.name ?? 'contact'}`}
        description="Are you sure you want to remove this contact?"
        impacts={deleteImpacts}
        confirmLabel="Delete contact"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
