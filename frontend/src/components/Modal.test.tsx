import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { ConfirmDeleteModal } from './Modal';

describe('ConfirmDeleteModal', () => {
  it('shows linked-record consequences and calls onConfirm only when confirmed', async () => {
    const user = userEvent.setup();
    const onCancel = vi.fn();
    const onConfirm = vi.fn();

    render(
      <ConfirmDeleteModal
        open={true}
        title="Delete Northwind Logistics"
        description="Are you sure you want to remove this organization?"
        impacts={[
          '2 linked contacts will remain without an organization.',
          '3 linked deals will remain without an organization.',
        ]}
        confirmLabel="Delete organization"
        onCancel={onCancel}
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByText(/2 linked contacts/)).toBeInTheDocument();
    expect(screen.getByText(/3 linked deals/)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onCancel).toHaveBeenCalledTimes(1);
    expect(onConfirm).not.toHaveBeenCalled();

    await user.click(
      screen.getByRole('button', { name: 'Delete organization' }),
    );
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
