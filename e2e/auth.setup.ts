import { expect, test as setup } from '@playwright/test';
import { AUTH_STATE_PATH, signInWithTestUser } from './helpers';

setup('authenticate default test user', async ({ page }) => {
  await page.goto('/');
  await signInWithTestUser(page, {
    email: 'alex.chen@example.com',
    password: 'test-password',
  });
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await page.context().storageState({ path: AUTH_STATE_PATH });
});
