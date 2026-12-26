import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { enableAudio, expectAudible, expectPeakNear, expectSilent } from './helpers/audio';
import { addNode, dragWire, getGraph, handle, nodeEl, nodeId, openEditor } from './helpers/graph';

test.use({ viewport: { width: 1600, height: 1000 } });

const inspector = (page: Page) => page.getByTestId('inspector');

async function wire(page: Page, from: string, fromPort: string, to: string, toPort: string) {
  await dragWire(page, handle(page, from, fromPort, 'source'), handle(page, to, toPort, 'target'));
}

/** Operator → Output, playing a 440 Hz drone; returns the operator's id. */
async function drone(page: Page) {
  const op = await addNode(page, 'operator');
  await wire(page, op, 'out', await nodeId(page, 'output'), 'in');
  await expectPeakNear(page, 440);
  await nodeEl(page, op).locator('.synth-node-header').click();
  await expect(inspector(page).getByTestId('inspector-node')).toBeVisible();
  return op;
}

test.beforeEach(async ({ page }) => {
  await openEditor(page);
  await enableAudio(page);
});

test('typed values change the node, its knob and the sound', async ({ page }) => {
  const op = await drone(page);
  const ratio = inspector(page).getByRole('textbox', { name: 'Ratio value' });
  await ratio.fill('2');
  await ratio.press('Enter');
  await expect(ratio).toHaveValue('2.000');
  await expect(nodeEl(page, op).getByRole('slider', { name: 'Operator Ratio' })).toHaveAttribute(
    'aria-valuenow',
    '2',
  );
  await expectPeakNear(page, 880);

  // Scrolling an Inspector knob adjusts it.
  const knob = inspector(page).getByRole('slider', { name: 'Ratio' });
  await knob.hover();
  await page.mouse.wheel(0, 100);
  await expect(knob).not.toHaveAttribute('aria-valuenow', '2');
});

test('renames a node on the canvas', async ({ page }) => {
  const op = await drone(page);
  const name = inspector(page).getByRole('textbox', { name: 'Node name' });
  await name.fill('Carrier');
  await name.press('Enter');
  await expect(nodeEl(page, op).locator('.synth-node-title')).toHaveText('Carrier');
  await name.fill('');
  await name.press('Enter');
  await expect(nodeEl(page, op).locator('.synth-node-title')).toHaveText('Operator');
});

test('edits modulation depth from the setting it modulates', async ({ page }) => {
  const op = await drone(page);
  const lfo = await addNode(page, 'lfo');
  await page.locator('.react-flow__pane').click({ position: { x: 5, y: 5 } });
  await wire(page, lfo, 'out', op, 'level');
  await expect.poll(() => getGraph(page).then((g) => g.edges.length)).toBe(2);
  const edge = (await getGraph(page)).edges.find((e) => e.target.port === 'level')!;

  await nodeEl(page, op).locator('.synth-node-header').click();
  const row = inspector(page).getByTestId(`inspector-edge-${edge.id}`);
  const depth = row.getByRole('textbox', { name: /^Level depth from LFO › Out value/ });
  await depth.fill('0.25');
  await depth.press('Enter');
  await expect
    .poll(async () => (await getGraph(page)).edges.find((e) => e.id === edge.id)?.amount)
    .toBe(0.25);
  // The wire's pill on the canvas follows, and the audio is only re-scaled.
  await expect(
    page.getByTestId(`edge-amount-${edge.id}`).getByRole('slider', { name: 'Level depth' }),
  ).toHaveAttribute('aria-valuenow', '0.25');
  expect((await page.evaluate(() => window.__fmTest!.getEngineStats())).lastOps).toEqual([
    'setEdgeAmount',
  ]);

  // Hovering it highlights the LFO on the canvas; its name jumps there.
  await row.hover();
  await expect(nodeEl(page, lfo).locator('.synth-node')).toHaveClass(/is-highlighted/);
  await page.mouse.move(5, 5);
  await expect(nodeEl(page, lfo).locator('.synth-node')).not.toHaveClass(/is-highlighted/);
  await row.getByRole('button', { name: 'LFO › Out', exact: true }).click();
  await expect(inspector(page).getByRole('textbox', { name: 'Node name' })).toHaveAttribute(
    'placeholder',
    'LFO',
  );
});

test('pins a node Per voice, which silences a drone until notes play', async ({ page }) => {
  await drone(page);
  const polyphony = inspector(page).getByRole('combobox', { name: 'Polyphony' });
  await expect(polyphony.locator('option[value="auto"]')).toHaveText('Auto (Shared)');
  await polyphony.selectOption('voice');
  await expectSilent(page);
  await polyphony.selectOption('auto');
  await expectAudible(page);
});

test('opens a Scope node in the Scope panel', async ({ page }) => {
  await addNode(page, 'scope');
  await inspector(page).getByTestId('inspector-scope-open').click();
  await expect(page.getByTestId('bottom-view-scope')).toBeVisible();
});
