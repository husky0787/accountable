import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type DashboardData } from '../../api';
import { ActivityTypeBadge, DueBadge } from '../../components/Badges';
import { formatCalendarDate, formatCurrency, formatTimestamp } from '../../format';
import { DashboardCharts } from './DashboardCharts';
import { SalesFunnel } from './SalesFunnel';

interface DashboardPageProps {
  refreshKey?: number;
}

export function DashboardPage({ refreshKey = 0 }: DashboardPageProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [completingId, setCompletingId] = useState<number | null>(null);

  const loadDashboard = useCallback(async () => {
    setError(null);
    try {
      const result = await api.dashboard.get();
      setData(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard, refreshKey]);

  async function handleCompleteFollowUp(activityId: number) {
    setCompletingId(activityId);
    try {
      await api.activities.update(activityId, { follow_up_done: true });
      await loadDashboard();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to update follow-up.');
    } finally {
      setCompletingId(null);
    }
  }

  const todayLabel = new Date().toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  if (loading) {
    return <div className="panel loading-state">Loading dashboard...</div>;
  }

  if (error || !data) {
    return <div className="error-banner">{error ?? 'Dashboard data unavailable.'}</div>;
  }

  const { kpis } = data;

  return (
    <div>
      <div className="section-header">
        <div>
          <h1 className="section-title">Dashboard</h1>
          <p className="section-subtitle">
            Pipeline totals, expected revenue, and today&apos;s follow-ups.
          </p>
        </div>
        <div className="date-chip mono">{todayLabel}</div>
      </div>

      {/* Hero Band: 2x2 KPI Ledger + Tapered Sales Funnel */}
      <div className="hero-grid">
        <div className="kpi-ledger">
          <article className="kpi-card" data-testid="kpi-open-pipeline">
            <div className="kpi-label">
              <span className="kpi-swatch" style={{ background: 'var(--sea-green)' }} />
              Open pipeline
            </div>
            <div className="kpi-value mono">{formatCurrency(kpis.open_pipeline_value)}</div>
            <div className="kpi-note">
              {kpis.open_deals_count} active {kpis.open_deals_count === 1 ? 'deal' : 'deals'}
              {kpis.overdue_deals_count > 0 ? ` · ${kpis.overdue_deals_count} overdue` : ''}
            </div>
          </article>

          <article className="kpi-card" data-testid="kpi-expected-revenue">
            <div className="kpi-label">
              <span className="kpi-swatch" style={{ background: 'var(--cerulean)' }} />
              Expected revenue
            </div>
            <div className="kpi-value mono">{formatCurrency(kpis.open_expected_revenue)}</div>
            <div className="kpi-note">Weighted by stage probability</div>
          </article>

          <article className="kpi-card" data-testid="kpi-won-revenue">
            <div className="kpi-label">
              <span className="kpi-swatch" style={{ background: 'var(--marigold)' }} />
              Won revenue
            </div>
            <div className="kpi-value mono">{formatCurrency(kpis.won_revenue_total)}</div>
            <div className="kpi-note">
              <strong>{formatCurrency(kpis.won_this_month_revenue)}</strong> closed this month
            </div>
          </article>

          <article className="kpi-card" data-testid="kpi-deals-won">
            <div className="kpi-label">
              <span className="kpi-swatch" style={{ background: 'var(--coral)' }} />
              Deals won
            </div>
            <div className="kpi-value mono">{kpis.won_deals_count}</div>
            <div className="kpi-note">
              Avg deal <span className="mono">{formatCurrency(kpis.average_won_value)}</span>
            </div>
          </article>
        </div>

        <SalesFunnel
          stages={data.funnel}
          openPipelineValue={kpis.open_pipeline_value}
          wonRevenueTotal={kpis.won_revenue_total}
        />
      </div>

      {/* Charts Row */}
      <DashboardCharts monthlySeries={data.monthly_series} />

      {/* Bottom Row: Follow-Ups & Recent Activity */}
      <div className="bottom-grid">
        <section className="panel" aria-label="Follow-ups">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Follow-ups</h2>
              <p className="panel-meta">Upcoming and overdue tasks</p>
            </div>
            <span className="panel-meta mono">{data.follow_ups.length} open</span>
          </div>

          {data.follow_ups.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-quote">All caught up</div>
              <p>No open follow-up tasks right now.</p>
            </div>
          ) : (
            <div className="followup-list">
              {data.follow_ups.map((item) => (
                <div key={item.id} className="followup-item" data-followup-id={item.id}>
                  <div className="followup-left">
                    <input
                      type="checkbox"
                      className="followup-checkbox"
                      aria-label={`Mark follow-up done: ${item.description}`}
                      disabled={completingId === item.id}
                      checked={completingId === item.id}
                      onChange={() => void handleCompleteFollowUp(item.id)}
                    />
                    <div>
                      <div style={{ fontWeight: 500 }}>{item.description}</div>
                      <div
                        style={{
                          fontSize: 12.5,
                          color: 'var(--ink-muted)',
                          marginTop: 3,
                          display: 'flex',
                          gap: 8,
                          flexWrap: 'wrap',
                        }}
                      >
                        {item.contact_id && item.contact_name && (
                          <Link to={`/contacts/${item.contact_id}`} className="record-link">
                            {item.contact_name}
                          </Link>
                        )}
                        {item.deal_id && item.deal_name && (
                          <Link to={`/deals/${item.deal_id}`} className="record-link">
                            {item.deal_name}
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>

                  <DueBadge
                    dueStatus={item.due_status ?? (item.is_overdue ? 'overdue' : 'upcoming')}
                    label={formatCalendarDate(item.follow_up_date)}
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel" aria-label="Recent activity">
          <div className="panel-header">
            <div>
              <h2 className="panel-title">Recent activity</h2>
              <p className="panel-meta">Latest notes, calls, emails, and stage moves</p>
            </div>
          </div>

          {data.recent_activities.length === 0 ? (
            <div className="empty-state">
              <p>No activity recorded yet.</p>
            </div>
          ) : (
            <div className="recent-list">
              {data.recent_activities.map((item) => (
                <div key={item.id} className="recent-item">
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <ActivityTypeBadge type={item.type} />
                      {item.deal_id && item.deal_name && (
                        <Link to={`/deals/${item.deal_id}`} className="record-link">
                          {item.deal_name}
                        </Link>
                      )}
                      {item.contact_id && item.contact_name && (
                        <Link
                          to={`/contacts/${item.contact_id}`}
                          style={{ color: 'var(--ink-muted)', fontSize: 13 }}
                        >
                          {item.contact_name}
                        </Link>
                      )}
                    </div>
                    <div style={{ fontSize: 13.5 }}>{item.description}</div>
                  </div>
                  <span className="mono" style={{ fontSize: 12, color: 'var(--ink-subtle)', whiteSpace: 'nowrap' }}>
                    {formatTimestamp(item.occurred_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
