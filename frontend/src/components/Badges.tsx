import type { ActivityType, ContactStatus, DealStage } from '../api';
import { ACTIVITY_TYPE_LABELS, CONTACT_STATUS_LABELS } from '../format';

const STAGE_CLASS: Record<DealStage, string> = {
  New: 'badge badge-sea-green',
  Qualified: 'badge badge-marigold',
  Proposal: 'badge badge-coral',
  Negotiation: 'badge badge-cerulean',
  Won: 'badge badge-midnight',
  Lost: 'badge badge-raspberry',
};

const CONTACT_STATUS_CLASS: Record<ContactStatus, string> = {
  lead: 'badge badge-marigold',
  qualified: 'badge badge-cerulean',
  customer: 'badge badge-sea-green',
};

const ACTIVITY_TYPE_CLASS: Record<ActivityType, string> = {
  note: 'badge badge-slate',
  call: 'badge badge-sea-green',
  email: 'badge badge-marigold',
  stage_change: 'badge badge-cerulean',
};

export function StageBadge({ stage }: { stage: DealStage }) {
  return <span className={STAGE_CLASS[stage]}>{stage}</span>;
}

export function ContactStatusBadge({ status }: { status: ContactStatus }) {
  return (
    <span className={CONTACT_STATUS_CLASS[status]}>
      {CONTACT_STATUS_LABELS[status]}
    </span>
  );
}

export function ActivityTypeBadge({ type }: { type: ActivityType }) {
  return (
    <span className={ACTIVITY_TYPE_CLASS[type]}>
      {ACTIVITY_TYPE_LABELS[type]}
    </span>
  );
}

export function OverdueBadge({ label = 'Overdue' }: { label?: string }) {
  return <span className="badge badge-raspberry-solid">{label}</span>;
}

export function DueBadge({
  dueStatus,
  label,
}: {
  dueStatus: 'overdue' | 'due_soon' | 'upcoming';
  label: string;
}) {
  if (dueStatus === 'overdue') {
    return (
      <span className="badge badge-raspberry-solid">Overdue · {label}</span>
    );
  }
  if (dueStatus === 'due_soon') {
    return <span className="badge badge-marigold">Due soon · {label}</span>;
  }
  return <span className="badge badge-cerulean">{label}</span>;
}
