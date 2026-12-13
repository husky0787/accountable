import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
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
          <div>
            <h2 className="panel-title">Monthly revenue trend</h2>
            <p className="panel-meta">Won revenue vs. expected revenue (last 6 months)</p>
          </div>
        </div>
        <div style={{ width: '100%', height: 260 }}>
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={monthlySeries} margin={{ top: 8, right: 16, left: 4, bottom: 4 }}>
              <CartesianGrid stroke="#E6EEF0" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: '#6E8C96', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                tickFormatter={(value: number) => formatCompactCurrency(value)}
                tick={{ fill: '#6E8C96', fontSize: 12, fontFamily: 'JetBrains Mono, monospace' }}
                axisLine={false}
                tickLine={false}
                width={60}
              />
              <Tooltip
                formatter={(value: number, name: string) => [formatCurrency(value), name]}
                contentStyle={{
                  background: '#FFFFFF',
                  border: 'none',
                  borderRadius: 12,
                  boxShadow: '0 10px 28px rgba(7, 59, 76, 0.12)',
                  fontFamily: 'Instrument Sans, sans-serif',
                }}
              />
              <Legend wrapperStyle={{ fontSize: 12.5, paddingTop: 8 }} />
              <Line
                type="monotone"
                dataKey="won_revenue"
                name="Won revenue"
                stroke="#06D6A0"
                strokeWidth={3}
                dot={{ r: 4, fill: '#06D6A0', strokeWidth: 0 }}
                activeDot={{ r: 6 }}
              />
              <Line
                type="monotone"
                dataKey="expected_revenue"
                name="Expected revenue"
                stroke="#118AB2"
                strokeWidth={2.5}
                strokeDasharray="6 4"
                dot={{ r: 3.5, fill: '#118AB2', strokeWidth: 0 }}
                activeDot={{ r: 5 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </section>

      <section className="panel" aria-label="Monthly deal count">
        <div className="panel-header">
          <div>
            <h2 className="panel-title">Monthly deal count</h2>
            <p className="panel-meta">Won, open, and lost deals</p>
          </div>
        </div>
        <div style={{ width: '100%', height: 260 }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlySeries} margin={{ top: 8, right: 10, left: -12, bottom: 4 }}>
              <CartesianGrid stroke="#E6EEF0" strokeDasharray="3 3" vertical={false} />
              <XAxis
                dataKey="label"
                tick={{ fill: '#6E8C96', fontSize: 12 }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis
                allowDecimals={false}
                tick={{ fill: '#6E8C96', fontSize: 12, fontFamily: 'JetBrains Mono, monospace' }}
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
              <Legend wrapperStyle={{ fontSize: 12.5, paddingTop: 8 }} />
              <Bar dataKey="won_count" name="Won" fill="#06D6A0" radius={[6, 6, 0, 0]} />
              <Bar dataKey="open_count" name="Open" fill="#FFC145" radius={[6, 6, 0, 0]} />
              <Bar dataKey="lost_count" name="Lost" fill="#F78C6B" radius={[6, 6, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </div>
  );
}
