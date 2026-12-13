import { expect, test } from '@playwright/test';
import { trackPageErrors } from './helpers';

test('Contacts CRUD, status filter pills, search, sort, detail timeline, and delete', async ({
  page,
}) => {
  const errors = trackPageErrors(page);

  await page.goto('/contacts');
  await expect(page.getByRole('heading', { name: 'Contacts' })).toBeVisible();

  // Create a new qualified contact
  await page.getByRole('button', { name: /New contact/i }).click();
  await page.getByLabel('Full name').fill('Jordan Morales');
  await page.getByLabel('Status', { exact: true }).selectOption('qualified');
  await page.getByLabel('Job title').fill('Operations Director');
  await page.getByLabel('Email').fill('jordan.morales@example.com');
  await page.getByRole('button', { name: 'Create contact' }).click();

  await expect(page.getByRole('link', { name: 'Jordan Morales' })).toBeVisible();

  // Test status filter pills
  await page.getByRole('button', { name: 'Customer', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Jordan Morales' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Hannah Lindqvist' })).toBeVisible();

  await page.getByRole('button', { name: 'Qualified', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Jordan Morales' })).toBeVisible();

  await page.getByRole('button', { name: 'All', exact: true }).click();

  // Search and sort contacts table
  const search = page.getByPlaceholder('Search contacts...');
  await search.fill('Jordan Morales');
  await expect(page.getByRole('link', { name: 'Jordan Morales' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Hannah Lindqvist' })).toHaveCount(0);
  await search.clear();

  await page.getByRole('button', { name: 'Name' }).click();
  const firstRowText = await page.locator('tbody tr').first().textContent();
  expect(firstRowText).toContain('Tessa Holloway');

  // Edit contact
  await page.getByRole('button', { name: 'Edit Jordan Morales' }).click();
  await page.getByLabel('Status', { exact: true }).selectOption('customer');
  await page.getByRole('button', { name: 'Save changes' }).click();

  // Open detail page to inspect organization and timeline
  await page.getByRole('link', { name: 'Hannah Lindqvist' }).click();
  await expect(page.getByRole('heading', { name: 'Hannah Lindqvist' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'Northwind Logistics' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Activity timeline' })).toBeVisible();

  // Delete Jordan Morales with confirmation and verify reload persistence
  await page.getByRole('link', { name: /Back to contacts/i }).click();
  await page.getByRole('button', { name: 'Delete Jordan Morales' }).click();
  const dialog = page.getByRole('dialog', { name: 'Delete Jordan Morales' });
  await expect(dialog).toContainText('What happens to linked records');
  await dialog.getByRole('button', { name: 'Delete contact' }).click();

  await expect(page.getByRole('link', { name: 'Jordan Morales' })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('link', { name: 'Jordan Morales' })).toHaveCount(0);

  errors.assertClean();
});
