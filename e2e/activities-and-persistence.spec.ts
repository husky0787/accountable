import { expect, test } from '@playwright/test';
import { trackPageErrors } from './helpers';

test('Activities logging, editing, deleting, follow-ups on Dashboard, and persistence', async ({
  page,
}) => {
  const errors = trackPageErrors(page);

  await page.goto('/contacts');
  await page.getByRole('link', { name: 'Claire Beaumont' }).click();
  await expect(page.getByRole('heading', { name: 'Claire Beaumont' })).toBeVisible();

  // Log a note
  await page.getByLabel('Type').selectOption('note');
  await page.getByLabel('Activity details').fill('Reviewed Q4 delivery targets');
  await page.getByRole('button', { name: /\+ Log activity/i }).click();
  await expect(page.getByText('Reviewed Q4 delivery targets')).toBeVisible();
  await expect(page.getByLabel('Activity details')).toHaveValue('');

  // Log an overdue call with follow-up
  await page.getByLabel('Type').selectOption('call');
  await page.getByLabel('Follow-up date').fill('2025-01-10');
  await page.getByLabel('Activity details').fill('Confirm plant inspection schedule');
  await page.getByRole('button', { name: /\+ Log activity/i }).click();
  await expect(page.getByText('Confirm plant inspection schedule')).toBeVisible();
  await expect(page.getByLabel('Activity details')).toHaveValue('');

  // Log an upcoming email with follow-up
  await page.getByLabel('Type').selectOption('email');
  await page.getByLabel('Follow-up date').fill('2027-06-15');
  await page.getByLabel('Activity details').fill('Send updated contract appendix');
  await page.getByRole('button', { name: /\+ Log activity/i }).click();

  // Newest-first ordering on timeline
  const timelineItems = page.locator('.timeline-item');
  await expect(timelineItems.first()).toContainText('Send updated contract appendix');

  // Edit the newest activity inline
  await timelineItems.first().getByRole('button', { name: 'Edit activity' }).click();
  await timelineItems.first().getByLabel('Edit activity description').fill('Sent final contract appendix');
  await timelineItems.first().getByRole('button', { name: 'Save' }).click();
  await expect(timelineItems.first()).toContainText('Sent final contract appendix');

  // Verify follow-ups appear on Dashboard
  await page.getByRole('link', { name: 'Dashboard' }).click();
  const followUpSection = page.getByRole('region', { name: 'Follow-ups' });
  await expect(followUpSection).toContainText('Confirm plant inspection schedule');
  await expect(followUpSection).toContainText('Sent final contract appendix');

  // Return to contact, delete the edited email activity, and verify persistence across reload
  await page.getByRole('link', { name: 'Claire Beaumont' }).first().click();
  const targetItem = page.locator('.timeline-item', { hasText: 'Sent final contract appendix' });
  await targetItem.getByRole('button', { name: 'Delete activity' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete activity' });
  await dialog.getByRole('button', { name: 'Delete activity' }).click();
  await expect(page.getByText('Sent final contract appendix')).toHaveCount(0);

  await page.reload();
  await expect(page.getByText('Sent final contract appendix')).toHaveCount(0);
  await expect(page.getByText('Confirm plant inspection schedule')).toBeVisible();

  // Also log an activity directly on a Deal detail page
  await page.getByRole('link', { name: 'Deals' }).click();
  await expect(page).toHaveURL(/\/deals$/);
  await expect(page.getByRole('heading', { name: 'Deals', exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Helios Quality Audit Suite' }).click();
  await expect(page.getByRole('heading', { name: 'Helios Quality Audit Suite' })).toBeVisible();
  await page.getByLabel('Type').selectOption('note');
  await page.getByLabel('Activity details').fill('Confirmed plant QA checklist with engineering');
  await page.getByRole('button', { name: /\+ Log activity/i }).click();
  await expect(page.getByText('Confirmed plant QA checklist with engineering')).toBeVisible();

  errors.assertClean();
});
