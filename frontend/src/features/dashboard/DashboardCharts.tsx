import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { MonthlySeriesPoint } from '../../api';
import { formatCompactCurrency, formatCurrency } from '../../format';

interface DashboardChartsProps {
  monthlySeries: MonthlySeriesPoint[];
}

const TOOLTIP_STYLE_PROPS = {
  contentStyle: {
    background: 'var(--tooltip-bg)',
    border: 'none',
    borderRadius: 12,
    boxShadow: 'var(--shadow-tooltip)',
    fontFamily: 'Instrument Sans, sans-serif',
  },
  labelStyle: {
    color: 'var(--ink)',
    fontWeight: 600,
  },
  itemStyle: {
    color: 'var(--ink-muted)',
  },
};

export function DashboardCharts({ monthlySeries }: DashboardChartsProps) {
  return (
    <div className="charts-grid">
      <section className="panel" aria-label="Monthly revenue trend">
        <div className="panel-header">
          <h2 className="panel-title">Revenue won by month</h2>
          <div className="chart-legend">
            <span className="chart-legend-item">
              <span
                className="chart-legend-dot"
                style={{ background: 'var(--sea-green)' }}
              />
              Won revenue ($)
            </span>
            <span className="chart-legend-item">
              <span
                className="chart-legend-dot"
                style={{ background: 'var(--cerulean)' }}
              />
              Expected ($)
            </span>
          </div>
        </div>
        <div style={{ width: '100%', height: 220 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart
              data={monthlySeries}
              margin={{ top: 10, right: 16, left: 4, bottom: 4 }}
            >
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: 'var(--ink-subtle)', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(value: number) => formatCompactCurrency(value)}
                tick={{
                  fill: 'var(--ink-subtle)',
                  fontSize: 11.5,
                  fontFamily: 'JetBrains Mono, monospace',
                }}
                axisLine={false}
                tickLine={false}
                width={56}
              />
              <Tooltip
                formatter={(value: number, name: string) => [
                  formatCurrency(value),
                  name,
                ]}
                cursor={{ stroke: 'var(--chart-grid)' }}
                {...TOOLTIP_STYLE_PROPS}
              />
              <Line
                type="monotone"
                dataKey="won_revenue"
                name="Won revenue ($)"
                stroke="var(--sea-green)"
                strokeWidth={3}
                dot={{
                  r: 4.5,
                  fill: 'var(--surface)',
                  stroke: 'var(--sea-green)',
                  strokeWidth: 2.5,
                }}
                activeDot={{
                  r: 6,
                  fill: 'var(--sea-green)',
                  stroke: 'var(--surface)',
                  strokeWidth: 2,
                }}
              />
              <Line
                type="monotone"
                dataKey="expected_revenue"
                name="Expected ($)"
                stroke="var(--cerulean)"
                strokeWidth={2}
                strokeDasharray="4 4"
                dot={{
                  r: 3.5,
                  fill: 'var(--surface)',
                  stroke: 'var(--cerulean)',
                  strokeWidth: 2,
                }}
                activeDot={{
                  r: 5,
                  fill: 'var(--cerulean)',
                  stroke: 'var(--surface)',
                  strokeWidth: 2,
                }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="panel" aria-label="Monthly deal count">
        <div className="panel-header">
          <h2 className="panel-title">Deals won by month</h2>
          <div className="chart-legend">
            <span className="chart-legend-item">
              <span
                className="chart-legend-dot"
                style={{ background: 'var(--sea-green)' }}
              />
              Won
            </span>
            <span className="chart-legend-item">
              <span
                className="chart-legend-dot"
                style={{ background: 'var(--marigold)' }}
              />
              Open
            </span>
            <span className="chart-legend-item">
              <span
                className="chart-legend-dot"
                style={{ background: 'var(--coral)' }}
              />
              Lost
            </span>
          </div>
        </div>
        <div style={{ width: '100%', height: 220 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart
              data={monthlySeries}
              margin={{ top: 10, right: 10, left: -14, bottom: 4 }}
              barGap={3}
              barCategoryGap="24%"
            >
              <CartesianGrid stroke="var(--chart-grid)" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: 'var(--ink-subtle)', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{
                  fill: 'var(--ink-subtle)',
                  fontSize: 11.5,
                  fontFamily: 'JetBrains Mono, monospace',
                }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                cursor={{ fill: 'var(--chart-cursor)' }}
                {...TOOLTIP_STYLE_PROPS}
              />
              <Bar
                dataKey="won_count"
                name="Won"
                fill="var(--sea-green)"
                barSize={11}
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="open_count"
                name="Open"
                fill="var(--marigold)"
                barSize={11}
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="lost_count"
                name="Lost"
                fill="var(--coral)"
                barSize={11}
                radius={[4, 4, 0, 0]}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
