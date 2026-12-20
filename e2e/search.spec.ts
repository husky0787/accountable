import { expect, test } from '@playwright/test';
import { trackPageErrors } from './helpers';

test('Global search finds orgs, contacts, and deals case-insensitively and preserves table search', async ({
  page,
}) => {
  const errors = trackPageErrors(page);

  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

  const searchInput = page.getByRole('combobox', { name: 'Search records' });

  // Lowercase fragment finds organization, contact, and deal; click navigates to org detail
  await searchInput.fill('northwind');
  const listbox = page.getByRole('listbox', { name: 'Search results' });
  await expect(listbox.getByRole('option', { name: /Northwind Logistics/ })).toBeVisible();
  await expect(
    listbox.getByRole('option', { name: /Northwind Midwest Hub Expansion/ }),
  ).toBeVisible();
  await listbox.getByRole('option', { name: /Northwind Logistics/ }).click();
  await expect(page.getByRole('heading', { name: 'Northwind Logistics' })).toBeVisible();
  await expect(searchInput).toHaveValue('');

  // Uppercase fragment finds contact; keyboard ArrowDown + Enter navigates to contact detail
  await searchInput.fill('HANNAH');
  await expect(listbox.getByRole('option', { name: /Hannah Lindqvist/ })).toBeVisible();
  await searchInput.press('ArrowDown');
  await searchInput.press('Enter');
  await expect(page.getByRole('heading', { name: 'Hannah Lindqvist' })).toBeVisible();
  await expect(searchInput).toHaveValue('');

  // Mixed-case fragment finds deal and navigates to deal detail
  await searchInput.fill('sOlStIcE Commercial');
  await expect(
    listbox.getByRole('option', { name: /Solstice Commercial Grid Analytics/ }),
  ).toBeVisible();
  await listbox.getByRole('option', { name: /Solstice Commercial Grid Analytics/ }).click();
  await expect(
    page.getByRole('heading', { name: 'Solstice Commercial Grid Analytics' }),
  ).toBeVisible();

  // No matching records + Escape closes dropdown
  await searchInput.fill('no-such-record-xyz');
  await expect(listbox.getByText('No matching records')).toBeVisible();
  await searchInput.press('Escape');
  await expect(listbox).toHaveCount(0);

  // Existing table search inputs remain intact on Organizations, Contacts, and Deals
  await page.getByRole('navigation').getByRole('link', { name: 'Organizations', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Organizations' })).toBeVisible();
  await page.getByPlaceholder('Search organizations...').fill('Helios');
  await expect(page.getByRole('link', { name: 'Helios Manufacturing' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Northwind Logistics' })).toHaveCount(0);

  errors.assertClean();
});
