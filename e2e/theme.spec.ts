import { expect, test } from '@playwright/test';
import { trackPageErrors } from './helpers';

test('Dark mode toggle works across sections, meets surface contrast, and persists across reload without flashing', async ({
  page,
}) => {
  const errors = trackPageErrors(page);

  // 1. Fresh context defaults to light mode
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('button', { name: 'Dark' })).toBeVisible();
  await expect(page.locator('body')).toHaveCSS(
    'background-color',
    'rgb(240, 244, 245)',
  );

  // 2. Toggle to dark mode and verify immediate palette + Won funnel band readability
  await page.getByRole('button', { name: 'Dark' }).click();

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Light' })).toBeVisible();
  await expect(page.locator('body')).toHaveCSS(
    'background-color',
    'rgb(4, 35, 46)',
  );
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

  // 3. Reload and assert dark mode persists from localStorage without flashing light mode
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

  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.getByRole('button', { name: 'Light' })).toBeVisible();
  await expect(page.locator('body')).toHaveCSS(
    'background-color',
    'rgb(4, 35, 46)',
  );
  await expect(page.locator('.panel').first()).toHaveCSS(
    'background-color',
    'rgb(0, 0, 0)',
  );

  // 4. Navigate across sections and open + New deal dialog
  await page.getByRole('link', { name: 'Pipeline', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pipeline' })).toBeVisible();

  const newCol = page.locator('[data-stage-column="New"]');
  await expect(newCol).toHaveCSS('background-color', 'rgb(11, 47, 61)');
  await expect(newCol.locator('.deal-card').first()).toHaveCSS(
    'background-color',
    'rgb(0, 0, 0)',
  );

  const wonPill = page.locator('[data-stage-column="Won"] .stage-pill');
  await expect(wonPill).toHaveCSS('background-color', 'rgb(205, 216, 219)');
  await expect(wonPill).toHaveCSS('color', 'rgb(4, 35, 46)');

  for (const [linkName, headingName] of [
    ['Deals', 'Deals'],
    ['Contacts', 'Contacts'],
    ['Organizations', 'Organizations'],
  ] as const) {
    await page.getByRole('link', { name: linkName, exact: true }).click();
    await expect(
      page.getByRole('heading', { name: headingName, exact: true }),
    ).toBeVisible();
    await expect(page.locator('.panel').first()).toHaveCSS(
      'background-color',
      'rgb(0, 0, 0)',
    );
  }

  await page.getByRole('button', { name: 'New deal' }).click();
  const dialog = page.getByRole('dialog', { name: 'New deal' });
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveCSS('background-color', 'rgb(0, 0, 0)');
  await expect(dialog).toHaveCSS('color', 'rgb(205, 216, 219)');
  await page.getByRole('button', { name: 'Close dialog' }).click();
  await expect(dialog).toHaveCount(0);

  // 5. Switch back to light mode, reload, and verify light mode persists
  await page.getByRole('button', { name: 'Light' }).click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('button', { name: 'Dark' })).toBeVisible();
  await expect(page.locator('body')).toHaveCSS(
    'background-color',
    'rgb(240, 244, 245)',
  );

  await page.reload();
  await expect(
    page.getByRole('heading', { name: 'Organizations', exact: true }),
  ).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('button', { name: 'Dark' })).toBeVisible();
  await expect(page.locator('body')).toHaveCSS(
    'background-color',
    'rgb(240, 244, 245)',
  );

  errors.assertClean();
});
