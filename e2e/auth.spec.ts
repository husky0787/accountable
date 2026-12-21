import { expect, test } from '@playwright/test';
import { signInWithTestUser, trackPageErrors } from './helpers';

test.describe('Authentication and Attribution', () => {
  test('shows Sign-in screen on every route and rejects unauthenticated API calls', async ({
    page,
  }) => {
    const errors = trackPageErrors(page);

    for (const route of [
      '/',
      '/organizations',
      '/contacts',
      '/deals',
      '/pipeline',
      '/deals/1',
    ]) {
      await page.goto(route);
      await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
      await expect(page.getByRole('navigation')).toHaveCount(0);
    }

    const health = await page.request.get('/api/health');
    expect(health.status()).toBe(200);
    const config = await page.request.get('/api/auth/config');
    expect(config.status()).toBe(200);
    expect((await config.json()).mode).toBe('test');

    for (const apiRoute of [
      '/api/dashboard',
      '/api/organizations',
      '/api/contacts',
      '/api/deals',
      '/api/search?q=a',
    ]) {
      const resp = await page.request.get(apiRoute);
      expect(resp.status(), `Expected 401 for GET ${apiRoute}`).toBe(401);
    }
    const postActivity = await page.request.post('/api/activities', {
      data: { type: 'note', description: 'Unauth', deal_id: 1 },
    });
    expect(postActivity.status()).toBe(401);

    errors.assertClean();
  });

  test('redirects back to requested route after sign-in and shows Sample data attribution', async ({
    page,
  }) => {
    const errors = trackPageErrors(page);

    await page.goto('/organizations');
    await signInWithTestUser(page, {
      email: 'alex.chen@example.com',
      password: 'test-password',
    });

    await expect(page.getByRole('heading', { name: 'Organizations' })).toBeVisible();
    await page.getByRole('link', { name: 'Northwind Logistics' }).click();
    await expect(
      page.getByRole('heading', { name: 'Northwind Logistics' }),
    ).toBeVisible();
    await expect(page.getByText('Added by')).toBeVisible();
    await expect(page.getByText('Last updated by')).toBeVisible();
    await expect(page.getByText('Sample data').first()).toBeVisible();

    errors.assertClean();
  });

  test('tracks creator and last editor across two team members on records and timeline', async ({
    page,
  }) => {
    const errors = trackPageErrors(page);
    const suffix = Date.now();
    const orgName = `Cascade Freight ${suffix}`;
    const contactName = `Jordan Ellis ${suffix}`;
    const dealName = `Cascade Rollout ${suffix}`;

    await page.goto('/organizations');
    await signInWithTestUser(page, {
      email: 'alex@example.com',
      displayName: 'Alex Chen',
    });
    await expect(page.getByRole('heading', { name: 'Organizations' })).toBeVisible();

    // User A creates an organization
    await page.getByRole('button', { name: 'New organization' }).click();
    await page.getByLabel('Name').fill(orgName);
    await page.getByLabel('Industry').fill('Logistics');
    await page.getByRole('button', { name: 'Create organization' }).click();
    await page.getByRole('link', { name: orgName }).click();
    await expect(page.getByRole('heading', { name: orgName })).toBeVisible();

    const orgUrl = page.url();
    await expect(page.locator('.meta-row', { hasText: 'Added by' })).toContainText(
      'Alex Chen',
    );
    await expect(
      page.locator('.meta-row', { hasText: 'Last updated by' }),
    ).toContainText('Alex Chen');

    // User A creates a contact and a deal, logs an activity, and changes stage
    await page.getByRole('navigation').getByRole('link', { name: 'Contacts', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Contacts' })).toBeVisible();
    await page.getByRole('button', { name: 'New contact' }).click();
    await page.getByLabel('Full name').fill(contactName);
    await page.getByLabel('Organization').selectOption({ label: orgName });
    await page.getByRole('button', { name: 'Create contact' }).click();
    await expect(page.getByRole('link', { name: contactName })).toBeVisible();

    await page.getByRole('navigation').getByRole('link', { name: 'Deals', exact: true }).click();
    await expect(page.getByRole('heading', { name: 'Deals' })).toBeVisible();
    await page.getByRole('button', { name: 'New deal' }).first().click();
    await page.getByLabel('Deal name').fill(dealName);
    await page.getByLabel('Organization').selectOption({ label: orgName });
    await page.getByLabel('Main contact').selectOption({ label: contactName });
    await page.getByLabel('Value ($ USD)').fill('32000');
    await page.getByRole('button', { name: 'Create deal' }).click();
    await page.getByRole('link', { name: dealName }).click();
    await expect(page.getByRole('heading', { name: dealName })).toBeVisible();

    await page.getByLabel('Activity details').fill('Kickoff discovery call');
    await page.getByRole('button', { name: '+ Log activity' }).click();
    await expect(page.getByText('Kickoff discovery call')).toBeVisible();

    await page.getByLabel('Quick stage update').selectOption('Qualified');
    await expect(page.getByText('Moved from New to Qualified')).toBeVisible();

    const dealUrl = page.url();
    await expect(
      page.locator('.timeline-item', { hasText: 'Kickoff discovery call' }),
    ).toContainText('Alex Chen');
    await expect(
      page.locator('.timeline-item', { hasText: 'Moved from New to Qualified' }),
    ).toContainText('Alex Chen');

    // User B signs in and edits both the organization and the deal
    await page.goto(orgUrl);
    await signInWithTestUser(page, {
      email: 'maya@example.com',
      displayName: 'Maya Lin',
    });
    await expect(page.getByRole('heading', { name: orgName })).toBeVisible();
    await page.getByRole('button', { name: 'Edit' }).click();
    await page.getByLabel('Industry').fill('Supply Chain');
    await page.getByRole('button', { name: 'Save changes' }).click();
    await expect(page.locator('.meta-row', { hasText: 'Added by' })).toContainText(
      'Alex Chen',
    );
    await expect(
      page.locator('.meta-row', { hasText: 'Last updated by' }),
    ).toContainText('Maya Lin');

    await page.goto(dealUrl);
    await expect(page.getByRole('heading', { name: dealName })).toBeVisible();
    await page.getByLabel('Quick stage update').selectOption('Proposal');
    await expect(page.getByText('Moved from Qualified to Proposal')).toBeVisible();
    await expect(page.locator('.meta-row', { hasText: 'Added by' })).toContainText(
      'Alex Chen',
    );
    await expect(
      page.locator('.meta-row', { hasText: 'Last updated by' }),
    ).toContainText('Maya Lin');
    await expect(
      page.locator('.timeline-item', { hasText: 'Moved from Qualified to Proposal' }),
    ).toContainText('Maya Lin');

    errors.assertClean();
  });
});
