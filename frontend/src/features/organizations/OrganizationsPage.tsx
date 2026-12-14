import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ColumnDef, FilterFn } from '@tanstack/react-table';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { api, type Organization, type OrganizationPayload } from '../../api';
import { DataTable } from '../../components/DataTable';
import { ConfirmDeleteModal } from '../../components/Modal';
import { isSafeHttpUrl } from '../../format';
import { OrganizationModal } from './OrganizationModal';

interface OrganizationsPageProps {
  refreshKey?: number;
}

const orgGlobalFilter: FilterFn<Organization> = (
  row,
  _columnId,
  filterValue,
) => {
  const query = String(filterValue ?? '')
    .trim()
    .toLowerCase();
  if (!query) return true;
  const org = row.original;
  return [org.name, org.industry, org.website, org.notes]
    .filter((field): field is string => Boolean(field))
    .some((field) => field.toLowerCase().includes(query));
};

export function OrganizationsPage({ refreshKey = 0 }: OrganizationsPageProps) {
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Organization | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Organization | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadOrganizations = useCallback(async () => {
    try {
      const data = await api.organizations.list();
      setOrganizations(data);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load organizations.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.organizations
      .list()
      .then((data) => {
        if (cancelled) return;
        setOrganizations(data);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : 'Unable to load organizations.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  async function handleSave(payload: OrganizationPayload) {
    if (editing) {
      await api.organizations.update(editing.id, payload);
    } else {
      await api.organizations.create(payload);
    }
    await loadOrganizations();
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await api.organizations.delete(deleteTarget.id);
      setDeleteTarget(null);
      await loadOrganizations();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to delete organization.',
      );
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const columns = useMemo<ColumnDef<Organization, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Name',
        cell: ({ row }) => (
          <Link
            to={`/organizations/${row.original.id}`}
            className="record-link"
          >
            {row.original.name}
          </Link>
        ),
      },
      {
        accessorKey: 'industry',
        header: 'Industry',
        cell: ({ row }) => row.original.industry ?? '—',
      },
      {
        accessorKey: 'website',
        header: 'Website',
        cell: ({ row }) =>
          isSafeHttpUrl(row.original.website) ? (
            <a
              href={row.original.website!}
              target="_blank"
              rel="noreferrer"
              style={{ color: 'var(--cerulean)' }}
            >
              {row.original.website!.replace(/^https?:\/\//, '')}
            </a>
          ) : (
            (row.original.website ?? '—')
          ),
      },
      {
        accessorKey: 'contacts_count',
        header: 'Contacts',
        cell: ({ row }) => (
          <span className="mono">{row.original.contacts_count}</span>
        ),
      },
      {
        accessorKey: 'deals_count',
        header: 'Deals',
        cell: ({ row }) => (
          <span className="mono">{row.original.deals_count}</span>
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
    const lines: string[] = [];
    if (deleteTarget.contacts_count > 0) {
      lines.push(
        `${deleteTarget.contacts_count} linked contact${deleteTarget.contacts_count === 1 ? '' : 's'} will remain in your CRM without an organization.`,
      );
    }
    if (deleteTarget.deals_count > 0) {
      lines.push(
        `${deleteTarget.deals_count} linked deal${deleteTarget.deals_count === 1 ? '' : 's'} will remain in your CRM without an organization.`,
      );
    }
    if (lines.length === 0) {
      lines.push('No linked contacts or deals are affected.');
    }
    return lines;
  }, [deleteTarget]);

  return (
    <div>
      <div className="section-header">
        <div>
          <h1 className="section-title">Organizations</h1>
          <p className="section-subtitle">
            Companies you sell to, with linked contacts and deals.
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
            New organization
          </button>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <section className="panel">
        {loading ? (
          <div className="loading-state">Loading organizations...</div>
        ) : (
          <DataTable
            data={organizations}
            columns={columns}
            searchPlaceholder="Search organizations..."
            initialSorting={[{ id: 'name', desc: false }]}
            globalFilterFn={orgGlobalFilter}
            emptyTitle="No organizations found"
            emptySubtitle="Add a company to track contacts and deals under one account."
          />
        )}
      </section>

      <OrganizationModal
        open={modalOpen}
        organization={editing}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSave}
      />

      <ConfirmDeleteModal
        open={deleteTarget !== null}
        title={`Delete ${deleteTarget?.name ?? 'organization'}`}
        description="Are you sure you want to remove this organization?"
        impacts={deleteImpacts}
        confirmLabel="Delete organization"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
