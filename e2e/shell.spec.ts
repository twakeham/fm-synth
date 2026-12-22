import { expect, test } from './fixtures';
import { dragHandle, openCommandPalette, runCommand, widthOf } from './helpers/shell';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByTestId('app-shell')).toBeVisible();
});

test.describe('sidebars', () => {
  test('toggle via the ribbon and the tab bar', async ({ page }) => {
    const left = page.getByTestId('left-sidebar');
    const right = page.getByTestId('right-sidebar');

    await page.getByTestId('ribbon-toggle-left-sidebar').click();
    await expect(left).toBeHidden();
    await page.getByTestId('ribbon-toggle-left-sidebar').click();
    await expect(left).toBeVisible();

    await page.getByTestId('ribbon-patch-library').click();
    await expect(page.getByTestId('left-sidebar-view-patches')).toBeVisible();
    await page.getByTestId('ribbon-patch-library').click();
    await expect(left).toBeHidden();

    await page.getByTestId('toggle-right-sidebar').click();
    await expect(right).toBeHidden();
    await page.getByTestId('toggle-right-sidebar').click();
    await expect(right).toBeVisible();
  });

  test('toggle via commands', async ({ page }) => {
    await runCommand(page, 'toggle left sidebar');
    await expect(page.getByTestId('left-sidebar')).toBeHidden();
    await runCommand(page, 'toggle right sidebar');
    await expect(page.getByTestId('right-sidebar')).toBeHidden();
    await runCommand(page, 'toggle bottom panel');
    await expect(page.getByTestId('bottom-panel')).toBeHidden();

    await runCommand(page, 'reset layout');
    await expect(page.getByTestId('left-sidebar')).toBeVisible();
    await expect(page.getByTestId('right-sidebar')).toBeVisible();
    await expect(page.getByTestId('bottom-panel')).toBeVisible();
  });

  test('resize by dragging and the widths persist after reload', async ({ page }) => {
    const left = page.getByTestId('left-sidebar');
    const right = page.getByTestId('right-sidebar');
    const leftBefore = await widthOf(left);
    const rightBefore = await widthOf(right);

    await dragHandle(page, page.getByTestId('left-sidebar-resize'), 80);
    await dragHandle(page, page.getByTestId('right-sidebar-resize'), -60);
    expect(await widthOf(left)).toBe(leftBefore + 80);
    expect(await widthOf(right)).toBe(rightBefore + 60);

    await page.reload();
    await expect(left).toBeVisible();
    expect(await widthOf(left)).toBe(leftBefore + 80);
    expect(await widthOf(right)).toBe(rightBefore + 60);
  });

  test('double-clicking a resize handle restores the default width', async ({ page }) => {
    const left = page.getByTestId('left-sidebar');
    const defaultWidth = await widthOf(left);
    await dragHandle(page, page.getByTestId('left-sidebar-resize'), 100);
    expect(await widthOf(left)).not.toBe(defaultWidth);
    await page.getByTestId('left-sidebar-resize').dblclick();
    expect(await widthOf(left)).toBe(defaultWidth);
  });

  test('collapsed state persists after reload', async ({ page }) => {
    await page.getByTestId('ribbon-toggle-left-sidebar').click();
    await page.getByTestId('ribbon-toggle-bottom-panel').click();
    await page.reload();
    await expect(page.getByTestId('app-shell')).toBeVisible();
    await expect(page.getByTestId('left-sidebar')).toBeHidden();
    await expect(page.getByTestId('bottom-panel')).toBeHidden();
    await expect(page.getByTestId('right-sidebar')).toBeVisible();
  });
});

test.describe('command palette', () => {
  test('opens with the hotkey, filters, and navigates with the keyboard', async ({ page }) => {
    const palette = await openCommandPalette(page);
    await expect(page.getByTestId('command-palette-input')).toBeFocused();

    await page.getByTestId('command-palette-input').fill('sidebar');
    const options = palette.getByRole('option');
    await expect(options).toHaveText([/Toggle left sidebar/, /Toggle right sidebar/]);
    await expect(options.first()).toHaveAttribute('aria-selected', 'true');

    await page.keyboard.press('ArrowDown');
    await expect(options.nth(1)).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Enter');

    await expect(palette).toBeHidden();
    await expect(page.getByTestId('right-sidebar')).toBeHidden();
    await expect(page.getByTestId('left-sidebar')).toBeVisible();
  });

  test('opens from the ribbon and closes with Escape or a backdrop click', async ({ page }) => {
    await page.getByTestId('ribbon-command-palette').click();
    await expect(page.getByTestId('command-palette')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByTestId('command-palette')).toBeHidden();

    await openCommandPalette(page);
    await page.getByTestId('command-palette-backdrop').click({ position: { x: 10, y: 10 } });
    await expect(page.getByTestId('command-palette')).toBeHidden();
  });

  test('runs a command when clicked', async ({ page }) => {
    await openCommandPalette(page);
    await page.getByTestId('command-palette-input').fill('patch library');
    await page.getByTestId('command-patches:show-library').click();
    await expect(page.getByTestId('left-sidebar-view-patches')).toBeVisible();
  });
});

test.describe('tabs', () => {
  test('create, switch and close tabs', async ({ page }) => {
    const tabs = page.getByRole('tablist', { name: 'Open patches' }).getByRole('tab');
    await expect(tabs).toHaveText(['Untitled patch']);

    await page.getByTestId('new-tab').click();
    await runCommand(page, 'new patch');
    await expect(tabs).toHaveText(['Untitled patch', 'Untitled patch 2', 'Untitled patch 3']);
    await expect(tabs.nth(2)).toHaveAttribute('aria-selected', 'true');

    await tabs.nth(0).click();
    await expect(tabs.nth(0)).toHaveAttribute('aria-selected', 'true');

    await runCommand(page, 'close current tab');
    await expect(tabs).toHaveText(['Untitled patch 2', 'Untitled patch 3']);

    await page.getByRole('button', { name: 'Close Untitled patch 2' }).click();
    await page.getByRole('button', { name: 'Close Untitled patch 3' }).click();
    await expect(page.getByTestId('no-open-patch')).toBeVisible();

    await page.getByRole('button', { name: 'Create new patch' }).click();
    await expect(page.getByTestId('graph-canvas')).toBeVisible();
  });
});
