import { expect, test } from '@playwright/test';
import { signInWithTestUser, trackPageErrors } from './helpers';

test('System theme default, user menu Light/Dark/System switching, persistence, and Sign out', async ({
  page,
}) => {
  const errors = trackPageErrors(page);

  // 1. Fresh state (no saved preference) defaults to System and follows OS colorScheme
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(4, 35, 46)');

  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('body')).toHaveCSS(
    'background-color',
    'rgb(240, 244, 245)',
  );

  // Old standalone top-bar Dark/Light toggle is gone; initials menu trigger is present
  await expect(page.getByRole('button', { name: 'Dark', exact: true })).toHaveCount(0);
  const menuTrigger = page.getByRole('button', { name: /User menu for/i });
  await expect(menuTrigger).toBeVisible();

  // 2. Open user menu and switch to Dark; verify palette + Won funnel band readability
  await menuTrigger.click();
  await page.getByRole('button', { name: 'Dark', exact: true }).click();
  await page.keyboard.press('Escape');

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(4, 35, 46)');
  await expect(page.locator('.panel').first()).toHaveCSS(
    'background-color',
    'rgb(0, 0, 0)',
  );
  await expect(page.locator('body')).toHaveCSS('color', 'rgb(205, 216, 219)');

  const wonPoly = page.locator('[data-funnel-stage="Won"] polygon');
  await expect(wonPoly).toHaveCSS('fill', 'rgb(205, 216, 219)');
  const wonInsideText = page.locator(
    '[data-funnel-stage="Won"] polygon + text',
  );
  await expect(wonInsideText).toHaveCSS('fill', 'rgb(4, 35, 46)');

  // 3. Reload and assert dark mode persists without flashing light mode
  await page.addInitScript(() => {
    const themeLog: string[] = [];
    (window as Window & { __themeLog?: string[] }).__themeLog = themeLog;
    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.target === document.documentElement) {
          const current = document.documentElement.dataset.theme;
          if (current) themeLog.push(current);
        }
      }
    });
    observer.observe(document, {
      subtree: true,
      attributes: true,
      attributeFilter: ['data-theme'],
    });
  });

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

  const themeLog = await page.evaluate(
    () => (window as Window & { __themeLog?: string[] }).__themeLog ?? [],
  );
  expect(themeLog.length).toBeGreaterThan(0);
  expect(themeLog[0]).toBe('dark');
  expect(themeLog).not.toContain('light');
  expect(
    await page.evaluate(() => window.localStorage.getItem('accountable-theme')),
  ).toBe('dark');

  // 4. Navigate across sections in dark mode
  await page.getByRole('navigation').getByRole('link', { name: 'Pipeline', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pipeline' })).toBeVisible();
  const newCol = page.locator('[data-stage-column="New"]');
  await expect(newCol).toHaveCSS('background-color', 'rgb(11, 47, 61)');
  await expect(newCol.locator('.deal-card').first()).toHaveCSS(
    'background-color',
    'rgb(0, 0, 0)',
  );

  // 5. Sign out from user menu: returns to Sign-in screen and keeps Dark preference
  await page.getByRole('button', { name: /User menu for/i }).click();
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('body')).toHaveCSS('background-color', 'rgb(4, 35, 46)');

  // 6. Sign back in, switch to Light then back to System and confirm OS tracking on Sign-in too
  await signInWithTestUser(page, {
    email: 'alex.chen@example.com',
    password: 'test-password',
  });
  await expect(page.getByRole('heading', { name: 'Pipeline' })).toBeVisible();

  await page.getByRole('button', { name: /User menu for/i }).click();
  await page.getByRole('button', { name: 'Light', exact: true }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('body')).toHaveCSS(
    'background-color',
    'rgb(240, 244, 245)',
  );

  await page.getByRole('button', { name: 'System', exact: true }).click();
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.getByRole('menuitem', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  errors.assertClean();
});
