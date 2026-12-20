import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, type ContactDetail } from '../../api';
import { ContactDetailPage } from './ContactDetailPage';

const sampleDetail: ContactDetail = {
  id: 5,
  name: 'Elena Rostova',
  email: 'elena@solstice.example.com',
  phone: '(415) 555-0188',
  job_title: 'Director of Engineering',
  organization_id: 4,
  organization_name: 'Solstice Energy Group',
  status: 'qualified',
  sole_activities_count: 1,
  created_by: 'Alex Chen',
  updated_by: 'Maya Lin',
  created_at: '2026-01-01T00:00:00',
  updated_at: '2026-01-01T00:00:00',
  organization: {
    id: 4,
    name: 'Solstice Energy Group',
    industry: 'Clean Energy',
    website: 'https://solstice.example.com',
  },
  deals: [
    {
      id: 9,
      name: 'Commercial Grid Analytics',
      organization_id: 4,
      organization_name: 'Solstice Energy Group',
      contact_id: 5,
      contact_name: 'Elena Rostova',
      stage: 'Negotiation',
      value: 52500,
      probability: 75,
      expected_revenue: 39375,
      close_date: '2026-01-01',
      is_overdue: true,
      position: 0,
      created_by: 'Sample data',
      updated_by: 'Sample data',
    },
  ],
  activities: [
    {
      id: 1,
      type: 'call',
      description: 'Reviewed SLA',
      occurred_at: '2026-12-01T10:00:00',
      contact_id: 5,
      contact_name: 'Elena Rostova',
      deal_id: 9,
      deal_name: 'Commercial Grid Analytics',
      follow_up_date: null,
      follow_up_done: false,
      is_overdue: false,
      created_by: 'Sample data',
      updated_by: 'Sample data',
      created_at: '2026-12-01T10:00:00',
      updated_at: '2026-12-01T10:00:00',
    },
    {
      id: 2,
      type: 'note',
      description: 'Standalone note',
      occurred_at: '2026-11-29T10:00:00',
      contact_id: 5,
      contact_name: 'Elena Rostova',
      deal_id: null,
      deal_name: null,
      follow_up_date: null,
      follow_up_done: false,
      is_overdue: false,
      created_by: 'Sam Rivera',
      updated_by: 'Sam Rivera',
      created_at: '2026-11-29T10:00:00',
      updated_at: '2026-11-29T10:00:00',
    },
  ],
};

describe('ContactDetailPage', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('displays contact details with attribution, edits, and logs activity', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.contacts, 'get').mockResolvedValue(sampleDetail);
    vi.spyOn(api.organizations, 'list').mockResolvedValue([]);
    const updateContact = vi
      .spyOn(api.contacts, 'update')
      .mockResolvedValue(sampleDetail);
    const createActivity = vi
      .spyOn(api.activities, 'create')
      .mockResolvedValue(sampleDetail.activities[0]);

    render(
      <MemoryRouter initialEntries={['/contacts/5']}>
        <Routes>
          <Route path="/contacts/:id" element={<ContactDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Elena Rostova' }),
      ).toBeInTheDocument(),
    );
    expect(
      screen.getAllByText('Commercial Grid Analytics').length,
    ).toBeGreaterThan(0);
    expect(screen.getByText('Reviewed SLA')).toBeInTheDocument();
    expect(screen.getByText('Added by')).toBeInTheDocument();
    expect(screen.getByText('Alex Chen')).toBeInTheDocument();
    expect(screen.getByText('Last updated by')).toBeInTheDocument();
    expect(screen.getByText('Maya Lin')).toBeInTheDocument();
    expect(screen.getByText('Sample data')).toBeInTheDocument();
    expect(screen.getByText('Sam Rivera')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Edit' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(updateContact).toHaveBeenCalledWith(5, expect.any(Object)),
    );

    fireEvent.change(screen.getByLabelText('Activity details'), {
      target: { value: 'Follow-up call' },
    });
    await user.click(screen.getByRole('button', { name: '+ Log activity' }));
    await waitFor(() => expect(createActivity).toHaveBeenCalledTimes(1));
  });

  it('shows impact counts and deletes contact', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.contacts, 'get').mockResolvedValue(sampleDetail);
    vi.spyOn(api.organizations, 'list').mockResolvedValue([]);
    const deleteContact = vi.spyOn(api.contacts, 'delete').mockResolvedValue({
      deleted: true,
      id: 5,
      unlinked_deals: 1,
      deleted_activities: 1,
      unlinked_activities: 1,
    });

    render(
      <MemoryRouter initialEntries={['/contacts/5']}>
        <Routes>
          <Route path="/contacts/:id" element={<ContactDetailPage />} />
          <Route path="/contacts" element={<div>Contacts Home</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Elena Rostova' }),
      ).toBeInTheDocument(),
    );

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(
      screen.getByText(/1 linked deal will remain unlinked/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/1 contact-only activity will be deleted/),
    ).toBeInTheDocument();
    expect(
      screen.getByText(/1 shared activity will remain on their deal/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete contact' }));
    await waitFor(() => expect(deleteContact).toHaveBeenCalledWith(5));
    await waitFor(() =>
      expect(screen.getByText('Contacts Home')).toBeInTheDocument(),
    );
  });

  it('shows empty deal state when unlinked and shows error banner on fetch failure', async () => {
    vi.spyOn(api.contacts, 'get')
      .mockResolvedValueOnce({
        ...sampleDetail,
        email: null,
        phone: null,
        job_title: null,
        organization_id: null,
        organization_name: null,
        organization: null,
        deals: [],
        activities: [],
      })
      .mockRejectedValueOnce(new Error('Contact not found'));
    vi.spyOn(api.organizations, 'list').mockResolvedValue([]);

    const { unmount } = render(
      <MemoryRouter initialEntries={['/contacts/5']}>
        <Routes>
          <Route path="/contacts/:id" element={<ContactDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(
        screen.getByText('No deals linked to this contact.'),
      ).toBeInTheDocument(),
    );
    expect(screen.getByText('No activity logged yet')).toBeInTheDocument();

    unmount();

    render(
      <MemoryRouter initialEntries={['/contacts/999']}>
        <Routes>
          <Route path="/contacts/:id" element={<ContactDetailPage />} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByText('Contact not found')).toBeInTheDocument(),
    );
  });
});
