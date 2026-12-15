import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { ActivityType, ContactStatus, DealStage } from '../api';
import {
  ActivityTypeBadge,
  ContactStatusBadge,
  DueBadge,
  OverdueBadge,
  StageBadge,
} from './Badges';

describe('Badges', () => {
  it('renders StageBadge with theme-aware classes including badge-won', () => {
    const expected: Record<DealStage, string> = {
      New: 'badge-sea-green',
      Qualified: 'badge-marigold',
      Proposal: 'badge-coral',
      Negotiation: 'badge-cerulean',
      Won: 'badge-won',
      Lost: 'badge-raspberry',
    };

    for (const [stage, cls] of Object.entries(expected) as [
      DealStage,
      string,
    ][]) {
      const { unmount } = render(<StageBadge stage={stage} />);
      const badge = screen.getByText(stage);
      expect(badge).toHaveClass('badge', cls);
      if (stage === 'Won') {
        expect(badge).not.toHaveClass('badge-midnight');
      }
      unmount();
    }
  });

  it('renders ContactStatusBadge with expected labels and classes', () => {
    const cases: [ContactStatus, string, string][] = [
      ['lead', 'Lead', 'badge-marigold'],
      ['qualified', 'Qualified', 'badge-cerulean'],
      ['customer', 'Customer', 'badge-sea-green'],
    ];

    for (const [status, label, cls] of cases) {
      const { unmount } = render(<ContactStatusBadge status={status} />);
      expect(screen.getByText(label)).toHaveClass('badge', cls);
      unmount();
    }
  });

  it('renders ActivityTypeBadge with expected labels and classes', () => {
    const cases: [ActivityType, string, string][] = [
      ['note', 'Note', 'badge-slate'],
      ['call', 'Call', 'badge-sea-green'],
      ['email', 'Email', 'badge-marigold'],
      ['stage_change', 'Stage change', 'badge-cerulean'],
    ];

    for (const [type, label, cls] of cases) {
      const { unmount } = render(<ActivityTypeBadge type={type} />);
      expect(screen.getByText(label)).toHaveClass('badge', cls);
      unmount();
    }
  });

  it('renders OverdueBadge and DueBadge variants', () => {
    const { rerender } = render(<OverdueBadge />);
    expect(screen.getByText('Overdue')).toHaveClass(
      'badge',
      'badge-raspberry-solid',
    );

    rerender(<DueBadge dueStatus="overdue" label="May 1, 2026" />);
    expect(screen.getByText('Overdue · May 1, 2026')).toHaveClass(
      'badge',
      'badge-raspberry-solid',
    );

    rerender(<DueBadge dueStatus="due_soon" label="May 2, 2026" />);
    expect(screen.getByText('Due soon · May 2, 2026')).toHaveClass(
      'badge',
      'badge-marigold',
    );

    rerender(<DueBadge dueStatus="upcoming" label="May 10, 2026" />);
    expect(screen.getByText('May 10, 2026')).toHaveClass(
      'badge',
      'badge-cerulean',
    );
  });
});
