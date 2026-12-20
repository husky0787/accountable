import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { api, type Contact } from '../../api';
import { ContactsPage } from './ContactsPage';

const mockContacts: Contact[] = [
  {
    id: 1,
    name: 'Lead Person',
    email: 'lead@example.com',
    phone: null,
    job_title: 'Analyst',
    organization_id: null,
    organization_name: null,
    status: 'lead',
    created_by: 'Sample data',
    updated_by: 'Sample data',
    created_at: '2026-01-01T00:00:00',
    updated_at: '2026-01-01T00:00:00',
  },
  {
    id: 2,
    name: 'Qualified Person',
    email: 'qual@example.com',
    phone: null,
    job_title: 'Manager',
    organization_id: null,
    organization_name: null,
    status: 'qualified',
    created_by: 'Sample data',
    updated_by: 'Sample data',
    created_at: '2026-01-01T00:00:00',
    updated_at: '2026-01-01T00:00:00',
  },
  {
    id: 3,
    name: 'Customer Person',
    email: 'cust@example.com',
    phone: null,
    job_title: 'VP',
    organization_id: null,
    organization_name: null,
    status: 'customer',
    created_by: 'Sample data',
    updated_by: 'Sample data',
    created_at: '2026-01-01T00:00:00',
    updated_at: '2026-01-01T00:00:00',
  },
];

describe('ContactsPage', () => {
  it('filters displayed contacts when clicking status filter pills', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.contacts, 'list').mockResolvedValue(mockContacts);
    vi.spyOn(api.organizations, 'list').mockResolvedValue([]);

    render(
      <MemoryRouter>
        <ContactsPage />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByText('Lead Person')).toBeInTheDocument(),
    );
    expect(screen.getByText('Qualified Person')).toBeInTheDocument();
    expect(screen.getByText('Customer Person')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Customer' }));
    expect(screen.getByText('Customer Person')).toBeInTheDocument();
    expect(screen.queryByText('Lead Person')).not.toBeInTheDocument();
    expect(screen.queryByText('Qualified Person')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'All' }));
    expect(screen.getByText('Lead Person')).toBeInTheDocument();
    expect(screen.getByText('Qualified Person')).toBeInTheDocument();
  });

  it('validates and creates contacts', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.contacts, 'list').mockResolvedValue([mockContacts[0]]);
    vi.spyOn(api.organizations, 'list').mockResolvedValue([
      {
        id: 7,
        name: 'Northwind',
        website: null,
        industry: null,
        notes: null,
        contacts_count: 1,
        deals_count: 0,
        created_by: 'Sample data',
        updated_by: 'Sample data',
        created_at: '2026-01-01T00:00:00',
        updated_at: '2026-01-01T00:00:00',
      },
    ]);
    const createContact = vi
      .spyOn(api.contacts, 'create')
      .mockResolvedValue(mockContacts[0]);

    render(
      <MemoryRouter>
        <ContactsPage />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByText('Lead Person')).toBeInTheDocument(),
    );

    await user.click(screen.getByRole('button', { name: 'New contact' }));
    await user.click(screen.getByRole('button', { name: 'Create contact' }));
    expect(screen.getByText('Contact name is required.')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Full name'), {
      target: { value: 'New Lead' },
    });
    await user.selectOptions(screen.getByLabelText('Status'), 'qualified');
    await user.selectOptions(screen.getByLabelText('Organization'), '7');
    fireEvent.change(screen.getByLabelText('Job title'), {
      target: { value: 'Director' },
    });
    fireEvent.change(screen.getByLabelText('Phone'), {
      target: { value: '555-0101' },
    });
    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'new@example.com' },
    });
    await user.click(screen.getByRole('button', { name: 'Create contact' }));
    await waitFor(() => expect(createContact).toHaveBeenCalledTimes(1));
  });

  it('edits and deletes contacts with impact counts', async () => {
    const user = userEvent.setup();
    vi.spyOn(api.contacts, 'list').mockResolvedValue([
      {
        ...mockContacts[0],
        deals_count: 1,
        activities_count: 2,
        sole_activities_count: 1,
      },
    ]);
    vi.spyOn(api.organizations, 'list').mockResolvedValue([]);
    const updateContact = vi
      .spyOn(api.contacts, 'update')
      .mockResolvedValue(mockContacts[0]);
    const deleteContact = vi.spyOn(api.contacts, 'delete').mockResolvedValue({
      deleted: true,
      id: 1,
      unlinked_deals: 1,
      deleted_activities: 1,
      unlinked_activities: 1,
    });

    render(
      <MemoryRouter>
        <ContactsPage />
      </MemoryRouter>,
    );

    await waitFor(() =>
      expect(screen.getByText('Lead Person')).toBeInTheDocument(),
    );

    await user.click(screen.getByRole('button', { name: 'Edit Lead Person' }));
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() =>
      expect(updateContact).toHaveBeenCalledWith(1, expect.any(Object)),
    );

    await user.click(
      screen.getByRole('button', { name: 'Delete Lead Person' }),
    );
    expect(screen.getByText(/1 linked deal will remain/)).toBeInTheDocument();
    expect(
      screen.getByText(/1 contact-only activity will be permanently deleted/),
    ).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete contact' }));
    await waitFor(() => expect(deleteContact).toHaveBeenCalledWith(1));
  });
});
