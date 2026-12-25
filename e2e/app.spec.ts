import { expect, test } from './fixtures';

test('loads the app shell with the expected title and no console errors', async ({ page }) => {
  await page.goto('/');
  await expect(page).toHaveTitle('FM Synth');
  await expect(page.getByTestId('app-shell')).toBeVisible();
  await expect(page.getByTestId('graph-canvas')).toBeVisible();
});

test('applies the Obsidian dark theme', async ({ page }) => {
  await page.goto('/');
  // The shell renders after session restore; read styles once it's there.
  await expect(page.getByTestId('ribbon')).toBeVisible();
  const colors = await page.evaluate(() => ({
    body: getComputedStyle(document.body).backgroundColor,
    ribbon: getComputedStyle(document.querySelector('[data-testid="ribbon"]')!).backgroundColor,
    accent: getComputedStyle(document.documentElement)
      .getPropertyValue('--interactive-accent')
      .trim(),
  }));
  expect(colors).toEqual({
    body: 'rgb(30, 30, 30)',
    ribbon: 'rgb(38, 38, 38)',
    accent: '#7f6df2',
  });
});
