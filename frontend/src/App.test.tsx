import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, type DashboardData, type Deal } from './api';
import App from './App';
import { TEST_AUTH_STORAGE_KEY } from './features/auth/authClient';
import { THEME_STORAGE_KEY, ThemeProvider } from './theme';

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

function seedSignedInSession(): void {
  window.localStorage.setItem(
    TEST_AUTH_STORAGE_KEY,
    JSON.stringify({
      accessToken: 'unit-test-token',
      user: {
        id: 'test-alex@example.com',
        email: 'alex@example.com',
        display_name: 'Alex Chen',
      },
    }),
  );
}

describe('App shell', () => {
  afterEach(() => {
    window.localStorage.clear();
    vi.restoreAllMocks();
  });

  it('shows SignInPage without App Shell on any route when signed out', async () => {
    vi.spyOn(api.auth, 'config').mockResolvedValue({
      mode: 'test',
      supabase_url: null,
      supabase_publishable_key: null,
    });

    window.history.pushState({}, '', '/organizations');
    render(
      <ThemeProvider>
        <App />
      </ThemeProvider>,
    );

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Sign in' }),
      ).toBeInTheDocument(),
    );
    expect(
      screen.queryByRole('link', { name: 'Organizations' }),
    ).not.toBeInTheDocument();
  });

  it('renders navigation, global search, user menu, and creates a deal when signed in', async () => {
    const user = userEvent.setup();
    seedSignedInSession();
    vi.spyOn(api.auth, 'config').mockResolvedValue({
      mode: 'test',
      supabase_url: null,
      supabase_publishable_key: null,
    });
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
      created_by: 'Alex Chen',
      updated_by: 'Alex Chen',
    } as Deal);

    window.history.pushState({}, '', '/');
    render(
      <ThemeProvider>
        <App />
      </ThemeProvider>,
    );

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Dashboard' }),
      ).toBeInTheDocument(),
    );

    expect(
      screen.getByRole('combobox', { name: 'Search records' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'User menu for Alex Chen' }),
    ).toHaveTextContent('AC');
    expect(
      screen.queryByRole('button', { name: 'Dark' }),
    ).not.toBeInTheDocument();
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

    fireEvent.change(screen.getByLabelText('Deal name'), {
      target: { value: 'Global Deal' },
    });
    fireEvent.change(screen.getByLabelText('Value ($ USD)'), {
      target: { value: '5000' },
    });
    await user.click(screen.getByRole('button', { name: 'Create deal' }));

    await waitFor(() => expect(createDeal).toHaveBeenCalledTimes(1));
  });

  it('switches Light/Dark/System theme from the UserMenu and persists across sections', async () => {
    const user = userEvent.setup();
    seedSignedInSession();
    vi.spyOn(api.auth, 'config').mockResolvedValue({
      mode: 'test',
      supabase_url: null,
      supabase_publishable_key: null,
    });
    vi.spyOn(api.dashboard, 'get').mockResolvedValue(emptyDashboard);
    vi.spyOn(api.organizations, 'list').mockResolvedValue([]);
    vi.spyOn(api.contacts, 'list').mockResolvedValue([]);
    vi.spyOn(api.deals, 'list').mockResolvedValue([]);

    window.history.pushState({}, '', '/');
    render(
      <ThemeProvider>
        <App />
      </ThemeProvider>,
    );

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Dashboard' }),
      ).toBeInTheDocument(),
    );

    expect(document.documentElement.dataset.theme).toBe('light');

    const menuTrigger = screen.getByRole('button', {
      name: 'User menu for Alex Chen',
    });
    await user.click(menuTrigger);
    await user.click(screen.getByRole('button', { name: 'Dark' }));

    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('dark');

    await user.click(screen.getByRole('link', { name: 'Organizations' }));
    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Organizations' }),
      ).toBeInTheDocument(),
    );
    expect(document.documentElement.dataset.theme).toBe('dark');

    await user.click(menuTrigger);
    await user.click(screen.getByRole('button', { name: 'Light' }));
    expect(document.documentElement.dataset.theme).toBe('light');
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('light');

    await user.click(screen.getByRole('button', { name: 'System' }));
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe('system');
  });
});
