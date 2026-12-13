import { expect, test } from '@playwright/test';
import { trackPageErrors } from './helpers';

test('Organizations CRUD, search, sort, detail links, delete confirmation, and persistence', async ({
  page,
}) => {
  const errors = trackPageErrors(page);

  await page.goto('/organizations');
  await expect(page.getByRole('heading', { name: 'Organizations' })).toBeVisible();

  // Add a new organization
  await page.getByRole('button', { name: /New organization/i }).click();
  await page.getByLabel('Name').fill('Cascade Marine Systems');
  await page.getByLabel('Industry').fill('Maritime');
  await page.getByLabel('Website').fill('https://cascademarine.example.com');
  await page.getByLabel('Notes').fill('Pacific Northwest harbor equipment.');
  await page.getByRole('button', { name: 'Create organization' }).click();

  await expect(page.getByRole('link', { name: 'Cascade Marine Systems' })).toBeVisible();

  // Search for it
  const search = page.getByPlaceholder('Search organizations...');
  await search.fill('Cascade Marine');
  await expect(page.getByRole('link', { name: 'Cascade Marine Systems' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Northwind Logistics' })).toHaveCount(0);
  await search.clear();

  // Sort by Name descending
  await page.getByRole('button', { name: 'Name' }).click();
  const firstRowText = await page.locator('tbody tr').first().textContent();
  expect(firstRowText).toContain('Vanguard Field Services');

  // Edit the new organization
  await page.getByRole('button', { name: 'Edit Cascade Marine Systems' }).click();
  await page.getByLabel('Name').fill('Cascade Marine Group');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('link', { name: 'Cascade Marine Group' })).toBeVisible();

  // Open detail page of seeded org to verify linked contacts and deals
  await page.getByRole('link', { name: 'Northwind Logistics' }).click();
  await expect(page.getByRole('heading', { name: 'Northwind Logistics' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Hannah Lindqvist' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Northwind Core Dispatch License' })).toBeVisible();

  // Go back and delete Cascade Marine Group with confirmation
  await page.getByRole('link', { name: /Back to organizations/i }).click();
  await page.getByRole('button', { name: 'Delete Cascade Marine Group' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete Cascade Marine Group' });
  await expect(dialog).toContainText('What happens to linked records');
  await dialog.getByRole('button', { name: 'Delete organization' }).click();

  await expect(page.getByRole('link', { name: 'Cascade Marine Group' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('link', { name: 'Cascade Marine Group' })).toHaveCount(0);

  errors.assertClean();
});
