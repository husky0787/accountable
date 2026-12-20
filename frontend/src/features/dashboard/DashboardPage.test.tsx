import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, type DashboardData } from '../../api';
import { DashboardPage } from './DashboardPage';

const sampleDashboard: DashboardData = {
  kpis: {
    open_pipeline_value: 100000,
    open_expected_revenue: 51000,
    open_deals_count: 4,
    won_deals_count: 2,
    won_revenue_total: 80000,
    won_this_month_revenue: 30000,
    won_this_month_count: 1,
    average_won_value: 40000,
    overdue_deals_count: 1,
  },
  funnel: [
    {
      stage: 'New',
      default_probability: 10,
      current_count: 1,
      current_value: 10000,
      cumulative_count: 5,
      cumulative_value: 150000,
      conversion_pct: 100,
    },
    {
      stage: 'Won',
      default_probability: 100,
      current_count: 1,
      current_value: 50000,
      cumulative_count: 1,
      cumulative_value: 50000,
      conversion_pct: 33.3,
    },
  ],
  monthly_series: [
    {
      month: '2026-12',
      label: 'Dec',
      won_revenue: 30000,
      expected_revenue: 51000,
      won_count: 1,
      open_count: 4,
      lost_count: 0,
    },
  ],
  recent_activities: [
    {
      id: 1,
      type: 'call',
      description: 'Called customer about renewal',
      occurred_at: '2026-12-10T10:00:00',
      contact_id: 2,
      contact_name: 'Hannah Lindqvist',
      deal_id: 3,
      deal_name: 'Midwest Hub',
      follow_up_date: null,
      follow_up_done: false,
      is_overdue: false,
      created_by: 'Sample data',
      updated_by: 'Sample data',
      created_at: '2026-12-10T10:00:00',
      updated_at: '2026-12-10T10:00:00',
    },
  ],
  follow_ups: [
    {
      id: 10,
      type: 'email',
      description: 'Send revised quote',
      occurred_at: '2026-12-08T10:00:00',
      contact_id: 2,
      contact_name: 'Hannah Lindqvist',
      deal_id: 3,
      deal_name: 'Midwest Hub',
      follow_up_date: '2026-12-09',
      follow_up_done: false,
      is_overdue: true,
      due_status: 'overdue',
      created_by: 'Sample data',
      updated_by: 'Sample data',
      created_at: '2026-12-08T10:00:00',
      updated_at: '2026-12-08T10:00:00',
    },
    {
      id: 11,
      type: 'note',
      description: 'Prepare contract',
      occurred_at: '2026-12-12T10:00:00',
      contact_id: null,
      contact_name: null,
      deal_id: 3,
      deal_name: 'Midwest Hub',
      follow_up_date: '2026-12-15',
      follow_up_done: false,
      is_overdue: false,
      due_status: 'due_soon',
      created_by: 'Sample data',
      updated_by: 'Sample data',
      created_at: '2026-12-12T10:00:00',
      updated_at: '2026-12-12T10:00:00',
    },
  ],
};

describe('DashboardPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders KPIs, charts, follow-ups, and marks a follow-up done', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.dashboard, 'get')
      .mockResolvedValueOnce(sampleDashboard)
      .mockResolvedValueOnce({
        ...sampleDashboard,
        follow_ups: [],
      });
    const updateActivity = vi
      .spyOn(api.activities, 'update')
      .mockResolvedValue({
        ...sampleDashboard.follow_ups[0],
        follow_up_done: true,
      });

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByTestId('kpi-open-pipeline')).toHaveTextContent(
        '$100,000',
      ),
    );
    expect(screen.getByTestId('kpi-expected-revenue')).toHaveTextContent(
      '$51,000',
    );
    expect(screen.getByTestId('kpi-won-revenue')).toHaveTextContent('$80,000');
    expect(screen.getByTestId('kpi-deals-won')).toHaveTextContent('2');
    expect(screen.getByText('Revenue won by month')).toBeInTheDocument();
    expect(screen.getByText('Deals won by month')).toBeInTheDocument();
    expect(
      screen.getByText('Called customer about renewal'),
    ).toBeInTheDocument();

    await user.click(
      screen.getByRole('checkbox', {
        name: /Mark follow-up done: Send revised quote/i,
      }),
    );

    await waitFor(() =>
      expect(updateActivity).toHaveBeenCalledWith(10, { follow_up_done: true }),
    );
    await waitFor(() =>
      expect(screen.getByText('All caught up')).toBeInTheDocument(),
    );
  });

  it('displays an error banner when dashboard loading fails', async () => {
    vi.spyOn(api.dashboard, 'get').mockRejectedValue(new Error('API offline'));

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByText('API offline')).toBeInTheDocument(),
    );
  });

  it('renders upcoming due badge, empty activity state, and follow-up error banner', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.dashboard, 'get').mockResolvedValue({
      ...sampleDashboard,
      recent_activities: [],
      follow_ups: [
        {
          ...sampleDashboard.follow_ups[0],
          id: 99,
          is_overdue: false,
          due_status: 'upcoming',
        },
      ],
    });
    vi.spyOn(api.activities, 'update').mockRejectedValue(
      new Error('Update failed'),
    );

    render(
      <MemoryRouter>
        <DashboardPage />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByText('No activity recorded yet.')).toBeInTheDocument(),
    );
    expect(screen.getByText('Dec 9, 2026')).toBeInTheDocument();

    await user.click(
      screen.getByRole('checkbox', {
        name: /Mark follow-up done: Send revised quote/i,
      }),
    );
    await waitFor(() =>
      expect(screen.getByText('Update failed')).toBeInTheDocument(),
    );
  });
});
