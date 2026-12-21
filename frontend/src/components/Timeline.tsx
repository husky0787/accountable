import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Check, Pencil, Trash2 } from 'lucide-react';
import type { Activity, ActivityPayload, ActivityType } from '../api';
import { formatCalendarDate, formatTimestamp } from '../format';
import { ActivityTypeBadge, OverdueBadge } from './Badges';
import { ConfirmDeleteModal } from './Modal';

interface TimelineProps {
  activities: Activity[];
  contactId?: number | null;
  dealId?: number | null;
  onCreate: (
    payload: ActivityPayload & { type: ActivityType; description: string },
  ) => Promise<void>;
  onUpdate: (id: number, payload: ActivityPayload) => Promise<void>;
  onDelete: (id: number) => Promise<void>;
}

interface TimelineItemRowProps {
  item: Activity;
  contactId: number | null;
  dealId: number | null;
  isEditing: boolean;
  editDesc: string;
  editFollowUpDate: string;
  onEditDescChange: (value: string) => void;
  onEditFollowUpChange: (value: string) => void;
  onStartEdit: (item: Activity) => void;
  onCancelEdit: () => void;
  onSaveEdit: (item: Activity) => void;
  onRequestDelete: (item: Activity) => void;
  onToggleFollowUp: (item: Activity) => void;
}

function TimelineEditForm({
  editDesc,
  editFollowUpDate,
  onEditDescChange,
  onEditFollowUpChange,
  onCancelEdit,
  onSave,
}: {
  editDesc: string;
  editFollowUpDate: string;
  onEditDescChange: (value: string) => void;
  onEditFollowUpChange: (value: string) => void;
  onCancelEdit: () => void;
  onSave: () => void;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      <textarea
        rows={2}
        value={editDesc}
        onChange={(e) => onEditDescChange(e.target.value)}
        aria-label="Edit activity description"
        style={{
          background: 'var(--surface)',
          border: 'none',
          borderRadius: 'var(--radius-sm)',
          padding: '8px 10px',
        }}
      />
      <div
        className="activity-form-row"
        style={{ justifyContent: 'space-between' }}
      >
        <input
          type="date"
          value={editFollowUpDate}
          onChange={(e) => onEditFollowUpChange(e.target.value)}
          aria-label="Edit follow-up date"
          style={{
            background: 'var(--surface)',
            border: 'none',
            borderRadius: 'var(--radius-sm)',
            padding: '6px 10px',
          }}
        />
        <div className="row-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onCancelEdit}
          >
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={onSave}
          >
            <Check size={14} />
            Save
          </button>
        </div>
      </div>
    </div>
  );
}

function TimelineFollowUpRow({
  item,
  onToggle,
}: {
  item: Activity;
  onToggle: () => void;
}) {
  if (!item.follow_up_date) return null;
  return (
    <div className="timeline-followup">
      <label
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 7,
          cursor: 'pointer',
        }}
      >
        <input
          type="checkbox"
          className="followup-checkbox"
          checked={item.follow_up_done}
          onChange={onToggle}
        />
        <span
          style={{
            textDecoration: item.follow_up_done ? 'line-through' : 'none',
            color: 'var(--ink-muted)',
          }}
        >
          Follow up {formatCalendarDate(item.follow_up_date)}
        </span>
      </label>
      {item.is_overdue && !item.follow_up_done && <OverdueBadge />}
      {item.follow_up_done && (
        <span className="badge badge-sea-green">Done</span>
      )}
    </div>
  );
}

function TimelineItemRow({
  item,
  contactId,
  dealId,
  isEditing,
  editDesc,
  editFollowUpDate,
  onEditDescChange,
  onEditFollowUpChange,
  onStartEdit,
  onCancelEdit,
  onSaveEdit,
  onRequestDelete,
  onToggleFollowUp,
}: TimelineItemRowProps) {
  const showDealLink = Boolean(
    item.deal_id && item.deal_name && dealId !== item.deal_id,
  );
  const showContactLink = Boolean(
    item.contact_id && item.contact_name && contactId !== item.contact_id,
  );

  return (
    <div
      className={`timeline-item${item.type === 'stage_change' ? ' stage-change' : ''}`}
    >
      <div className="timeline-top">
        <div className="timeline-meta">
          <ActivityTypeBadge type={item.type} />
          <span className="mono">{formatTimestamp(item.occurred_at)}</span>
          <span className="timeline-actor">{item.created_by}</span>
          {showDealLink && (
            <Link to={`/deals/${item.deal_id}`} className="record-link">
              {item.deal_name}
            </Link>
          )}
          {showContactLink && (
            <Link to={`/contacts/${item.contact_id}`} className="record-link">
              {item.contact_name}
            </Link>
          )}
        </div>
        <div className="row-actions">
          {!isEditing && item.type !== 'stage_change' && (
            <button
              type="button"
              className="btn-ghost btn-sm"
              onClick={() => onStartEdit(item)}
              aria-label="Edit activity"
            >
              <Pencil size={14} />
            </button>
          )}
          <button
            type="button"
            className="btn-ghost btn-sm"
            onClick={() => onRequestDelete(item)}
            aria-label="Delete activity"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </div>

      {isEditing ? (
        <TimelineEditForm
          editDesc={editDesc}
          editFollowUpDate={editFollowUpDate}
          onEditDescChange={onEditDescChange}
          onEditFollowUpChange={onEditFollowUpChange}
          onCancelEdit={onCancelEdit}
          onSave={() => onSaveEdit(item)}
        />
      ) : (
        <p className="timeline-desc">{item.description}</p>
      )}

      <TimelineFollowUpRow
        item={item}
        onToggle={() => onToggleFollowUp(item)}
      />
    </div>
  );
}

