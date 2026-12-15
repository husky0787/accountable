import type { FunnelStage } from '../../api';
import { formatCurrency } from '../../format';

interface SalesFunnelProps {
  stages: FunnelStage[];
  openPipelineValue: number;
  wonRevenueTotal: number;
}

const STAGE_STYLE: Record<
  FunnelStage['stage'],
  { fill: string; text: string }
> = {
  New: { fill: 'var(--sea-green)', text: 'var(--ink-on-accent)' },
  Qualified: { fill: 'var(--marigold)', text: 'var(--ink-on-accent)' },
  Proposal: { fill: 'var(--coral)', text: 'var(--ink-on-accent)' },
  Negotiation: {
    fill: 'var(--cerulean-solid)',
    text: 'var(--on-cerulean-solid)',
  },
  Won: { fill: 'var(--won-bg)', text: 'var(--won-text)' },
};

const BAND_GEOMETRY = [
  {
    topLeft: 168,
    topRight: 532,
    bottomLeft: 192,
    bottomRight: 508,
    lineLeftEnd: 178,
    lineRightStart: 522,
  },
  {
    topLeft: 196,
    topRight: 504,
    bottomLeft: 220,
    bottomRight: 480,
    lineLeftEnd: 202,
    lineRightStart: 498,
  },
  {
    topLeft: 224,
    topRight: 476,
    bottomLeft: 248,
    bottomRight: 452,
    lineLeftEnd: 226,
    lineRightStart: 474,
  },
  {
    topLeft: 252,
    topRight: 448,
    bottomLeft: 276,
    bottomRight: 424,
    lineLeftEnd: 250,
    lineRightStart: 450,
  },
  {
    topLeft: 280,
    topRight: 420,
    bottomLeft: 296,
    bottomRight: 404,
    lineLeftEnd: 274,
    lineRightStart: 426,
  },
];

export function SalesFunnel({
  stages,
  openPipelineValue,
  wonRevenueTotal,
}: SalesFunnelProps) {
  const centerX = 350;
  const bandHeight = 36;
  const gap = 9;
  const topPad = 4;

  return (
    <section className="panel funnel-panel" aria-label="Sales funnel">
      <div className="panel-header">
        <h2 className="panel-title">Sales funnel</h2>
        <span className="panel-meta">Cumulative value reaching each stage</span>
      </div>

      {stages.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-quote">No funnel activity yet</div>
          <p>Create deals to see stage progression.</p>
        </div>
      ) : (
        <div className="funnel-svg-wrap">
          <svg
            viewBox="0 0 700 226"
            width="100%"
            height="226"
            role="img"
            aria-label="Tapered sales funnel from New to Won"
            style={{ display: 'block', overflow: 'visible' }}
          >
            {stages.map((item, idx) => {
              const geom =
                BAND_GEOMETRY[idx] ?? BAND_GEOMETRY[BAND_GEOMETRY.length - 1];
              const yTop = topPad + idx * (bandHeight + gap);
              const yBottom = yTop + bandHeight;
              const yMid = yTop + bandHeight / 2;

              const points = `${geom.topLeft},${yTop} ${geom.topRight},${yTop} ${geom.bottomRight},${yBottom} ${geom.bottomLeft},${yBottom}`;
              const colors = STAGE_STYLE[item.stage];
              const isWon = item.stage === 'Won';

              return (
                <g key={item.stage} data-funnel-stage={item.stage}>
                  {/* Guide connector lines */}
                  <line
                    x1="126"
                    y1={yMid}
                    x2={geom.lineLeftEnd}
                    y2={yMid}
                    stroke="var(--funnel-guide)"
                    strokeWidth="1.5"
                  />
                  <line
                    x1={geom.lineRightStart}
                    y1={yMid}
                    x2="564"
                    y2={yMid}
                    stroke="var(--funnel-guide)"
                    strokeWidth="1.5"
                  />

                  {/* Left label: Stage name + count + default probability */}
                  <text
                    x="116"
                    y={yMid - 3}
                    textAnchor="end"
                    fill="var(--ink)"
                    fontSize="13.5"
                    fontWeight="600"
                    fontFamily="Instrument Sans, sans-serif"
                  >
                    {item.stage}
                  </text>
                  <text
                    x="116"
                    y={yMid + 12}
                    textAnchor="end"
                    fill="var(--ink-subtle)"
                    fontSize="11"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {item.current_count} in stage · {item.default_probability}%
                  </text>

                  {/* Tapered trapezoid */}
                  <polygon points={points} fill={colors.fill} />

                  {/* Inside trapezoid: Cumulative value + share */}
                  <text
                    x={centerX}
                    y={yMid + 5}
                    textAnchor="middle"
                    fill={colors.text}
                    fontSize="13"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    <tspan>{formatCurrency(item.cumulative_value)}</tspan>
                    {!isWon && (
                      <tspan>{` · ${Math.round(item.conversion_pct)}%`}</tspan>
                    )}
                  </text>

                  {/* Right label: Current in-stage value */}
                  <text
                    x="574"
                    y={yMid - 3}
                    textAnchor="start"
                    fill="var(--ink)"
                    fontSize="13.5"
                    fontWeight="600"
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {formatCurrency(item.current_value)}
                  </text>
                  <text
                    x="574"
                    y={yMid + 12}
                    textAnchor="start"
                    fill="var(--ink-subtle)"
                    fontSize="11"
                    fontFamily="Instrument Sans, sans-serif"
                  >
                    {isWon ? 'won in current cycle' : 'currently in stage'}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
      )}

      <div className="funnel-footer">
        <span>Stage progression shows total deal value reaching each step</span>
        <span>
          Open:{' '}
          <strong className="mono" style={{ color: 'var(--ink)' }}>
            {formatCurrency(openPipelineValue)}
          </strong>
          {' · '}
          Won:{' '}
          <strong className="mono" style={{ color: 'var(--ink)' }}>
            {formatCurrency(wonRevenueTotal)}
          </strong>
        </span>
      </div>
    </section>
  );
}
