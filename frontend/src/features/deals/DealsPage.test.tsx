import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, type Deal, type DealDetail } from '../../api';
import { DealDetailPage } from './DealDetailPage';
import { DealsPage } from './DealsPage';

const sampleDeals: Deal[] = [
  {
    id: 1,
    name: 'Fleet Service',
    organization_id: 2,
    organization_name: 'Vanguard',
    contact_id: 3,
    contact_name: 'Rachel Alvarez',
    stage: 'Proposal',
    value: 54000,
    probability: 50,
    expected_revenue: 27000,
    close_date: '2026-01-01',
    is_overdue: true,
    position: 0,
    activities_count: 3,
    sole_activities_count: 1,
    created_by: 'Alex Chen',
    updated_by: 'Maya Lin',
  },
];

const sampleDealDetail: DealDetail = {
  ...sampleDeals[0],
  sole_activities_count: 1,
  organization: {
    id: 2,
    name: 'Vanguard',
    industry: 'Field Services',
    website: 'https://vanguard.example.com',
  },
  contact: {
    id: 3,
    name: 'Rachel Alvarez',
    email: 'rachel@vanguard.example.com',
    phone: '555-0199',
    job_title: 'Director',
    status: 'qualified',
  },
  activities: [
    {
      id: 11,
      type: 'note',
      description: 'Sent deck',
      occurred_at: '2026-12-01T10:00:00',
      contact_id: 3,
      contact_name: 'Rachel Alvarez',
      deal_id: 1,
      deal_name: 'Fleet Service',
      follow_up_date: null,
      follow_up_done: false,
      is_overdue: false,
      created_by: 'Sample data',
      updated_by: 'Sample data',
      created_at: '2026-12-01T10:00:00',
      updated_at: '2026-12-01T10:00:00',
    },
  ],
};

