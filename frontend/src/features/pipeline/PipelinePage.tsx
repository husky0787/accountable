import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { Plus } from 'lucide-react';
import {
  api,
  type Contact,
  type Deal,
  type DealPayload,
  type DealStage,
  type Organization,
} from '../../api';
import { OverdueBadge } from '../../components/Badges';
import {
  DEAL_STAGES,
  OPEN_STAGES,
  STAGE_DEFAULT_PROBABILITIES,
  formatCalendarDate,
  formatCurrency,
  isDealOverdueLocal,
} from '../../format';
import { DealModal } from '../deals/DealModal';

interface PipelinePageProps {
  refreshKey?: number;
}

export function applyDealMove(
  deals: Deal[],
  dealId: number,
  targetStage: DealStage,
  targetIndex: number,
): Deal[] {
  const moving = deals.find((d) => d.id === dealId);
  if (!moving) return deals;

  const oldStage = moving.stage;
  const stageChanged = oldStage !== targetStage;
  const nextProbability = stageChanged
    ? STAGE_DEFAULT_PROBABILITIES[targetStage]
    : moving.probability;

  const updatedMoving: Deal = {
    ...moving,
    stage: targetStage,
    probability: nextProbability,
    expected_revenue:
      Math.round(((moving.value * nextProbability) / 100) * 100) / 100,
    is_overdue: isDealOverdueLocal(targetStage, moving.close_date),
  };

  const byStage: Record<DealStage, Deal[]> = {
    New: [],
    Qualified: [],
    Proposal: [],
    Negotiation: [],
    Won: [],
    Lost: [],
  };

  for (const deal of deals) {
    if (deal.id === dealId) continue;
    byStage[deal.stage].push(deal);
  }

  for (const stage of DEAL_STAGES) {
    byStage[stage].sort((a, b) => a.position - b.position || a.id - b.id);
  }

  const targetList = byStage[targetStage];
  const clamped = Math.max(0, Math.min(targetIndex, targetList.length));
  targetList.splice(clamped, 0, updatedMoving);

  const result: Deal[] = [];
  for (const stage of DEAL_STAGES) {
    byStage[stage].forEach((deal, idx) => {
      result.push({ ...deal, position: idx });
    });
  }
  return result;
}

const STAGE_PILL_STYLE: Record<
  DealStage,
  { background: string; color: string }
> = {
  New: { background: 'var(--sea-green)', color: 'var(--ink-on-accent)' },
  Qualified: { background: 'var(--marigold)', color: 'var(--ink-on-accent)' },
  Proposal: { background: 'var(--coral)', color: 'var(--ink-on-accent)' },
  Negotiation: {
    background: 'var(--cerulean-solid)',
    color: 'var(--on-cerulean-solid)',
  },
  Won: { background: 'var(--won-bg)', color: 'var(--won-text)' },
  Lost: { background: 'var(--slate-tint)', color: 'var(--ink-muted)' },
};

function formatShortCardDate(isoDate: string | null | undefined): string {
  if (!isoDate) return 'No close date';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate);
  if (!match) return formatCalendarDate(isoDate);
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const d = new Date(year, month, day);
  return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit' });
}

function DealCardContent({
  deal,
  isOverlay = false,
}: {
  deal: Deal;
  isOverlay?: boolean;
}) {
  const isClosed = deal.stage === 'Won' || deal.stage === 'Lost';
  const shortDate = formatShortCardDate(deal.close_date);
  const dateLabel = !deal.close_date
    ? 'No close date'
    : deal.is_overdue
      ? shortDate
      : `${isClosed ? 'Closed' : 'Close'} ${shortDate}`;

  return (
    <>
      <div className="deal-card-title">
        {isOverlay ? (
          <span>{deal.name}</span>
        ) : (
          <Link to={`/deals/${deal.id}`} className="record-link">
            {deal.name}
          </Link>
        )}
      </div>
      <div className="deal-card-org">
        {deal.organization_name ?? 'No organization'}
      </div>
      <div className="deal-card-metrics">
        <span className="deal-card-value mono">
          {formatCurrency(deal.value)}
        </span>
        {deal.stage === 'Won' ? (
          <span className="deal-prob deal-prob-won mono">Won</span>
        ) : (
          <span className="deal-prob mono">{deal.probability}%</span>
        )}
      </div>
      <div className="deal-card-footer">
        <span className="mono">{dateLabel}</span>
        {deal.is_overdue && <OverdueBadge />}
      </div>
    </>
  );
}

