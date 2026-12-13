import { render, screen, waitFor } from '@testing-library/react';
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

    await waitFor(() => expect(screen.getByText('Lead Person')).toBeInTheDocument());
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
});
