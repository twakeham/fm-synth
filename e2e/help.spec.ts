import { expect, test } from './fixtures';
import { addNode, nodeEl, openEditor } from './helpers/graph';

test.beforeEach(async ({ page }) => {
  await openEditor(page);
});

test('the Help tab follows the selected node, and shows the guide otherwise', async ({ page }) => {
  const help = page.getByTestId('right-sidebar-view-help');
  await expect(page.getByTestId('right-sidebar-tab-help')).toHaveAttribute('aria-selected', 'true');
  await expect(help.getByTestId('help-guide')).toBeVisible();

  // New nodes arrive selected.
  const op = await addNode(page, 'operator');
  await expect(help.getByRole('heading', { name: 'Operator' })).toBeVisible();
  await expect(help.getByTestId('help-input-pitch')).toContainText('Not connected');

  const env = await addNode(page, 'envelope');
  await expect(help.getByRole('heading', { name: 'ADSR Envelope' })).toBeVisible();

  // Selecting by clicking on the canvas.
  await page.locator('.react-flow__pane').click({ position: { x: 5, y: 5 } });
  await expect(help.getByTestId('help-guide')).toBeVisible();
  await nodeEl(page, op).locator('.synth-node-header').click();
  await expect(help.getByRole('heading', { name: 'Operator' })).toBeVisible();
  await nodeEl(page, env).locator('.synth-node-header').click();
  await expect(help.getByTestId('help-param-curve')).toContainText('Natural-sounding');
});

test('the right sidebar remembers its tab', async ({ page }) => {
  await page.getByTestId('right-sidebar-tab-inspector').click();
  await expect(page.getByTestId('right-sidebar-view-inspector')).toContainText('Inspector');
  await page.reload();
  await expect(page.getByTestId('right-sidebar-tab-inspector')).toHaveAttribute(
    'aria-selected',
    'true',
  );
  await page.getByTestId('right-sidebar-tab-help').click();
  await expect(page.getByTestId('help-guide')).toBeVisible();
});
