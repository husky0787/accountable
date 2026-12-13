import { expect, test } from '@playwright/test';
import { dragCardTo, trackPageErrors } from './helpers';

test('Pipeline 6-column board, quick-add, cross-column drag, intra-column reorder persistence, and overdue styling', async ({
  page,
}) => {
  const errors = trackPageErrors(page);

  await page.goto('/pipeline');
  await expect(page.getByRole('heading', { name: 'Pipeline' })).toBeVisible();

  // All 6 columns + live board summary chips
  for (const stage of ['New', 'Qualified', 'Proposal', 'Negotiation', 'Won', 'Lost']) {
    await expect(page.locator(`[data-stage-column="${stage}"]`)).toBeVisible();
  }
  const openChip = page.getByTestId('pipeline-open-value');
  const expectedChip = page.getByTestId('pipeline-expected-revenue');
  await expect(openChip).toContainText('$');
  await expect(expectedChip).toContainText('$');

  // Overdue card stands out visually
  await expect(page.locator('.deal-card.is-overdue').first()).toBeVisible();

  // Quick-add a deal directly into the New column via '+'
  await page.getByRole('button', { name: 'Add deal to New' }).click();
  const dialog = page.getByRole('dialog', { name: 'New deal' });
  await expect(dialog.getByLabel('Stage')).toHaveValue('New');
  await dialog.getByLabel('Deal name').fill('Pipeline Drag Test Deal');
  await dialog.getByLabel('Value ($ USD)').fill('20000');
  await dialog.getByRole('button', { name: 'Create deal' }).click();

  const newColumn = page.locator('[data-stage-column="New"]');
  const proposalColumn = page.locator('[data-stage-column="Proposal"]');
  const draggedCard = newColumn.locator('.deal-card', { hasText: 'Pipeline Drag Test Deal' });
  await expect(draggedCard).toBeVisible();

  // Intra-column reorder: drag the last card in New to the first card in New
  const firstCardInNew = newColumn.locator('.deal-card').first();
  await dragCardTo(page, draggedCard, firstCardInNew);
  await expect(newColumn.locator('.deal-card').first()).toContainText('Pipeline Drag Test Deal');

  // Reload to verify exact intra-column position persisted
  await page.reload();
  await expect(
    page.locator('[data-stage-column="New"] .deal-card').first(),
  ).toContainText('Pipeline Drag Test Deal');

  // Cross-column drag from New -> Proposal; expected revenue should increase by $8,000 (10% -> 50% on $20k)
  const expectedBefore = await page.getByTestId('pipeline-expected-revenue').textContent();
  await dragCardTo(
    page,
    page.locator('[data-stage-column="New"] .deal-card', { hasText: 'Pipeline Drag Test Deal' }),
    proposalColumn.locator('.pipeline-cards'),
  );

  const movedCard = proposalColumn.locator('.deal-card', { hasText: 'Pipeline Drag Test Deal' });
  await expect(movedCard).toBeVisible();
  await expect(movedCard).toContainText('50%');
  const expectedAfter = await page.getByTestId('pipeline-expected-revenue').textContent();
  expect(expectedAfter).not.toBe(expectedBefore);

  // Verify stage & probability updated in Deals table and auto stage-change logged on timeline
  await page.getByRole('link', { name: 'Deals' }).click();
  const dealsRow = page.locator('tbody tr', { hasText: 'Pipeline Drag Test Deal' });
  await expect(dealsRow).toContainText('Proposal');
  await expect(dealsRow).toContainText('50%');

  await page.getByRole('link', { name: 'Pipeline Drag Test Deal' }).click();
  await expect(page.getByText('Moved from New to Proposal')).toBeVisible();

  // Also appears in Dashboard recent activity
  await page.getByRole('link', { name: 'Dashboard' }).click();
  await expect(
    page.getByRole('region', { name: 'Recent activity' }),
  ).toContainText('Moved from New to Proposal');

  errors.assertClean();
});