export function Timeline({
  activities,
  contactId = null,
  dealId = null,
  onCreate,
  onUpdate,
  onDelete,
}: TimelineProps) {
  const [type, setType] = useState<'note' | 'call' | 'email'>('note');
  const [description, setDescription] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editDesc, setEditDesc] = useState('');
  const [editFollowUpDate, setEditFollowUpDate] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<Activity | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();
    if (!description.trim()) {
      setError('Enter a short summary of the activity.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onCreate({
        type,
        description: description.trim(),
        contact_id: contactId,
        deal_id: dealId,
        follow_up_date: followUpDate || null,
      });
      setDescription('');
      setFollowUpDate('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to log activity.');
    } finally {
      setSubmitting(false);
    }
  }

  function startEdit(item: Activity) {
    setEditingId(item.id);
    setEditDesc(item.description);
    setEditFollowUpDate(item.follow_up_date ?? '');
  }

  async function saveEdit(item: Activity) {
    if (!editDesc.trim()) {
      setActionError('Activity description cannot be empty.');
      return;
    }
    setActionError(null);
    try {
      await onUpdate(item.id, {
        description: editDesc.trim(),
        follow_up_date: editFollowUpDate || null,
      });
      setEditingId(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update activity.',
      );
    }
  }

  async function toggleFollowUp(item: Activity) {
    setActionError(null);
    try {
      await onUpdate(item.id, { follow_up_done: !item.follow_up_done });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update follow-up.',
      );
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    setActionError(null);
    try {
      await onDelete(deleteTarget.id);
      setDeleteTarget(null);
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to delete activity.',
      );
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div>
      <form className="activity-form" onSubmit={handleSubmit}>
        <div className="activity-form-row">
          <div className="form-field" style={{ minWidth: 120 }}>
            <label htmlFor="activity-type">Type</label>
            <select
              id="activity-type"
              value={type}
              onChange={(e) =>
                setType(e.target.value as 'note' | 'call' | 'email')
              }
            >
              <option value="note">Note</option>
              <option value="call">Call</option>
              <option value="email">Email</option>
            </select>
          </div>
          <div className="form-field" style={{ minWidth: 165 }}>
            <label htmlFor="activity-followup">Follow-up date</label>
            <input
              id="activity-followup"
              type="date"
              value={followUpDate}
              onChange={(e) => setFollowUpDate(e.target.value)}
            />
          </div>
        </div>
        <div className="form-field">
          <label htmlFor="activity-description">Activity details</label>
          <textarea
            id="activity-description"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Summarize the call, email, or note..."
          />
        </div>
        {error && <div className="form-error">{error}</div>}
        <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
          <button
            type="submit"
            className="btn btn-primary btn-sm"
            disabled={submitting}
          >
            {submitting ? 'Logging...' : '+ Log activity'}
          </button>
        </div>
      </form>

      {actionError && <div className="error-banner">{actionError}</div>}

      {activities.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-quote">No activity logged yet</div>
          <p>Add a note, call, or email above to start the timeline.</p>
        </div>
      ) : (
        <div className="timeline-list">
          {activities.map((item) => (
            <TimelineItemRow
              key={item.id}
              item={item}
              contactId={contactId}
              dealId={dealId}
              isEditing={editingId === item.id}
              editDesc={editDesc}
              editFollowUpDate={editFollowUpDate}
              onEditDescChange={setEditDesc}
              onEditFollowUpChange={setEditFollowUpDate}
              onStartEdit={startEdit}
              onCancelEdit={() => setEditingId(null)}
              onSaveEdit={(target) => void saveEdit(target)}
              onRequestDelete={setDeleteTarget}
              onToggleFollowUp={(target) => void toggleFollowUp(target)}
            />
          ))}
        </div>
      )}

      <ConfirmDeleteModal
        open={deleteTarget !== null}
        title="Delete activity"
        description="This permanently removes the activity entry from the timeline."
        confirmLabel="Delete activity"
        busy={deleting}
        onCancel={() => setDeleteTarget(null)}
        onConfirm={() => void confirmDelete()}
      />
    </div>
  );
}
