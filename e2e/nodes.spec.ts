import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
  enableAudio,
  expectAudible,
  expectPeakNear,
  expectSilent,
  spectrumDbAt,
} from './helpers/audio';
import { addNode, dragWire, getGraph, handle, nodeEl, nodeId, openEditor } from './helpers/graph';

test.use({ viewport: { width: 1600, height: 900 } });

async function wire(page: Page, from: string, fromPort: string, to: string, toPort: string) {
  await dragWire(page, handle(page, from, fromPort, 'source'), handle(page, to, toPort, 'target'));
}

const param = async (page: Page, id: string, name: string) =>
  (await getGraph(page)).nodes.find((n) => n.id === id)!.params[name] as number;

test.beforeEach(async ({ page }) => {
  await openEditor(page);
  await enableAudio(page);
});

test('Gain scales the signal and silences it at 0', async ({ page }) => {
  const op = await addNode(page, 'operator');
  const gain = await addNode(page, 'gain');
  await wire(page, op, 'out', gain, 'in');
  await wire(page, gain, 'out', await nodeId(page, 'output'), 'in');
  await expectPeakNear(page, 440);

  const knob = nodeEl(page, gain).getByRole('slider', { name: 'Gain / VCA Gain' });
  await knob.focus();
  await page.keyboard.press('Home');
  await expectSilent(page);

  await knob.dblclick();
  await expectAudible(page);
});

test('Mixer combines inputs, each at its own level', async ({ page }) => {
  const a = await addNode(page, 'operator');
  const b = await addNode(page, 'operator');
  const mixer = await addNode(page, 'mixer');
  await nodeEl(page, b).getByRole('slider', { name: 'Operator Ratio' }).focus();
  await page.keyboard.press('PageUp');
  const highHz = 440 * (await param(page, b, 'ratio'));

  await wire(page, a, 'out', mixer, 'in1');
  await wire(page, b, 'out', mixer, 'in2');
  await wire(page, mixer, 'out', await nodeId(page, 'output'), 'in');
  await expect.poll(() => spectrumDbAt(page, 440)).toBeGreaterThan(-30);
  await expect.poll(() => spectrumDbAt(page, highHz)).toBeGreaterThan(-30);

  await nodeEl(page, mixer).getByRole('slider', { name: 'Mixer Level 2' }).focus();
  await page.keyboard.press('Home');
  await expect.poll(() => spectrumDbAt(page, highHz)).toBeLessThan(-80);
  expect(await spectrumDbAt(page, 440)).toBeGreaterThan(-30);
});

test('Constant offsets an operator frequency', async ({ page }) => {
  const op = await addNode(page, 'operator');
  const constant = await addNode(page, 'constant');
  await nodeEl(page, op).getByRole('combobox', { name: 'Operator Mode' }).selectOption('fixed');
  await wire(page, op, 'out', await nodeId(page, 'output'), 'in');
  await expectPeakNear(page, 440);

  await nodeEl(page, constant).getByRole('slider', { name: 'Constant Value' }).focus();
  await page.keyboard.press('PageUp');
  const offset = await param(page, constant, 'value');
  await wire(page, constant, 'out', op, 'frequency');
  await expectPeakNear(page, 440 + offset, 4);
});

test("a modulation wire's depth knob scales the modulation", async ({ page }) => {
  // Carrier Level 0: its output is the modulator ? depth (ring modulation).
  const modulator = await addNode(page, 'operator');
  const carrier = await addNode(page, 'operator');
  await wire(page, modulator, 'out', carrier, 'level');
  await wire(page, carrier, 'out', await nodeId(page, 'output'), 'in');
  await nodeEl(page, carrier).getByRole('slider', { name: 'Operator Level' }).focus();
  await page.keyboard.press('Home');
  await expectAudible(page, -12);

  const [edge] = (await getGraph(page)).edges;
  const depth = page
    .getByTestId(`edge-amount-${edge!.id}`)
    .getByRole('slider', { name: 'Level depth' });
  await expect(depth).toHaveAttribute('aria-valuenow', '1');
  await depth.focus();
  await page.keyboard.press('PageDown');
  await page.keyboard.press('PageDown');
  const amount = (await getGraph(page)).edges[0]!.amount!;
  expect(amount).toBeCloseTo(0.216, 3);
  await expect(depth).toHaveAttribute('aria-valuetext', '0.22');

  // Peak output ? volume (0.8) ? depth.
  await expect
    .poll(async () => (await page.evaluate(() => window.__fmTest!.getLevel()))?.peakDb ?? -Infinity)
    .toBeLessThan(20 * Math.log10(0.8 * amount) + 1);
  expect((await page.evaluate(() => window.__fmTest!.getEngineStats())).lastOps).toEqual([
    'setEdgeAmount',
  ]);
});

