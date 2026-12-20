import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import type { Deal } from '../../api';
import { DealModal } from './DealModal';

describe('DealModal', () => {
  it('pre-populates stage, updates probability on stage change, and blocks empty name', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);

    render(
      <DealModal
        open={true}
        deal={null}
        defaultStage="Proposal"
        organizations={[]}
        contacts={[]}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    expect(screen.getByLabelText('Stage')).toHaveValue('Proposal');
    expect(screen.getByLabelText('Probability (%)')).toHaveValue(50);

    // Block empty name
    await user.click(screen.getByRole('button', { name: 'Create deal' }));
    expect(screen.getByText('Deal name is required.')).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    // Changing stage updates probability to new stage default
    await user.selectOptions(screen.getByLabelText('Stage'), 'Negotiation');
    expect(screen.getByLabelText('Probability (%)')).toHaveValue(75);
  });

  it('preserves manual probability when editing without changing stage', async () => {
    const user = userEvent.setup();
    const onSubmit = vi.fn().mockResolvedValue(undefined);
    const existingDeal: Deal = {
      id: 10,
      name: 'Custom Prob Deal',
      organization_id: null,
      organization_name: null,
      contact_id: null,
      contact_name: null,
      stage: 'Qualified',
      value: 30000,
      probability: 40,
      expected_revenue: 12000,
      close_date: '2026-08-01',
      is_overdue: false,
      position: 0,
      created_by: 'Sample data',
      updated_by: 'Sample data',
    };

    render(
      <DealModal
        open={true}
        deal={existingDeal}
        organizations={[]}
        contacts={[]}
        onClose={vi.fn()}
        onSubmit={onSubmit}
      />,
    );

    const probInput = screen.getByLabelText('Probability (%)');
    expect(probInput).toHaveValue(40);

    await user.clear(probInput);
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(
      screen.getByText('Probability must be between 0 and 100.'),
    ).toBeInTheDocument();
    expect(onSubmit).not.toHaveBeenCalled();

    await user.type(probInput, '65');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));

    expect(onSubmit).toHaveBeenCalledWith(
      expect.objectContaining({
        name: 'Custom Prob Deal',
        stage: 'Qualified',
        probability: 65,
      }),
    );
  });
});
