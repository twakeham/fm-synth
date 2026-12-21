import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { addNode, getGraph, nodeEl, openEditor } from './helpers/graph';

test.use({ viewport: { width: 1600, height: 1000 } });

async function envParams(page: Page, id: string) {
  const node = (await getGraph(page)).nodes.find((n) => n.id === id)!;
  return node.params as { attack: number; decay: number; sustain: number; release: number };
}

/**
 * Drags a graph handle by (dx, dy) screen px. With `shift`, Shift is pressed
 * after the button goes down, as users do; pressing it first hands the
 * pointer to React Flow's selection box.
 */
async function dragBy(page: Page, target: Locator, dx: number, dy: number, shift = false) {
  const box = (await target.boundingBox())!;
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  if (shift) await page.keyboard.down('Shift');
  await page.mouse.move(x + dx, y + dy, { steps: 6 });
  await page.mouse.up();
  if (shift) await page.keyboard.up('Shift');
}

let env: string;

test.beforeEach(async ({ page }) => {
  await openEditor(page);
  env = await addNode(page, 'envelope');
});

const handleEl = (page: Page, name: string) =>
  nodeEl(page, env).getByTestId(`envelope-handle-${name}`);

test('dragging the attack and release handles changes their times', async ({ page }) => {
  const before = await envParams(page, env);
  await dragBy(page, handleEl(page, 'attack'), 15, 0);
  await expect.poll(async () => (await envParams(page, env)).attack).toBeGreaterThan(before.attack);
  await expect(page.getByRole('slider', { name: 'ADSR Envelope Attack' })).not.toHaveAttribute(
    'aria-valuenow',
    String(before.attack),
  );

  await dragBy(page, handleEl(page, 'release'), -15, 0);
  await expect.poll(async () => (await envParams(page, env)).release).toBeLessThan(before.release);
  const after = await envParams(page, env);
  expect(after.decay).toBe(before.decay);
  expect(after.sustain).toBe(before.sustain);
});

test('the decay handle sets decay horizontally and sustain vertically', async ({ page }) => {
  const before = await envParams(page, env);
  await dragBy(page, handleEl(page, 'decay'), 10, 20);
  const after = await envParams(page, env);
  expect(after.decay).toBeGreaterThan(before.decay);
  expect(after.sustain).toBeLessThan(before.sustain - 0.2);
  expect(after.attack).toBe(before.attack);
});

test('Shift drags finely and double-click resets', async ({ page }) => {
  const before = await envParams(page, env);
  await dragBy(page, handleEl(page, 'decay'), 0, 20, true);
  const fine = before.sustain - (await envParams(page, env)).sustain;
  expect(fine).toBeGreaterThan(0);
  expect(fine).toBeLessThan(0.06);

  await dragBy(page, handleEl(page, 'decay'), 10, 20);
  expect((await envParams(page, env)).sustain).toBeLessThan(before.sustain - 0.2);
  await handleEl(page, 'decay').dblclick();
  await expect.poll(async () => (await envParams(page, env)).sustain).toBe(before.sustain);
  expect((await envParams(page, env)).decay).toBe(before.decay);
});

test('dragging a handle shows its values and does not move the node', async ({ page }) => {
  const position = (await getGraph(page)).nodes.find((n) => n.id === env)!.position;
  const box = (await handleEl(page, 'attack').boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 10, box.y + box.height / 2, { steps: 4 });
  await expect(nodeEl(page, env).getByTestId('envelope-readout')).toHaveText(/^Attack \d/);
  await page.mouse.up();
  expect((await getGraph(page)).nodes.find((n) => n.id === env)!.position).toEqual(position);
});

test('knob changes and the curve choice redraw the graph', async ({ page }) => {
  const line = nodeEl(page, env).locator('.envelope-line');
  const expPath = await line.getAttribute('d');
  await page.getByRole('combobox', { name: 'ADSR Envelope Curve' }).selectOption('linear');
  await expect(line).not.toHaveAttribute('d', expPath!);
  const linearPath = await line.getAttribute('d');

  await page.getByRole('slider', { name: 'ADSR Envelope Sustain' }).focus();
  await page.keyboard.press('Home');
  await expect(line).not.toHaveAttribute('d', linearPath!);
});

test('the envelope graph can be hidden from the node header', async ({ page }) => {
  const node = nodeEl(page, env);
  await node.getByRole('button', { name: 'Hide envelope graph' }).click();
  await expect(node.getByTestId('envelope-graph')).toHaveCount(0);
  await node.getByRole('button', { name: 'Show envelope graph' }).click();
  await expect(node.getByTestId('envelope-graph')).toBeVisible();
});
