import { expect, test } from '@playwright/test';
import { trackPageErrors } from './helpers';

test('Deals CRUD, overdue badge, custom probability persistence, stage-change auto-log, and delete', async ({
  page,
}) => {
  const errors = trackPageErrors(page);

  await page.goto('/deals');
  await expect(page.getByRole('heading', { name: 'Deals' })).toBeVisible();

  // Create a past-due open deal in Qualified stage (default probability 25%)
  await page.getByRole('main').getByRole('button', { name: /New deal/i }).click();
  const createDialog = page.getByRole('dialog', { name: 'New deal' });
  await createDialog.getByLabel('Deal name').fill('Summit Cooling Retrofit');
  await createDialog.getByLabel('Stage').selectOption('Qualified');
  await expect(createDialog.getByLabel('Probability (%)')).toHaveValue('25');
  await createDialog.getByLabel('Value ($ USD)').fill('45000');
  await createDialog.getByLabel('Expected close date').fill('2025-01-15');
  await createDialog.getByRole('button', { name: 'Create deal' }).click();

  const row = page.locator('tbody tr', { hasText: 'Summit Cooling Retrofit' });
  await expect(row).toBeVisible();
  await expect(row).toContainText('$45,000');
  await expect(row).toContainText('25%');
  await expect(row).toContainText('Overdue');

  // Set custom probability (62%) without changing stage -> persists across reload
  await page.getByRole('button', { name: 'Edit Summit Cooling Retrofit' }).click();
  const editDialog = page.getByRole('dialog', { name: 'Edit deal' });
  await editDialog.getByLabel('Probability (%)').fill('62');
  await editDialog.getByRole('button', { name: 'Save changes' }).click();
  await expect(row).toContainText('62%');

  await page.reload();
  await expect(page.locator('tbody tr', { hasText: 'Summit Cooling Retrofit' })).toContainText('62%');

  // Open detail view, change stage to Proposal -> resets probability to 50% and logs stage_change
  await page.getByRole('link', { name: 'Summit Cooling Retrofit' }).click();
  await page.getByLabel('Quick stage update').selectOption('Proposal');
  await expect(page.locator('.meta-row', { hasText: 'Probability' })).toContainText('50%');
  await expect(page.getByText('Moved from Qualified to Proposal')).toBeVisible();

  // Quick-edit value and probability inline on deal detail card
  await page.getByLabel('Quick value ($)').fill('52000');
  await page.getByLabel('Quick prob (%)').fill('65');
  await page.getByRole('button', { name: 'Update' }).click();
  await expect(page.locator('.meta-row', { hasText: 'Value' })).toContainText('$52,000');
  await expect(page.locator('.meta-row', { hasText: 'Probability' })).toContainText('65%');

  // Delete with confirmation
  await page.getByRole('button', { name: 'Delete', exact: true }).click();
  const deleteDialog = page.getByRole('dialog', { name: 'Delete Summit Cooling Retrofit' });
  await deleteDialog.getByRole('button', { name: 'Delete deal' }).click();
  await expect(page).toHaveURL(/\/deals$/);
  await expect(page.getByRole('link', { name: 'Summit Cooling Retrofit' })).toHaveCount(0);

  errors.assertClean();
});