describe('Deals views', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists and creates deals', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.deals, 'list').mockResolvedValue(sampleDeals);
    vi.spyOn(api.organizations, 'list').mockResolvedValue([]);
    vi.spyOn(api.contacts, 'list').mockResolvedValue([]);
    const createDeal = vi
      .spyOn(api.deals, 'create')
      .mockResolvedValue(sampleDeals[0]);

    render(
      <MemoryRouter>
        <DealsPage />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByText('Fleet Service')).toBeInTheDocument(),
    );
    expect(screen.getByText('Overdue')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'New deal' }));
    fireEvent.change(screen.getByLabelText('Deal name'), {
      target: { value: 'New Deal' },
    });
    await user.click(screen.getByRole('button', { name: 'Create deal' }));
    await waitFor(() => expect(createDeal).toHaveBeenCalledTimes(1));
  });

  it('edits and deletes deals with activity impact counts', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.deals, 'list').mockResolvedValue(sampleDeals);
    vi.spyOn(api.organizations, 'list').mockResolvedValue([]);
    vi.spyOn(api.contacts, 'list').mockResolvedValue([]);
    const updateDeal = vi
      .spyOn(api.deals, 'update')
      .mockResolvedValue(sampleDeals[0]);
    const deleteDeal = vi.spyOn(api.deals, 'delete').mockResolvedValue({
      deleted: true,
      id: 1,
      deleted_activities: 1,
      unlinked_activities: 2,
    });

    render(
      <MemoryRouter>
        <DealsPage />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByText('Fleet Service')).toBeInTheDocument(),
    );

    await user.click(
      screen.getByRole('button', { name: 'Edit Fleet Service' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(updateDeal).toHaveBeenCalledWith(1, expect.any(Object)),
    );

    await user.click(
      screen.getByRole('button', { name: 'Delete Fleet Service' }),
    );
    expect(
      screen.getByText(/1 deal-only activity will be permanently deleted/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/2 shared activities will remain on their contact/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete deal' }));
    await waitFor(() => expect(deleteDeal).toHaveBeenCalledWith(1));
  });

  it('supports quick stage and metric updates on DealDetailPage', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.deals, 'get').mockResolvedValue(sampleDealDetail);
    vi.spyOn(api.organizations, 'list').mockResolvedValue([]);
    vi.spyOn(api.contacts, 'list').mockResolvedValue([]);
    const updateDeal = vi
      .spyOn(api.deals, 'update')
      .mockResolvedValue(sampleDeals[0]);

    render(
      <MemoryRouter initialEntries={['/deals/1']}>
        <Routes>
          <Route path="/deals/:id" element={<DealDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Fleet Service' }),
      ).toBeInTheDocument(),
    );
    expect(screen.getByText('Added by')).toBeInTheDocument();
    expect(screen.getByText('Alex Chen')).toBeInTheDocument();
    expect(screen.getByText('Last updated by')).toBeInTheDocument();
    expect(screen.getByText('Maya Lin')).toBeInTheDocument();
    expect(screen.getByText('Sample data')).toBeInTheDocument();

    await user.selectOptions(
      screen.getByLabelText('Quick stage update'),
      'Negotiation',
    );
    await waitFor(() =>
      expect(updateDeal).toHaveBeenCalledWith(1, { stage: 'Negotiation' }),
    );

    fireEvent.change(screen.getByLabelText('Quick value ($)'), {
      target: { value: '60000' },
    });
    fireEvent.change(screen.getByLabelText('Quick prob (%)'), {
      target: { value: '80' },
    });
    await user.click(screen.getByRole('button', { name: 'Update' }));

    await waitFor(() =>
      expect(updateDeal).toHaveBeenCalledWith(1, {
        value: 60000,
        probability: 80,
      }),
    );

    const probInput = screen.getByLabelText('Quick prob (%)');
    fireEvent.change(probInput, { target: { value: '150' } });
    fireEvent.submit(probInput.closest('form')!);
    expect(
      screen.getByText('Probability must be between 0 and 100.'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(updateDeal).toHaveBeenCalledTimes(3));
  });

  it('deletes a deal from DealDetailPage and navigates to deals list', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.deals, 'get').mockResolvedValue(sampleDealDetail);
    vi.spyOn(api.organizations, 'list').mockResolvedValue([]);
    vi.spyOn(api.contacts, 'list').mockResolvedValue([]);
    const deleteDeal = vi.spyOn(api.deals, 'delete').mockResolvedValue({
      deleted: true,
      id: 1,
      deleted_activities: 0,
      unlinked_activities: 1,
    });

    render(
      <MemoryRouter initialEntries={['/deals/1']}>
        <Routes>
          <Route path="/deals/:id" element={<DealDetailPage />} />
          <Route path="/deals" element={<div>Deals Home</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Fleet Service' }),
      ).toBeInTheDocument(),
    );
    expect(screen.getByText('Added by')).toBeInTheDocument();
    expect(screen.getByText('Alex Chen')).toBeInTheDocument();
    expect(screen.getByText('Last updated by')).toBeInTheDocument();
    expect(screen.getByText('Maya Lin')).toBeInTheDocument();
    expect(screen.getByText('Sample data')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(screen.getByRole('button', { name: 'Delete deal' }));
    await waitFor(() => expect(deleteDeal).toHaveBeenCalledWith(1));
    await waitFor(() =>
      expect(screen.getByText('Deals Home')).toBeInTheDocument(),
    );
  });

  it('resets DealDetailPage state immediately when navigating to another deal ID', async () => {
    const deferred: { resolve: ((detail: DealDetail) => void) | null } = {
      resolve: null,
    };
    vi.spyOn(api.deals, 'get').mockImplementation((id) => {
      if (id === 1) return Promise.resolve(sampleDealDetail);
      return new Promise<DealDetail>((resolve) => {
        deferred.resolve = resolve;
      });
    });
    vi.spyOn(api.organizations, 'list').mockResolvedValue([]);
    vi.spyOn(api.contacts, 'list').mockResolvedValue([]);

    render(
      <MemoryRouter initialEntries={['/deals/1']}>
        <Link to="/deals/10">Go to deal 10</Link>
        <Routes>
          <Route path="/deals/:id" element={<DealDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Fleet Service' }),
      ).toBeInTheDocument(),
    );
    expect(screen.getByLabelText('Quick value ($)')).toHaveValue(
      sampleDealDetail.value,
    );

    fireEvent.click(screen.getByRole('link', { name: 'Go to deal 10' }));

    // Deal 1's form must be cleared immediately while deal 10 is still loading.
    expect(screen.getByText('Loading deal...')).toBeInTheDocument();
    expect(screen.queryByLabelText('Quick value ($)')).not.toBeInTheDocument();

    deferred.resolve?.({
      ...sampleDealDetail,
      id: 10,
      name: 'Enterprise Rollout',
      value: 90000,
      probability: 50,
    });

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Enterprise Rollout' }),
      ).toBeInTheDocument(),
    );
    expect(screen.getByLabelText('Quick value ($)')).toHaveValue(90000);
  });
});
