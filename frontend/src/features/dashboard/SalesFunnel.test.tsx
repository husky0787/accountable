import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import type { FunnelStage } from '../../api';
import { SalesFunnel } from './SalesFunnel';

const stages: FunnelStage[] = [
  {
    stage: 'New',
    default_probability: 10,
    current_count: 2,
    current_value: 20000,
    cumulative_count: 10,
    cumulative_value: 150000,
    conversion_pct: 100,
  },
  {
    stage: 'Qualified',
    default_probability: 25,
    current_count: 2,
    current_value: 30000,
    cumulative_count: 8,
    cumulative_value: 130000,
    conversion_pct: 86.7,
  },
  {
    stage: 'Proposal',
    default_probability: 50,
    current_count: 2,
    current_value: 35000,
    cumulative_count: 6,
    cumulative_value: 100000,
    conversion_pct: 66.7,
  },
  {
    stage: 'Negotiation',
    default_probability: 75,
    current_count: 2,
    current_value: 40000,
    cumulative_count: 4,
    cumulative_value: 65000,
    conversion_pct: 43.3,
  },
  {
    stage: 'Won',
    default_probability: 100,
    current_count: 2,
    current_value: 25000,
    cumulative_count: 2,
    cumulative_value: 25000,
    conversion_pct: 16.7,
  },
];

describe('SalesFunnel', () => {
  it('renders all 5 tapered progression trapezoids with formatted $ amounts', () => {
    render(
      <SalesFunnel
        stages={stages}
        openPipelineValue={125000}
        wonRevenueTotal={25000}
      />,
    );

    expect(screen.getByText('New')).toBeInTheDocument();
    expect(screen.getByText('Qualified')).toBeInTheDocument();
    expect(screen.getByText('Proposal')).toBeInTheDocument();
    expect(screen.getByText('Negotiation')).toBeInTheDocument();
    expect(screen.getByText('Won')).toBeInTheDocument();
    expect(screen.getByText('$150,000')).toBeInTheDocument();
    expect(screen.getByText('$125,000')).toBeInTheDocument();
  });

  it('handles zero-deal datasets cleanly', () => {
    const emptyStages: FunnelStage[] = stages.map((s) => ({
      ...s,
      current_count: 0,
      current_value: 0,
      cumulative_count: 0,
      cumulative_value: 0,
      conversion_pct: 0,
    }));

    render(
      <SalesFunnel
        stages={emptyStages}
        openPipelineValue={0}
        wonRevenueTotal={0}
      />,
    );
    expect(screen.getAllByText('$0').length).toBeGreaterThan(0);
  });

  it('uses central CSS variables instead of hardcoded hex colors on bands and guide lines', () => {
    const { container } = render(
      <SalesFunnel
        stages={stages}
        openPipelineValue={125000}
        wonRevenueTotal={25000}
      />,
    );

    const wonGroup = container.querySelector('[data-funnel-stage="Won"]');
    const wonPoly = wonGroup?.querySelector('polygon');
    expect(wonPoly).toHaveAttribute('fill', 'var(--won-bg)');

    const negotiationPoly = container.querySelector(
      '[data-funnel-stage="Negotiation"] polygon',
    );
    expect(negotiationPoly).toHaveAttribute('fill', 'var(--cerulean-solid)');

    const newPoly = container.querySelector(
      '[data-funnel-stage="New"] polygon',
    );
    expect(newPoly).toHaveAttribute('fill', 'var(--sea-green)');

    const lines = Array.from(container.querySelectorAll('svg line'));
    expect(lines.length).toBeGreaterThan(0);
    for (const line of lines) {
      expect(line).toHaveAttribute('stroke', 'var(--funnel-guide)');
    }

    const coloredNodes = container.querySelectorAll(
      'svg polygon, svg line, svg text',
    );
    for (const node of coloredNodes) {
      const fill = node.getAttribute('fill') ?? '';
      const stroke = node.getAttribute('stroke') ?? '';
      expect(fill.startsWith('#')).toBe(false);
      expect(stroke.startsWith('#')).toBe(false);
    }
  });
});
