import { expect, test } from '@playwright/test';
import { trackPageErrors } from './helpers';

test('Dashboard renders KPIs, funnel, charts, completes follow-up, and updates when deal is won', async ({
  page,
}) => {
  const errors = trackPageErrors(page);

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

  // 4 KPI cards
  const openPipelineCard = page.getByTestId('kpi-open-pipeline');
  const wonRevenueCard = page.getByTestId('kpi-won-revenue');
  const dealsWonCard = page.getByTestId('kpi-deals-won');
  await expect(openPipelineCard).toContainText('$');
  await expect(page.getByTestId('kpi-expected-revenue')).toContainText('$');
  await expect(wonRevenueCard).toContainText('$');
  await expect(dealsWonCard).toBeVisible();

  // Tapered sales funnel SVG + Recharts line & bar charts
  await expect(page.getByRole('img', { name: /Tapered sales funnel/i })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Monthly revenue trend' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Monthly deal count' })).toBeVisible();

  // Mark the first follow-up done and verify persistence across reload
  const firstFollowUp = page.locator('[data-followup-id]').first();
  await expect(firstFollowUp).toBeVisible();
  const followUpId = await firstFollowUp.getAttribute('data-followup-id');
  await firstFollowUp.getByRole('checkbox').click();
  await expect(page.locator(`[data-followup-id="${followUpId}"]`)).toHaveCount(0);

  await page.reload();
  await expect(page.locator(`[data-followup-id="${followUpId}"]`)).toHaveCount(0);

  // Record initial won count, mark an open deal as Won, verify Dashboard KPIs update
  const initialWonText = await dealsWonCard.locator('.kpi-value').textContent();
  const initialWonCount = Number(initialWonText?.trim() || '0');

  await page.getByRole('link', { name: 'Deals' }).click();
  await expect(page).toHaveURL(/\/deals$/);
  await expect(page.getByRole('heading', { name: 'Deals', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Northwind Midwest Hub Expansion' }).click();
  await page.getByLabel('Quick stage update').selectOption('Won');
  await expect(page.getByText('Moved from Negotiation to Won')).toBeVisible();

  await page.getByRole('link', { name: 'Dashboard' }).click();
  await expect(dealsWonCard.locator('.kpi-value')).toHaveText(String(initialWonCount + 1));

  errors.assertClean();
});
