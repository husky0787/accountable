import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, type DashboardData, type Deal } from './api';
import App from './App';
import { THEME_STORAGE_KEY } from './theme';

const emptyDashboard: DashboardData = {
  kpis: {
    open_pipeline_value: 0,
    open_expected_revenue: 0,
    open_deals_count: 0,
    won_deals_count: 0,
    won_revenue_total: 0,
    won_this_month_revenue: 0,
    won_this_month_count: 0,
    average_won_value: 0,
    overdue_deals_count: 0,
  },
  funnel: [
    {
      stage: 'New',
      default_probability: 10,
      current_count: 0,
      current_value: 0,
      cumulative_count: 0,
      cumulative_value: 0,
      conversion_pct: 0,
    },
  ],
  monthly_series: [],
  recent_activities: [],
  follow_ups: [],
};

describe('App shell', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders navigation links and creates a deal from the global button', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.dashboard, 'get').mockResolvedValue(emptyDashboard);
    vi.spyOn(api.organizations, 'list').mockResolvedValue([]);
    vi.spyOn(api.contacts, 'list').mockResolvedValue([]);
    const createDeal = vi.spyOn(api.deals, 'create').mockResolvedValue({
      id: 10,
      name: 'Global Deal',
      organization_id: null,
      organization_name: null,
      contact_id: null,
      contact_name: null,
      stage: 'New',
      value: 5000,
      probability: 10,
      expected_revenue: 500,
      close_date: null,
      is_overdue: false,
      position: 0,
    } as Deal);

    window.history.pushState({}, '', '/');
    render(<App />);

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Dashboard' }),
      ).toBeInTheDocument(),
    );

    expect(
      screen.getByRole('link', { name: 'Organizations' }),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Contacts' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Deals' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pipeline' })).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'New deal' }));
    await waitFor(() =>
      expect(screen.getByLabelText('Deal name')).toBeInTheDocument(),
    );

    await user.type(screen.getByLabelText('Deal name'), 'Global Deal');
    await user.type(screen.getByLabelText('Value ($ USD)'), '5000');
    await user.click(screen.getByRole('button', { name: 'Create deal' }));

    await waitFor(() => expect(createDeal).toHaveBeenCalledTimes(1));
  });

  it('renders Dark/Light toggle beside New deal and persists across sections', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.dashboard, 'get').mockResolvedValue(emptyDashboard);
    vi.spyOn(api.organizations, 'list').mockResolvedValue([]);
    vi.spyOn(api.contacts, 'list').mockResolvedValue([]);
    vi.spyOn(api.deals, 'list').mockResolvedValue([]);

    window.history.pushState({}, '', '/');
    render(<App />);

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Dashboard' }),
      ).toBeInTheDocument(),
    );

    expect(document.documentElement.dataset.theme).toBe('light');
    const darkToggle = screen.getByRole('button', { name: 'Dark' });
    const newDealBtn = screen.getByRole('button', { name: 'New deal' });
    expect(darkToggle.parentElement).toBe(newDealBtn.parentElement);

    await user.click(darkToggle);

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');
    expect(screen.getByRole('button', { name: 'Light' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Organizations' }));
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Organizations' }),
      ).toBeInTheDocument(),
    );
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(screen.getByRole('button', { name: 'Light' })).toBeInTheDocument();

    await user.click(screen.getByRole('link', { name: 'Pipeline' }));
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Pipeline' }),
      ).toBeInTheDocument(),
    );
    expect(document.documentElement.dataset.theme).toBe('dark');

    await user.click(screen.getByRole('button', { name: 'Light' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');
    expect(screen.getByRole('button', { name: 'Dark' })).toBeInTheDocument();
  });
});