function SortableDealCard({ deal }: { deal: Deal }) {
  const {
    attributes,
    listeners,
    setNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: `deal-${deal.id}`,
    data: { type: 'deal', deal },
  });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
  };

  return (
    <article
      ref={setNodeRef}
      style={style}
      className={`deal-card${deal.is_overdue ? ' is-overdue' : ''}${isDragging ? ' is-dragging' : ''}`}
      data-deal-id={deal.id}
      data-stage={deal.stage}
      {...attributes}
      {...listeners}
    >
      <DealCardContent deal={deal} />
    </article>
  );
}

function PipelineColumn({
  stage,
  deals,
  onAddDeal,
}: {
  stage: DealStage;
  deals: Deal[];
  onAddDeal: (stage: DealStage) => void;
}) {
  const { setNodeRef, isOver } = useDroppable({
    id: `col-${stage}`,
    data: { type: 'column', stage },
  });

  const totalValue = deals.reduce((sum, d) => sum + d.value, 0);
  const expectedRevenue = deals.reduce(
    (sum, d) => sum + (d.value * d.probability) / 100,
    0,
  );

  return (
    <section
      ref={setNodeRef}
      className={`pipeline-column${isOver ? ' is-over' : ''}`}
      data-stage-column={stage}
      aria-label={`${stage} stage column`}
    >
      <div className="pipeline-col-header">
        <div className="pipeline-col-title-row">
          <span className="stage-pill" style={STAGE_PILL_STYLE[stage]}>
            {stage} · {deals.length}
          </span>
          <button
            type="button"
            className="col-add"
            onClick={() => onAddDeal(stage)}
            aria-label={`Add deal to ${stage}`}
            title={`Add deal to ${stage}`}
          >
            <Plus size={14} />
          </button>
        </div>

        <div className="pipeline-col-stats mono">
          <strong>{formatCurrency(totalValue)}</strong>
          <span>
            {stage === 'Won'
              ? '100%'
              : stage === 'Lost'
                ? '0%'
                : `Exp ${formatCurrency(expectedRevenue)}`}
          </span>
        </div>
      </div>

      <SortableContext
        items={deals.map((d) => `deal-${d.id}`)}
        strategy={verticalListSortingStrategy}
      >
        <div className="pipeline-cards">
          {deals.length === 0 ? (
            <div className="pipeline-empty-drop">Drop a deal here</div>
          ) : (
            deals.map((deal) => <SortableDealCard key={deal.id} deal={deal} />)
          )}
        </div>
      </SortableContext>
    </section>
  );
}

function resolveDropTarget(
  event: DragEndEvent,
  draggedDeal: Deal,
  deals: Deal[],
  dealsByStage: Record<DealStage, Deal[]>,
): { targetStage: DealStage; targetPosition: number } | null {
  const { active, over } = event;
  if (!over) return null;

  const activeIdStr = String(active.id);
  const overIdStr = String(over.id);
  if (activeIdStr === overIdStr) return null;

  if (overIdStr.startsWith('col-')) {
    const targetStage = overIdStr.replace('col-', '') as DealStage;
    const colDeals = dealsByStage[targetStage].filter(
      (d) => d.id !== draggedDeal.id,
    );
    return { targetStage, targetPosition: colDeals.length };
  }

  if (!overIdStr.startsWith('deal-')) return null;

  const overDealId = Number(overIdStr.replace('deal-', ''));
  const overDeal = deals.find((d) => d.id === overDealId);
  if (!overDeal) return null;

  const targetStage = overDeal.stage;
  const colDeals = dealsByStage[targetStage];
  const overIndex = colDeals.findIndex((d) => d.id === overDealId);
  if (overIndex < 0) {
    return { targetStage, targetPosition: colDeals.length };
  }

  if (overDeal.stage === draggedDeal.stage) {
    return { targetStage, targetPosition: overIndex };
  }

  const activeRect = active.rect.current.translated;
  const activeCenterY = activeRect
    ? activeRect.top + activeRect.height / 2
    : null;
  const overMidY = over.rect.top + over.rect.height / 2;
  const placeAfter = activeCenterY !== null && activeCenterY > overMidY;
  return {
    targetStage,
    targetPosition: placeAfter ? overIndex + 1 : overIndex,
  };
}

