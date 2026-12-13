import type { FunnelStage } from '../../api';
import { formatCurrency } from '../../format';

interface SalesFunnelProps {
  stages: FunnelStage[];
  openPipelineValue: number;
  wonRevenueTotal: number;
}

const STAGE_STYLE: Record<
  FunnelStage['stage'],
  { fill: string; text: string; subText: string }
> = {
  New: { fill: '#06D6A0', text: '#073B4C', subText: '#073B4C' },
  Qualified: { fill: '#FFC145', text: '#073B4C', subText: '#073B4C' },
  Proposal: { fill: '#F78C6B', text: '#073B4C', subText: '#073B4C' },
  Negotiation: { fill: '#118AB2', text: '#FFFFFF', subText: '#E6F4F8' },
  Won: { fill: '#073B4C', text: '#FFFFFF', subText: '#CDD8DB' },
};

const BAND_WIDTHS = [330, 286, 240, 196, 152, 118];

export function SalesFunnel({
  stages,
  openPipelineValue,
  wonRevenueTotal,
}: SalesFunnelProps) {
  const centerX = 330;
  const bandHeight = 46;
  const gap = 5;
  const topPad = 8;

  return (
    <section className="panel" aria-label="Sales funnel">
      <div className="panel-header">
        <div>
          <h2 className="panel-title">Sales funnel</h2>
          <p className="panel-meta">Cumulative value reaching each stage</p>
        </div>
        <span className="panel-meta">New to Won</span>
      </div>

      {stages.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-quote">No funnel activity yet</div>
          <p>Create deals to see stage progression.</p>
        </div>
      ) : (
        <svg
          viewBox="0 0 660 270"
          width="100%"
          role="img"
          aria-label="Tapered sales funnel from New to Won"
          style={{ display: 'block', overflow: 'visible' }}
        >
          {stages.map((item, idx) => {
            const topWidth = BAND_WIDTHS[idx] ?? 152;
            const bottomWidth = BAND_WIDTHS[idx + 1] ?? 118;
            const yTop = topPad + idx * (bandHeight + gap);
            const yBottom = yTop + bandHeight;
            const yMid = yTop + bandHeight / 2;

            const xTopLeft = centerX - topWidth / 2;
            const xTopRight = centerX + topWidth / 2;
            const xBottomLeft = centerX - bottomWidth / 2;
            const xBottomRight = centerX + bottomWidth / 2;

            const points = `${xTopLeft},${yTop} ${xTopRight},${yTop} ${xBottomRight},${yBottom} ${xBottomLeft},${yBottom}`;
            const colors = STAGE_STYLE[item.stage];

            return (
              <g key={item.stage} data-funnel-stage={item.stage}>
                {/* Left label: Stage name + count + probability */}
                <text
                  x="0"
                  y={yMid - 4}
                  fill="#073B4C"
                  fontSize="13.5"
                  fontWeight="600"
                  fontFamily="Instrument Sans, sans-serif"
                >
                  {item.stage}
                </text>
                <text
                  x="0"
                  y={yMid + 13}
                  fill="#6E8C96"
                  fontSize="11.5"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {item.current_count} {item.current_count === 1 ? 'deal' : 'deals'} ·{' '}
                  {item.default_probability}%
                </text>

                {/* Tapered trapezoid */}
                <polygon points={points} fill={colors.fill} />

                {/* Inside trapezoid: Cumulative value + share */}
                <text
                  x={centerX}
                  y={yMid - 2}
                  textAnchor="middle"
                  fill={colors.text}
                  fontSize="13.5"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatCurrency(item.cumulative_value)}
                </text>
                <text
                  x={centerX}
                  y={yMid + 14}
                  textAnchor="middle"
                  fill={colors.subText}
                  fontSize="11"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {Math.round(item.conversion_pct)}%
                </text>

                {/* Right label: Current in-stage value */}
                <text
                  x="660"
                  y={yMid - 4}
                  textAnchor="end"
                  fill="#073B4C"
                  fontSize="13"
                  fontWeight="600"
                  fontFamily="JetBrains Mono, monospace"
                >
                  {formatCurrency(item.current_value)}
                </text>
                <text
                  x="660"
                  y={yMid + 13}
                  textAnchor="end"
                  fill="#6E8C96"
                  fontSize="11"
                  fontFamily="Instrument Sans, sans-serif"
                >
                  In stage
                </text>
              </g>
            );
          })}
        </svg>
      )}

      <div className="funnel-footer">
        <span>
          Open pipeline{' '}
          <strong className="mono" style={{ color: 'var(--ink)' }}>
            {formatCurrency(openPipelineValue)}
          </strong>
        </span>
        <span>
          Closed won{' '}
          <strong className="mono" style={{ color: 'var(--sea-green-text)' }}>
            {formatCurrency(wonRevenueTotal)}
          </strong>
        </span>
      </div>
    </section>
  );
}
