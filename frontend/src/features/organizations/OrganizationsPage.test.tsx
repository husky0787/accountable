import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api, type Organization, type OrganizationDetail } from '../../api';
import { OrganizationDetailPage } from './OrganizationDetailPage';
import { OrganizationsPage } from './OrganizationsPage';

const sampleOrgs: Organization[] = [
  {
    id: 1,
    name: 'Northwind Logistics',
    website: 'https://northwind.example.com',
    industry: 'Logistics',
    notes: 'Regional freight',
    contacts_count: 2,
    deals_count: 3,
    created_by: 'Alex Chen',
    updated_by: 'Maya Lin',
    created_at: '2026-01-01T00:00:00',
    updated_at: '2026-01-01T00:00:00',
  },
];

const sampleOrgDetail: OrganizationDetail = {
  ...sampleOrgs[0],
  contacts: [
    {
      id: 10,
      name: 'Hannah Lindqvist',
      email: 'hannah@northwind.example.com',
      phone: '555-0100',
      job_title: 'VP Ops',
      organization_id: 1,
      organization_name: 'Northwind Logistics',
      status: 'customer',
      created_by: 'Sample data',
      updated_by: 'Sample data',
      created_at: '2026-01-01T00:00:00',
      updated_at: '2026-01-01T00:00:00',
    },
  ],
  deals: [
    {
      id: 20,
      name: 'Midwest Hub',
      organization_id: 1,
      organization_name: 'Northwind Logistics',
      contact_id: 10,
      contact_name: 'Hannah Lindqvist',
      stage: 'Negotiation',
      value: 68000,
      probability: 75,
      expected_revenue: 51000,
      close_date: '2026-01-01',
      is_overdue: true,
      position: 0,
      created_by: 'Sample data',
      updated_by: 'Sample data',
    },
  ],
};

describe('Organizations views', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists, validates, and creates organizations', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.organizations, 'list').mockResolvedValue(sampleOrgs);
    const createOrg = vi.spyOn(api.organizations, 'create').mockResolvedValue({
      ...sampleOrgs[0],
      id: 2,
      name: 'Helios Mfg',
    });

    render(
      <MemoryRouter>
        <OrganizationsPage />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByText('Northwind Logistics')).toBeInTheDocument(),
    );

    await user.click(screen.getByRole('button', { name: 'New organization' }));
    await user.click(
      screen.getByRole('button', { name: 'Create organization' }),
    );
    expect(
      screen.getByText('Organization name is required.'),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'Helios Mfg' },
    });
    fireEvent.change(screen.getByLabelText('Website'), {
      target: { value: 'ftp://bad.example.com' },
    });
    await user.click(
      screen.getByRole('button', { name: 'Create organization' }),
    );
    expect(
      screen.getByText('Website must start with http:// or https://.'),
    ).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Website'), {
      target: { value: 'https://helios.example.com' },
    });
    await user.click(
      screen.getByRole('button', { name: 'Create organization' }),
    );
    await waitFor(() => expect(createOrg).toHaveBeenCalledTimes(1));
  });

  it('edits and deletes organizations with impact counts', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.organizations, 'list').mockResolvedValue(sampleOrgs);
    const updateOrg = vi
      .spyOn(api.organizations, 'update')
      .mockResolvedValue(sampleOrgs[0]);
    const deleteOrg = vi.spyOn(api.organizations, 'delete').mockResolvedValue({
      deleted: true,
      id: 1,
      unlinked_contacts: 2,
      unlinked_deals: 3,
    });

    render(
      <MemoryRouter>
        <OrganizationsPage />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByText('Northwind Logistics')).toBeInTheDocument(),
    );

    await user.click(
      screen.getByRole('button', { name: 'Edit Northwind Logistics' }),
    );
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(updateOrg).toHaveBeenCalledWith(1, expect.any(Object)),
    );

    await user.click(
      screen.getByRole('button', { name: 'Delete Northwind Logistics' }),
    );
    expect(
      screen.getByText(/2 linked contacts will remain/),
    ).toBeInTheDocument();
    expect(screen.getByText(/3 linked deals will remain/)).toBeInTheDocument();
    await user.click(
      screen.getByRole('button', { name: 'Delete organization' }),
    );
    await waitFor(() => expect(deleteOrg).toHaveBeenCalledWith(1));
  });

  it('renders organization detail page with linked contacts and deals', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.organizations, 'get').mockResolvedValue(sampleOrgDetail);
    const deleteOrg = vi.spyOn(api.organizations, 'delete').mockResolvedValue({
      deleted: true,
      id: 1,
      unlinked_contacts: 1,
      unlinked_deals: 1,
    });

    render(
      <MemoryRouter initialEntries={['/organizations/1']}>
        <Routes>
          <Route
            path="/organizations/:id"
            element={<OrganizationDetailPage />}
          />
          <Route path="/organizations" element={<div>Orgs Home</div>} />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(
        screen.getByRole('heading', { name: 'Northwind Logistics' }),
      ).toBeInTheDocument(),
    );
    expect(screen.getByText('Hannah Lindqvist')).toBeInTheDocument();
    expect(screen.getByText('Midwest Hub')).toBeInTheDocument();
    expect(screen.getByText('Overdue')).toBeInTheDocument();
    expect(screen.getByText('Added by')).toBeInTheDocument();
    expect(screen.getByText('Alex Chen')).toBeInTheDocument();
    expect(screen.getByText('Last updated by')).toBeInTheDocument();
    expect(screen.getByText('Maya Lin')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Delete' }));
    await user.click(
      screen.getByRole('button', { name: 'Delete organization' }),
    );
    await waitFor(() => expect(deleteOrg).toHaveBeenCalledWith(1));
    await waitFor(() =>
      expect(screen.getByText('Orgs Home')).toBeInTheDocument(),
    );
  });

  it('shows empty linked states when an organization has no contacts or deals and handles fetch errors', async () => {
    vi.spyOn(api.organizations, 'get')
      .mockResolvedValueOnce({
        ...sampleOrgDetail,
        website: null,
        notes: null,
        contacts: [],
        deals: [],
      })
      .mockRejectedValueOnce(new Error('Organization not found'));

    const { unmount } = render(
      <MemoryRouter initialEntries={['/organizations/1']}>
        <Routes>
          <Route
            path="/organizations/:id"
            element={<OrganizationDetailPage />}
          />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(
        screen.getByText('No contacts linked to this organization yet.'),
      ).toBeInTheDocument(),
    );
    expect(
      screen.getByText('No deals linked to this organization yet.'),
    ).toBeInTheDocument();

    unmount();

    render(
      <MemoryRouter initialEntries={['/organizations/999']}>
        <Routes>
          <Route
            path="/organizations/:id"
            element={<OrganizationDetailPage />}
          />
        </Routes>
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByText('Organization not found')).toBeInTheDocument(),
    );
  });
});
