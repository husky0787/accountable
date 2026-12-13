import { expect, type Locator, type Page } from '@playwright/test';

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
