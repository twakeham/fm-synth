import type { Locator, Page } from '@playwright/test';
import { expect } from '../fixtures';

export async function openCommandPalette(page: Page): Promise<Locator> {
  await page.keyboard.press('ControlOrMeta+p');
  const palette = page.getByTestId('command-palette');
  await expect(palette).toBeVisible();
  return palette;
}

/** Opens the palette, filters by `query` and runs the top result. */
export async function runCommand(page: Page, query: string): Promise<void> {
  await openCommandPalette(page);
  await page.getByTestId('command-palette-input').fill(query);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('command-palette')).toBeHidden();
}

export async function widthOf(locator: Locator): Promise<number> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Element is not visible');
  return Math.round(box.width);
}

/** Drags a resize handle by (`dx`, `dy`) pixels using real pointer input. */
export async function dragHandle(page: Page, handle: Locator, dx: number, dy = 0): Promise<void> {
  const box = await handle.boundingBox();
  if (!box) throw new Error('Handle is not visible');
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx / 2, y + dy / 2, { steps: 5 });
  await page.mouse.move(x + dx, y + dy, { steps: 5 });
  await page.mouse.up();
}
