import os from 'node:os';
import path from 'node:path';
import { expect, type Locator, type Page } from '@playwright/test';

export const AUTH_STATE_PATH =
  process.env.ACCOUNTABLE_E2E_AUTH_STATE ||
  path.join(os.tmpdir(), 'accountable-e2e-auth-state.json');

export const TEST_AUTH_STORAGE_KEY = 'accountable-test-auth';

export function trackPageErrors(page: Page): { assertClean: () => void } {
  const consoleErrors: string[] = [];
  const pageErrors: string[] = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err.message);
  });

  return {
    assertClean() {
      expect(consoleErrors, `Console errors: ${consoleErrors.join('; ')}`).toEqual([]);
      expect(pageErrors, `Page errors: ${pageErrors.join('; ')}`).toEqual([]);
    },
  };
}

export async function signInWithTestUser(
  page: Page,
  options: {
    email: string;
    password?: string;
    displayName?: string;
  },
): Promise<void> {
  const password = options.password ?? 'test-password';

  if (!options.displayName) {
    await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible();
    await page.getByLabel('Email').fill(options.email);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();
    return;
  }

  const loginResponse = await page.request.post('/api/auth/test-login', {
    data: {
      email: options.email,
      password,
      display_name: options.displayName,
    },
  });
  expect(loginResponse.status()).toBe(200);
  const body = (await loginResponse.json()) as {
    access_token: string;
    user: { id: string; email: string; display_name: string };
  };

  await page.evaluate(
    ({ key, session }) => {
      window.localStorage.setItem(key, JSON.stringify(session));
    },
    {
      key: TEST_AUTH_STORAGE_KEY,
      session: { accessToken: body.access_token, user: body.user },
    },
  );
  await page.reload();
}

/**
 * Stepped pointer drag-and-drop helper compatible with @dnd-kit PointerSensor
 * (activationConstraint distance >= 6px).
 */
export async function dragCardTo(page: Page, source: Locator, target: Locator): Promise<void> {
  await source.scrollIntoViewIfNeeded();
  await target.scrollIntoViewIfNeeded();

  const sourceBox = await source.boundingBox();
  const targetBox = await target.boundingBox();
  if (!sourceBox || !targetBox) {
    throw new Error('Could not resolve bounding boxes for drag-and-drop');
  }

  const startX = sourceBox.x + sourceBox.width / 2;
  const startY = sourceBox.y + Math.min(sourceBox.height / 2, 24);
  const endX = targetBox.x + targetBox.width / 2;
  const endY = targetBox.y + Math.min(targetBox.height / 2, 60);

  await page.mouse.move(startX, startY);
  await page.mouse.down();
  // Move past the 6px activation threshold first
  await page.mouse.move(startX + 10, startY + 10, { steps: 4 });
  // Smooth stepped move to target
  await page.mouse.move(endX, endY, { steps: 14 });
  await page.waitForTimeout(120);
  await page.mouse.up();
  await page.waitForTimeout(250);
}
