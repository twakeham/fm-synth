import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { enableAudio } from './helpers/audio';
import { addNode, dragWire, handle, nodeEl, nodeIds, openEditor } from './helpers/graph';
import { dragHandle } from './helpers/shell';

test.use({ viewport: { width: 1600, height: 900 } });

const panelCanvas = (page: Page) => page.getByTestId('scope-panel-canvas');
const source = (page: Page) => page.getByRole('combobox', { name: 'Scope source' });

test.beforeEach(async ({ page }) => {
  await openEditor(page);
  await enableAudio(page);
  await page.getByTestId('bottom-tab-scope').click();
  await expect(page.getByTestId('bottom-view-scope')).toBeVisible();
});

test('offers to add a Scope node when the patch has none', async ({ page }) => {
  await expect(page.getByTestId('scope-panel-empty')).toBeVisible();
  await page.getByRole('button', { name: 'Add Scope node' }).click();
  await expect.poll(async () => (await nodeIds(page, 'scope')).length).toBe(1);
  await expect(source(page)).toBeVisible();
});

test('shows the chosen Scope node with its own settings', async ({ page }) => {
  const op = await addNode(page, 'operator');
  const first = await addNode(page, 'scope');
  const second = await addNode(page, 'scope');
  await dragWire(page, handle(page, op, 'out', 'source'), handle(page, second, 'in2', 'target'));

  await source(page).selectOption({ label: 'Scope 2' });
  await expect(panelCanvas(page)).toHaveAttribute('data-channels', '2');
  await expect(panelCanvas(page)).toHaveAttribute('data-source', 'live');
  // Choosing a source highlights that node on the canvas.
  await expect(nodeEl(page, second).locator('.synth-node')).toHaveClass(/is-selected/);

  await page.getByRole('combobox', { name: 'Scope panel range' }).selectOption('2');
  await expect(panelCanvas(page)).toHaveAttribute('data-range', '2');
  await expect(nodeEl(page, second).getByTestId('scope-canvas')).toHaveAttribute('data-range', '1');

  // Selecting another scope on the canvas switches the panel to it.
  await page.locator('.react-flow__pane').click({ position: { x: 5, y: 5 } });
  await nodeEl(page, first).locator('.synth-node-header').click();
  await expect(source(page)).toHaveValue(first);
  await expect(panelCanvas(page)).toHaveAttribute('data-signal', 'false');
});

test('remembers the tab, its settings and the panel height after reload', async ({ page }) => {
  await addNode(page, 'scope');
  await page.getByRole('combobox', { name: 'Scope panel range' }).selectOption('4');
  const panel = page.getByTestId('bottom-panel');
  const before = (await panel.boundingBox())!.height;
  await dragHandle(page, page.getByTestId('bottom-panel-resize'), 0, -80);
  await expect
    .poll(async () => Math.round((await panel.boundingBox())!.height))
    .toBe(Math.round(before + 80));

  await page.reload();
  await expect(page.getByTestId('bottom-tab-scope')).toHaveAttribute('aria-selected', 'true');
  expect(Math.round((await panel.boundingBox())!.height)).toBe(Math.round(before + 80));
  await addNode(page, 'scope');
  await expect(page.getByRole('combobox', { name: 'Scope panel range' })).toHaveValue('4');
});
