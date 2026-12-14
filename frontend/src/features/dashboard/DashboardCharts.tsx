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
              <CartesianGrid stroke="#EDF2F4" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: '#6E8C96', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(value: number) => formatCompactCurrency(value)}
                tick={{
                  fill: '#6E8C96',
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
                contentStyle={{
                  background: '#FFFFFF',
                  border: 'none',
                  borderRadius: 12,
                  boxShadow: '0 10px 28px rgba(7, 59, 76, 0.12)',
                  fontFamily: 'Instrument Sans, sans-serif',
                }}
              />
              <Line
                type="monotone"
                dataKey="won_revenue"
                name="Won revenue ($)"
                stroke="#06D6A0"
                strokeWidth={3}
                dot={{
                  r: 4.5,
                  fill: '#FFFFFF',
                  stroke: '#06D6A0',
                  strokeWidth: 2.5,
                }}
                activeDot={{
                  r: 6,
                  fill: '#06D6A0',
                  stroke: '#FFFFFF',
                  strokeWidth: 2,
                }}
              />
              <Line
                type="monotone"
                dataKey="expected_revenue"
                name="Expected ($)"
                stroke="#118AB2"
                strokeWidth={2}
                strokeDasharray="4 4"
                dot={{
                  r: 3.5,
                  fill: '#FFFFFF',
                  stroke: '#118AB2',
                  strokeWidth: 2,
                }}
                activeDot={{
                  r: 5,
                  fill: '#118AB2',
                  stroke: '#FFFFFF',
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
              <CartesianGrid stroke="#EDF2F4" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: '#6E8C96', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{
                  fill: '#6E8C96',
                  fontSize: 11.5,
                  fontFamily: 'JetBrains Mono, monospace',
                }}
                axisLine={false}
                tickLine={false}
              />
              <Tooltip
                contentStyle={{
                  background: '#FFFFFF',
                  border: 'none',
                  borderRadius: 12,
                  boxShadow: '0 10px 28px rgba(7, 59, 76, 0.12)',
                  fontFamily: 'Instrument Sans, sans-serif',
                }}
              />
              <Bar
                dataKey="won_count"
                name="Won"
                fill="#06D6A0"
                barSize={11}
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="open_count"
                name="Open"
                fill="#FFC145"
                barSize={11}
                radius={[4, 4, 0, 0]}
              />
              <Bar
                dataKey="lost_count"
                name="Lost"
                fill="#F78C6B"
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
