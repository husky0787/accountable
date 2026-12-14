import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ColumnDef } from '@tanstack/react-table';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import {
  api,
  type Contact,
  type Deal,
  type DealPayload,
  type Organization,
} from '../../api';
import { OverdueBadge, StageBadge } from '../../components/Badges';
import { DataTable } from '../../components/DataTable';
import { ConfirmDeleteModal } from '../../components/Modal';
import { formatCalendarDate, formatCurrency } from '../../format';
import { DealModal } from './DealModal';

interface DealsPageProps {
  refreshKey?: number;
}

export function DealsPage({ refreshKey = 0 }: DealsPageProps) {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Deal | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Deal | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [dealList, orgList, contactList] = await Promise.all([
        api.deals.list(),
        api.organizations.list(),
        api.contacts.list(),
      ]);
      setDeals(dealList);
      setOrganizations(orgList);
      setContacts(contactList);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load deals.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      api.deals.list(),
      api.organizations.list(),
      api.contacts.list(),
    ])
      .then(([dealList, orgList, contactList]) => {
        if (cancelled) return;
        setDeals(dealList);
        setOrganizations(orgList);
        setContacts(contactList);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : 'Unable to load deals.');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  async function handleSave(payload: DealPayload & { name: string }) {
    if (editing) {
      await api.deals.update(editing.id, payload);
    } else {
      await api.deals.create(payload);
    }
    await loadData();
  }

  async function handleDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    try {
      await api.deals.delete(deleteTarget.id);
      setDeleteTarget(null);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to delete deal.');
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  const columns = useMemo<ColumnDef<Deal, unknown>[]>(
    () => [
      {
        accessorKey: 'name',
        header: 'Deal',
        cell: ({ row }) => (
          <Link to={`/deals/${row.original.id}`} className="record-link">
            {row.original.name}
          </Link>
        ),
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
        accessorKey: 'contact_name',
        header: 'Main contact',
        cell: ({ row }) =>
          row.original.contact_id && row.original.contact_name ? (
            <Link
              to={`/contacts/${row.original.contact_id}`}
              className="record-link"
            >
              {row.original.contact_name}
            </Link>
          ) : (
            '—'
          ),
      },
      {
        accessorKey: 'stage',
        header: 'Stage',
        cell: ({ row }) => <StageBadge stage={row.original.stage} />,
      },
      {
        accessorKey: 'value',
        header: 'Value',
        cell: ({ row }) => (
          <span className="mono">{formatCurrency(row.original.value)}</span>
        ),
      },
      {
        accessorKey: 'probability',
        header: 'Probability',
        cell: ({ row }) => (
          <span className="mono">{row.original.probability}%</span>
        ),
      },
      {
        accessorKey: 'close_date',
        header: 'Close date',
        cell: ({ row }) => (
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <span className="mono">
              {formatCalendarDate(row.original.close_date)}
            </span>
            {row.original.is_overdue && <OverdueBadge />}
          </div>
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
    const total = deleteTarget.activities_count ?? 0;
    const sole = deleteTarget.sole_activities_count ?? 0;
    const shared = Math.max(0, total - sole);
    const lines: string[] = [];
    if (sole > 0) {
      lines.push(
        `${sole} deal-only activit${sole === 1 ? 'y' : 'ies'} will be permanently deleted.`,
      );
    }
    if (shared > 0) {
      lines.push(
        `${shared} shared activit${shared === 1 ? 'y' : 'ies'} will remain on their contact (unlinked from this deal).`,
      );
    }
    if (lines.length === 0) {
      lines.push('No linked activities are affected.');
    }
    return lines;
  }, [deleteTarget]);

  return (
    <div>
      <div className="section-header">
        <div>
          <h1 className="section-title">Deals</h1>
          <p className="section-subtitle">
            Every open opportunity, won contract, and closed-lost deal.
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
            New deal
          </button>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      <section className="panel">
        {loading ? (
          <div className="loading-state">Loading deals...</div>
        ) : (
          <DataTable
            data={deals}
            columns={columns}
            searchPlaceholder="Search deals..."
            initialSorting={[{ id: 'value', desc: true }]}
            emptyTitle="No deals found"
            emptySubtitle="Create a deal to start tracking pipeline value and expected revenue."
          />
        )}
      </section>

      <DealModal
        open={modalOpen}
        deal={editing}
        organizations={organizations}
        contacts={contacts}
        onClose={() => setModalOpen(false)}
        onSubmit={handleSave}
      />

      <ConfirmDeleteModal
        open={deleteTarget !== null}
        title={`Delete ${deleteTarget?.name ?? 'deal'}`}
        description="Are you sure you want to remove this deal?"
        impacts={deleteImpacts}
        confirmLabel="Delete deal"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void handleDelete()}
      />
    </div>
  );
}
