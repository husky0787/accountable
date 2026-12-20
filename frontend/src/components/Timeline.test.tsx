import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import type { Activity } from '../api';
import { Timeline } from './Timeline';

const sampleActivities: Activity[] = [
  {
    id: 2,
    type: 'stage_change',
    description: 'Moved from Proposal to Negotiation',
    occurred_at: '2026-06-10T14:00:00',
    contact_id: 1,
    contact_name: 'Hannah Lindqvist',
    deal_id: 5,
    deal_name: 'Midwest Hub',
    follow_up_date: null,
    follow_up_done: false,
    is_overdue: false,
    created_by: 'Maya Lin',
    updated_by: 'Maya Lin',
    created_at: '2026-06-10T14:00:00',
    updated_at: '2026-06-10T14:00:00',
  },
  {
    id: 1,
    type: 'call',
    description: 'Discussed pricing terms',
    occurred_at: '2026-06-09T10:00:00',
    contact_id: 1,
    contact_name: 'Hannah Lindqvist',
    deal_id: 5,
    deal_name: 'Midwest Hub',
    follow_up_date: '2026-06-15',
    follow_up_done: false,
    is_overdue: false,
    created_by: 'Sample data',
    updated_by: 'Sample data',
    created_at: '2026-06-09T10:00:00',
    updated_at: '2026-06-09T10:00:00',
  },
];

describe('Timeline', () => {
  it('renders stage_change entries with actor and logs a new activity', async () => {
    const user = userEvent.setup();
    const onCreate = vi.fn().mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <Timeline
          activities={sampleActivities}
          contactId={1}
          dealId={5}
          onCreate={onCreate}
          onUpdate={vi.fn().mockResolvedValue(undefined)}
          onDelete={vi.fn().mockResolvedValue(undefined)}
        />
      </MemoryRouter>,
    );

    expect(screen.getByText('Stage change')).toBeInTheDocument();
    expect(screen.getByText('Maya Lin')).toBeInTheDocument();
    expect(screen.getByText('Sample data')).toBeInTheDocument();
    expect(
      screen.getByText('Moved from Proposal to Negotiation'),
    ).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Type'), 'email');
    fireEvent.change(screen.getByLabelText('Follow-up date'), {
      target: { value: '2026-06-20' },
    });
    fireEvent.change(screen.getByLabelText('Activity details'), {
      target: { value: 'Sent contract draft' },
    });
    await user.click(screen.getByRole('button', { name: /\+ Log activity/i }));

    expect(onCreate).toHaveBeenCalledWith({
      type: 'email',
      description: 'Sent contract draft',
      contact_id: 1,
      deal_id: 5,
      follow_up_date: '2026-06-20',
    });
  });

  it('toggles follow-up, edits manual activity only, and deletes with confirmation', async () => {
    const user = userEvent.setup();
    const onUpdate = vi.fn().mockResolvedValue(undefined);
    const onDelete = vi.fn().mockResolvedValue(undefined);

    render(
      <MemoryRouter>
        <Timeline
          activities={sampleActivities}
          contactId={1}
          dealId={5}
          onCreate={vi.fn().mockResolvedValue(undefined)}
          onUpdate={onUpdate}
          onDelete={onDelete}
        />
      </MemoryRouter>,
    );

    await user.click(screen.getByRole('checkbox'));
    expect(onUpdate).toHaveBeenCalledWith(1, { follow_up_done: true });

    const editButtons = screen.getAllByRole('button', {
      name: 'Edit activity',
    });
    expect(editButtons).toHaveLength(1);
    await user.click(editButtons[0]);
    fireEvent.change(screen.getByLabelText('Edit activity description'), {
      target: { value: 'Updated pricing call' },
    });
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(onUpdate).toHaveBeenCalledWith(1, {
      description: 'Updated pricing call',
      follow_up_date: '2026-06-15',
    });

    const deleteButtons = screen.getAllByRole('button', {
      name: 'Delete activity',
    });
    await user.click(deleteButtons[0]);
    const dialog = screen.getByRole('dialog', { name: 'Delete activity' });
    await user.click(
      within(dialog).getByRole('button', { name: 'Delete activity' }),
    );
    expect(onDelete).toHaveBeenCalledWith(2);
  });
});
