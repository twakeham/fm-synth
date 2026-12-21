import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { enableAudio, expectAudible, expectPeakNear, expectSilent } from './helpers/audio';
import {
  addNode,
  dragNode,
  dragWire,
  getGraph,
  handle,
  nodeEl,
  nodeId,
  openEditor,
} from './helpers/graph';

test.beforeEach(async ({ page }) => {
  await openEditor(page);
});

async function connectToneToOutput(page: Page) {
  const op = await addNode(page, 'operator');
  const out = await nodeId(page, 'output');
  await dragWire(page, handle(page, op, 'out', 'source'), handle(page, out, 'in', 'target'));
  return { op, out };
}

test('shows the enable-audio banner until audio starts', async ({ page }) => {
  await expect(page.getByTestId('audio-banner')).toContainText('Audio is off');
  await expect(page.getByTestId('status-audio')).toHaveText('Audio off');
  await enableAudio(page);
  await expect(page.getByTestId('status-audio')).toHaveText(/Audio on · \d+\.\d kHz/);
});

test('an operator wired to the output plays a 440 Hz tone', async ({ page }) => {
  await enableAudio(page);
  await expectSilent(page);
  await connectToneToOutput(page);
  await expectAudible(page);
  await expectPeakNear(page, 440);
});

test('changing operator params while playing changes the pitch', async ({ page }) => {
  await enableAudio(page);
  const { op } = await connectToneToOutput(page);
  await expectPeakNear(page, 440);

  // Ratio 1 → 2 via the knob's keyboard control.
  const ratio = page.getByRole('slider', { name: 'Operator Ratio' });
  await ratio.focus();
  await page.keyboard.press('PageUp');
  const newRatio = (await getGraph(page)).nodes.find((n) => n.id === op)!.params['ratio'] as number;
  expect(newRatio).toBeGreaterThan(1);
  await expectPeakNear(page, 440 * newRatio, 5);

  await page.getByRole('combobox', { name: 'Operator Mode' }).selectOption('fixed');
  await page.getByRole('slider', { name: 'Operator Freq' }).focus();
  await page.keyboard.press('PageDown');
  const freq = (await getGraph(page)).nodes.find((n) => n.id === op)!.params['frequency'] as number;
  await expectPeakNear(page, freq, 3);
});

test('deleting the connection silences the output', async ({ page }) => {
  await enableAudio(page);
  await connectToneToOutput(page);
  await expectAudible(page);

  const [edge] = (await getGraph(page)).edges;
  await page.getByTestId(`rf__edge-${edge!.id}`).locator('.react-flow__edge-interaction').click();
  await page.keyboard.press('Delete');
  await expectSilent(page);
});

test('audio can be paused and resumed', async ({ page }) => {
  await enableAudio(page);
  await connectToneToOutput(page);
  await expectAudible(page);

  await page.getByTestId('ribbon-toggle-audio').click();
  await expect(page.getByTestId('status-audio')).toHaveText('Audio paused');
  await expect(page.getByTestId('audio-banner')).toContainText('Audio is paused');

  await page.getByTestId('enable-audio').click();
  await expect(page.getByTestId('status-audio')).toContainText('Audio on');
  await expectPeakNear(page, 440);
});

test.describe('hot-patching', () => {
  const stats = (page: Page) => page.evaluate(() => window.__fmTest!.getEngineStats());
  const snapshot = (page: Page) => page.evaluate(() => window.__fmTest!.getEngineSnapshot());

  test('dragging a node changes nothing in the audio graph', async ({ page }) => {
    await enableAudio(page);
    const { op } = await connectToneToOutput(page);
    await expectAudible(page);
    const before = await stats(page);

    await dragNode(page, op, 64, 48);
    await expect.poll(async () => (await stats(page)).syncs).toBeGreaterThan(before.syncs);
    expect((await stats(page)).ops).toBe(before.ops);
    await expectPeakNear(page, 440);
  });

  test('a knob edit is applied as a single param change', async ({ page }) => {
    await enableAudio(page);
    await connectToneToOutput(page);
    await expectAudible(page);

    await page.getByRole('slider', { name: 'Operator Level' }).focus();
    await page.keyboard.press('PageDown');
    await expect.poll(async () => (await stats(page)).lastOps).toEqual(['setParam']);
    await expectAudible(page);
  });

  test('deleting a node tears down its audio', async ({ page }) => {
    await enableAudio(page);
    const { op, out } = await connectToneToOutput(page);
    await expect.poll(async () => (await snapshot(page)).nodes.sort()).toEqual([op, out].sort());

    await nodeEl(page, op).locator('.synth-node-header').click();
    await page.keyboard.press('Delete');
    await expect.poll(async () => await snapshot(page)).toEqual({ nodes: [out], edges: [] });
    await expectSilent(page);
  });
});