export function PipelinePage({ refreshKey = 0 }: PipelinePageProps) {
  const [deals, setDeals] = useState<Deal[]>([]);
  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeDealId, setActiveDealId] = useState<number | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [modalStage, setModalStage] = useState<DealStage>('New');

  const sensors = useSensors(
    useSensor(PointerSensor, {
      activationConstraint: { distance: 6 },
    }),
    useSensor(KeyboardSensor, {
      coordinateGetter: sortableKeyboardCoordinates,
    }),
  );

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
      setError(err instanceof Error ? err.message : 'Unable to load pipeline.');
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
        setError(
          err instanceof Error ? err.message : 'Unable to load pipeline.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  const dealsByStage = useMemo(() => {
    const grouped: Record<DealStage, Deal[]> = {
      New: [],
      Qualified: [],
      Proposal: [],
      Negotiation: [],
      Won: [],
      Lost: [],
    };
    for (const deal of deals) {
      grouped[deal.stage].push(deal);
    }
    for (const stage of DEAL_STAGES) {
      grouped[stage].sort((a, b) => a.position - b.position || a.id - b.id);
    }
    return grouped;
  }, [deals]);

  const boardSummary = useMemo(() => {
    const openDeals = deals.filter((d) => OPEN_STAGES.includes(d.stage));
    const openValue = openDeals.reduce((sum, d) => sum + d.value, 0);
    const expectedRevenue = openDeals.reduce(
      (sum, d) => sum + (d.value * d.probability) / 100,
      0,
    );
    return {
      openCount: openDeals.length,
      openValue,
      expectedRevenue,
    };
  }, [deals]);

  const activeDeal = useMemo(
    () =>
      activeDealId !== null
        ? (deals.find((d) => d.id === activeDealId) ?? null)
        : null,
    [activeDealId, deals],
  );

  function handleDragStart(event: DragStartEvent) {
    const rawId = String(event.active.id);
    if (rawId.startsWith('deal-')) {
      setActiveDealId(Number(rawId.replace('deal-', '')));
    }
  }

  async function handleDragEnd(event: DragEndEvent) {
    setActiveDealId(null);
    const activeIdStr = String(event.active.id);
    if (!activeIdStr.startsWith('deal-')) return;

    const draggedDealId = Number(activeIdStr.replace('deal-', ''));
    const draggedDeal = deals.find((d) => d.id === draggedDealId);
    if (!draggedDeal) return;

    const target = resolveDropTarget(event, draggedDeal, deals, dealsByStage);
    if (!target) return;
    const { targetStage, targetPosition } = target;

    if (
      draggedDeal.stage === targetStage &&
      draggedDeal.position === targetPosition
    ) {
      return;
    }

    // Optimistic update for instant total/expected revenue recalculation
    const previousDeals = deals;
    setError(null);
    setDeals((prev) =>
      applyDealMove(prev, draggedDealId, targetStage, targetPosition),
    );

    try {
      await api.deals.move(draggedDealId, {
        stage: targetStage,
        position: targetPosition,
      });
      const refreshed = await api.deals.list();
      setDeals(refreshed);
    } catch (err) {
      setDeals(previousDeals);
      setError(err instanceof Error ? err.message : 'Unable to move deal.');
    }
  }

  async function handleCreateDeal(payload: DealPayload & { name: string }) {
    await api.deals.create(payload);
    await loadData();
  }

  return (
    <div>
      <div className="section-header">
        <div>
          <h1 className="section-title">Pipeline</h1>
          <p className="section-subtitle">
            Drag deals across stages or reorder within a column.
          </p>
        </div>

        <div className="pipeline-summary-chips">
          <div className="summary-chip" data-testid="pipeline-open-value">
            <span className="summary-chip-label">Open pipeline</span>
            <span className="summary-chip-value mono">
              {formatCurrency(boardSummary.openValue)}
            </span>
          </div>
          <div className="summary-chip" data-testid="pipeline-expected-revenue">
            <span className="summary-chip-label">Expected revenue</span>
            <span className="summary-chip-value mono">
              {formatCurrency(boardSummary.expectedRevenue)}
            </span>
          </div>
        </div>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {loading ? (
        <div className="panel loading-state">Loading pipeline...</div>
      ) : (
        <DndContext
          sensors={sensors}
          collisionDetection={closestCorners}
          onDragStart={handleDragStart}
          onDragEnd={(event) => void handleDragEnd(event)}
        >
          <div className="pipeline-board">
            {DEAL_STAGES.map((stage) => (
              <PipelineColumn
                key={stage}
                stage={stage}
                deals={dealsByStage[stage]}
                onAddDeal={(selectedStage) => {
                  setModalStage(selectedStage);
                  setModalOpen(true);
                }}
              />
            ))}
          </div>

          <DragOverlay>
            {activeDeal ? (
              <article
                className={`deal-card is-overlay${activeDeal.is_overdue ? ' is-overdue' : ''}`}
              >
                <DealCardContent deal={activeDeal} isOverlay />
              </article>
            ) : null}
          </DragOverlay>
        </DndContext>
      )}

      <DealModal
        open={modalOpen}
        deal={null}
        defaultStage={modalStage}
        organizations={organizations}
        contacts={contacts}
        onClose={() => setModalOpen(false)}
        onSubmit={handleCreateDeal}
      />
    </div>
  );
}
