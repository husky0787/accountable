import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { api, type Deal } from '../../api';
import { applyDealMove, PipelinePage } from './PipelinePage';

const sampleDeals: Deal[] = [
  {
    id: 1,
    name: 'New Deal A',
    organization_id: 1,
    organization_name: 'Northwind',
    contact_id: null,
    contact_name: null,
    stage: 'New',
    value: 10000,
    probability: 10,
    expected_revenue: 1000,
    close_date: '2026-10-01',
    is_overdue: false,
    position: 0,
    created_by: 'Sample data',
    updated_by: 'Sample data',
  },
  {
    id: 2,
    name: 'Late Proposal',
    organization_id: 2,
    organization_name: 'Helios',
    contact_id: null,
    contact_name: null,
    stage: 'Proposal',
    value: 40000,
    probability: 50,
    expected_revenue: 20000,
    close_date: '2026-01-05',
    is_overdue: true,
    position: 0,
    created_by: 'Sample data',
    updated_by: 'Sample data',
  },
  {
    id: 3,
    name: 'Closed Won Deal',
    organization_id: 2,
    organization_name: 'Helios',
    contact_id: null,
    contact_name: null,
    stage: 'Won',
    value: 50000,
    probability: 100,
    expected_revenue: 50000,
    close_date: '2026-02-15',
    is_overdue: false,
    position: 0,
    created_by: 'Sample data',
    updated_by: 'Sample data',
  },
];

describe('PipelinePage', () => {
  it('renders all 6 columns with accurate open totals, expected revenue, and overdue flags', async () => {
    vi.spyOn(api.deals, 'list').mockResolvedValue(sampleDeals);
    vi.spyOn(api.organizations, 'list').mockResolvedValue([]);
    vi.spyOn(api.contacts, 'list').mockResolvedValue([]);

    render(
      <MemoryRouter>
        <PipelinePage />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByText('New Deal A')).toBeInTheDocument(),
    );

    for (const stage of [
      'New',
      'Qualified',
      'Proposal',
      'Negotiation',
      'Won',
      'Lost',
    ]) {
      expect(
        screen.getByLabelText(`${stage} stage column`),
      ).toBeInTheDocument();
    }

    // Open pipeline = 10,000 + 40,000 = $50,000; Expected = 1,000 + 20,000 = $21,000
    expect(screen.getByTestId('pipeline-open-value')).toHaveTextContent(
      '$50,000',
    );
    expect(screen.getByTestId('pipeline-expected-revenue')).toHaveTextContent(
      '$21,000',
    );
    expect(screen.getByText('Overdue')).toBeInTheDocument();
  });

  it('recalculates stage probability and positions immediately on move', () => {
    const moved = applyDealMove(sampleDeals, 1, 'Negotiation', 0);
    const updated = moved.find((d) => d.id === 1)!;
    expect(updated.stage).toBe('Negotiation');
    expect(updated.probability).toBe(75);
    expect(updated.expected_revenue).toBe(7500);
    expect(updated.position).toBe(0);

    const sameStage = applyDealMove(sampleDeals, 2, 'Proposal', 0);
    expect(sameStage.find((d) => d.id === 2)?.probability).toBe(50);

    expect(applyDealMove(sampleDeals, 999, 'Won', 0)).toEqual(sampleDeals);
  });

  it('opens new deal modal pre-selected for a column and creates a deal', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.deals, 'list').mockResolvedValue(sampleDeals);
    vi.spyOn(api.organizations, 'list').mockResolvedValue([]);
    vi.spyOn(api.contacts, 'list').mockResolvedValue([]);
    const createDeal = vi
      .spyOn(api.deals, 'create')
      .mockResolvedValue(sampleDeals[0]);

    render(
      <MemoryRouter>
        <PipelinePage />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByText('New Deal A')).toBeInTheDocument(),
    );

    await user.click(
      screen.getByRole('button', { name: 'Add deal to Qualified' }),
    );
    expect(screen.getByLabelText('Stage')).toHaveValue('Qualified');
    await user.type(screen.getByLabelText('Deal name'), 'Qualified Deal');
    await user.click(screen.getByRole('button', { name: 'Create deal' }));
    await waitFor(() => expect(createDeal).toHaveBeenCalledTimes(1));
  });

  it('applies central CSS tokens to stage column header pills', async () => {
    vi.spyOn(api.deals, 'list').mockResolvedValue(sampleDeals);
    vi.spyOn(api.organizations, 'list').mockResolvedValue([]);
    vi.spyOn(api.contacts, 'list').mockResolvedValue([]);

    const { container } = render(
      <MemoryRouter>
        <PipelinePage />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByText('New Deal A')).toBeInTheDocument(),
    );

    const wonPill = container.querySelector(
      '[data-stage-column="Won"] .stage-pill',
    ) as HTMLElement;
    expect(wonPill.style.background).toBe('var(--won-bg)');
    expect(wonPill.style.color).toBe('var(--won-text)');

    const negotiationPill = container.querySelector(
      '[data-stage-column="Negotiation"] .stage-pill',
    ) as HTMLElement;
    expect(negotiationPill.style.background).toBe('var(--cerulean-solid)');
    expect(negotiationPill.style.color).toBe('var(--on-cerulean-solid)');

    const newPill = container.querySelector(
      '[data-stage-column="New"] .stage-pill',
    ) as HTMLElement;
    expect(newPill.style.background).toBe('var(--sea-green)');
    expect(newPill.style.color).toBe('var(--ink-on-accent)');
  });
});
