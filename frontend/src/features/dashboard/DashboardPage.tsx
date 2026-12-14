import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, type DashboardData } from '../../api';
import { ActivityTypeBadge, DueBadge } from '../../components/Badges';
import {
  formatCalendarDate,
  formatCurrency,
  formatTimestamp,
} from '../../format';
import { DashboardCharts } from './DashboardCharts';
import { SalesFunnel } from './SalesFunnel';

interface DashboardPageProps {
  refreshKey?: number;
}

export function DashboardPage({ refreshKey = 0 }: DashboardPageProps) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [completingId, setCompletingId] = useState<number | null>(null);

  const loadDashboard = useCallback(async () => {
    try {
      const result = await api.dashboard.get();
      setData(result);
      setError(null);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load dashboard.',
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    let cancelled = false;
    api.dashboard
      .get()
      .then((result) => {
        if (cancelled) return;
        setData(result);
        setError(null);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err instanceof Error ? err.message : 'Unable to load dashboard.',
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [refreshKey]);

  async function handleCompleteFollowUp(activityId: number) {
    setCompletingId(activityId);
    setActionError(null);
    try {
      await api.activities.update(activityId, { follow_up_done: true });
      await loadDashboard();
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Unable to update follow-up.',
      );
    } finally {
      setCompletingId(null);
    }
  }

  const todayLabel = new Date().toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  if (loading) {
    return <div className="panel loading-state">Loading dashboard...</div>;
  }

  if (!data) {
    return (
      <div className="error-banner">
        {error ?? 'Dashboard data unavailable.'}
      </div>
    );
  }

  const { kpis } = data;
  const overdueFollowUps = data.follow_ups.filter(
    (item) =>
      (item.due_status ?? (item.is_overdue ? 'overdue' : 'upcoming')) ===
      'overdue',
  ).length;
  const upcomingFollowUps = data.follow_ups.length - overdueFollowUps;
  const recentItems = data.recent_activities.slice(0, 7);

  return (
    <div>
      <div className="section-header">
        <div>
          <h1 className="section-title">Dashboard</h1>
          <p className="section-subtitle">
            Sales performance, tapered sales funnel, and today&apos;s follow-ups
          </p>
        </div>
        <div className="date-chip mono">{todayLabel}</div>
      </div>

      {(actionError || error) && (
        <div className="error-banner">{actionError ?? error}</div>
      )}

      {/* Hero Band: 2x2 KPI Ledger + Tapered Sales Funnel */}
      <div className="hero-grid">
        <div className="kpi-ledger">
          <article className="kpi-card" data-testid="kpi-open-pipeline">
            <div className="kpi-label">
              <span
                className="kpi-swatch"
                style={{ background: 'var(--sea-green)' }}
              />
              Open pipeline
            </div>
            <div className="kpi-value mono">
              {formatCurrency(kpis.open_pipeline_value)}
            </div>
            <div className="kpi-note">
              {kpis.open_deals_count} active{' '}
              {kpis.open_deals_count === 1 ? 'deal' : 'deals'}
              {kpis.overdue_deals_count > 0
                ? ` · ${kpis.overdue_deals_count} overdue`
                : ''}
            </div>
          </article>

          <article className="kpi-card" data-testid="kpi-expected-revenue">
            <div className="kpi-label">
              <span
                className="kpi-swatch"
                style={{ background: 'var(--marigold)' }}
              />
              Expected revenue
            </div>
            <div className="kpi-value mono">
              {formatCurrency(kpis.open_expected_revenue)}
            </div>
            <div className="kpi-note">Weighted by close probability</div>
          </article>

          <article className="kpi-card" data-testid="kpi-won-revenue">
            <div className="kpi-label">
              <span
                className="kpi-swatch"
                style={{ background: 'var(--cerulean)' }}
              />
              Won revenue
            </div>
            <div className="kpi-value mono">
              {formatCurrency(kpis.won_revenue_total)}
            </div>
            <div className="kpi-note">
              <strong>+{formatCurrency(kpis.won_this_month_revenue)}</strong>{' '}
              closed this month
            </div>
          </article>

          <article className="kpi-card" data-testid="kpi-deals-won">
            <div className="kpi-label">
              <span
                className="kpi-swatch"
                style={{ background: 'var(--coral)' }}
              />
              Deals won
            </div>
            <div className="kpi-value mono">{kpis.won_deals_count}</div>
            <div className="kpi-note">
              All won ·{' '}
              <span className="mono">
                {formatCurrency(kpis.average_won_value)}
              </span>{' '}
              avg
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
            <h2 className="panel-title">Follow-ups</h2>
            <span className="panel-meta">
              {overdueFollowUps} overdue · {upcomingFollowUps} upcoming
            </span>
          </div>

          {data.follow_ups.length === 0 ? (
            <div className="empty-state">
              <div className="empty-state-quote">All caught up</div>
              <p>No open follow-up tasks right now.</p>
            </div>
          ) : (
            <div className="followup-list">
              {data.follow_ups.map((item) => (
                <div
                  key={item.id}
                  className="followup-item"
                  data-followup-id={item.id}
                >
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
                          <Link
                            to={`/contacts/${item.contact_id}`}
                            className="record-link"
                          >
                            {item.contact_name}
                          </Link>
                        )}
                        {item.deal_id && item.deal_name && (
                          <Link
                            to={`/deals/${item.deal_id}`}
                            className="record-link"
                          >
                            {item.deal_name}
                          </Link>
                        )}
                      </div>
                    </div>
                  </div>

                  <DueBadge
                    dueStatus={
                      item.due_status ??
                      (item.is_overdue ? 'overdue' : 'upcoming')
                    }
                    label={formatCalendarDate(item.follow_up_date)}
                  />
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="panel" aria-label="Recent activity">
          <div className="panel-header">
            <h2 className="panel-title">Recent activity</h2>
            <span className="panel-meta">
              Latest notes, calls, and stage changes
            </span>
          </div>

          {recentItems.length === 0 ? (
            <div className="empty-state">
              <p>No activity recorded yet.</p>
            </div>
          ) : (
            <div className="recent-list">
              {recentItems.map((item) => (
                <div key={item.id} className="recent-item">
                  <ActivityTypeBadge type={item.type} />
                  <div className="recent-body">
                    <div className="recent-text">{item.description}</div>
                    <div className="recent-context">
                      {item.deal_id && item.deal_name && (
                        <Link
                          to={`/deals/${item.deal_id}`}
                          className="record-link-muted"
                        >
                          {item.deal_name}
                        </Link>
                      )}
                      {item.deal_id &&
                        item.deal_name &&
                        item.contact_id &&
                        item.contact_name && <span> · </span>}
                      {item.contact_id && item.contact_name && (
                        <Link
                          to={`/contacts/${item.contact_id}`}
                          className="record-link-muted"
                        >
                          {item.contact_name}
                        </Link>
                      )}
                    </div>
                  </div>
                  <span className="recent-time mono">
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