test("an FM wire's index pill sets the sideband energy", async ({ page }) => {
  // Both operators at 440 Hz (no pitch connected): sidebands at multiples of 440.
  const modulator = await addNode(page, 'operator');
  const carrier = await addNode(page, 'operator');
  await wire(page, modulator, 'out', carrier, 'fm');
  await wire(page, carrier, 'out', await nodeId(page, 'output'), 'in');
  await expect.poll(() => getGraph(page).then((g) => g.edges.length)).toBe(2);

  const fmEdge = (await getGraph(page)).edges.find((e) => e.target.port === 'fm')!;
  const index = page
    .getByTestId(`edge-amount-${fmEdge.id}`)
    .getByRole('slider', { name: 'FM index' });
  await expect(index).toHaveAttribute('aria-valuenow', '1');
  // Index 1: J1 ≈ 0.44 at 880 Hz, J3 ≈ 0.02 at 1760 Hz.
  await expect.poll(() => spectrumDbAt(page, 880)).toBeGreaterThan(-30);
  const before = await spectrumDbAt(page, 1760);

  await index.focus();
  await page.keyboard.press('PageUp');
  await page.keyboard.press('PageUp');
  const amount = (await getGraph(page)).edges.find((e) => e.id === fmEdge.id)!.amount!;
  expect(amount).toBeGreaterThan(2);
  // A higher index spreads energy into the upper sidebands, without rebuilding anything.
  await expect.poll(() => spectrumDbAt(page, 1760)).toBeGreaterThan(before + 12);
  expect((await page.evaluate(() => window.__fmTest!.getEngineStats())).lastOps).toEqual([
    'setEdgeAmount',
  ]);
});

test('an LFO modulates an operator, shared or per voice', async ({ page }) => {
  const op = await addNode(page, 'operator');
  const lfo = await addNode(page, 'lfo');
  await wire(page, op, 'out', await nodeId(page, 'output'), 'in');
  await wire(page, lfo, 'out', op, 'level');
  await expect.poll(() => getGraph(page).then((g) => g.edges.length)).toBe(2);

  // Tremolo at the top rate (50 Hz) puts sidebands at 440 ± 50 Hz.
  await nodeEl(page, lfo).getByRole('slider', { name: 'LFO Rate' }).focus();
  await page.keyboard.press('End');
  await expect.poll(() => spectrumDbAt(page, 490)).toBeGreaterThan(-40);
  await expect.poll(() => spectrumDbAt(page, 390)).toBeGreaterThan(-40);

  // Per voice: the LFO and the operator it feeds now run per voice, silent until a note plays.
  const mode = nodeEl(page, lfo).getByRole('combobox', { name: 'LFO Mode' });
  await mode.selectOption('voice');
  await expectSilent(page);
  await mode.selectOption('global');
  await expectAudible(page);
});

test('a Filter darkens an operator, and Noise is audible', async ({ page }) => {
  const op = await addNode(page, 'operator');
  const filter = await addNode(page, 'filter');
  const output = await nodeId(page, 'output');
  await wire(page, op, 'out', filter, 'in');
  await wire(page, filter, 'out', output, 'in');
  await expectPeakNear(page, 440);
  await expect.poll(() => spectrumDbAt(page, 440)).toBeGreaterThan(-20);

  // Cutoff right down (20 Hz low-pass): 440 Hz drops by about 54 dB.
  await nodeEl(page, filter).getByRole('slider', { name: 'Filter Cutoff' }).focus();
  await page.keyboard.press('Home');
  await expect.poll(() => spectrumDbAt(page, 440)).toBeLessThan(-45);

  await page.locator('.react-flow__pane').click({ position: { x: 5, y: 5 } });
  const noise = await addNode(page, 'noise');
  await wire(page, noise, 'out', output, 'in');
  await expectAudible(page);
});

test('Math A × B ring-modulates two operators', async ({ page }) => {
  const a = await addNode(page, 'operator');
  const b = await addNode(page, 'operator');
  const math = await addNode(page, 'math');
  await nodeEl(page, b).getByRole('slider', { name: 'Operator Ratio' }).focus();
  await page.keyboard.press('PageUp');
  const bHz = 440 * (await param(page, b, 'ratio'));
  await nodeEl(page, math).getByRole('combobox', { name: 'Math Op' }).selectOption('multiply');

  await page.locator('.react-flow__pane').click({ position: { x: 5, y: 5 } });
  await wire(page, a, 'out', math, 'a');
  await wire(page, b, 'out', math, 'b');
  await wire(page, math, 'out', await nodeId(page, 'output'), 'in');
  await expect.poll(() => getGraph(page).then((g) => g.edges.length)).toBe(3);

  // sin × sin: only the sum and difference frequencies, not the inputs.
  await expect.poll(() => spectrumDbAt(page, 440 + bHz)).toBeGreaterThan(-40);
  await expect.poll(() => spectrumDbAt(page, Math.abs(bHz - 440))).toBeGreaterThan(-40);
  expect(await spectrumDbAt(page, 440)).toBeLessThan(-60);
});
