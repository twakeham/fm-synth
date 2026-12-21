import type { Locator, Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { enableAudio, expectPeakNear, expectSilent } from './helpers/audio';
import { addNode, dragWire, getGraph, handle, nodeEl, nodeId, openEditor } from './helpers/graph';

async function wire(page: Page, from: string, fromPort: string, to: string, toPort: string) {
  await dragWire(page, handle(page, from, fromPort, 'source'), handle(page, to, toPort, 'target'));
}

const scopeCanvas = (page: Page, scope: string) => nodeEl(page, scope).getByTestId('scope-canvas');

async function expectFrequency(canvas: Locator, hz: number, tolerance = 2) {
  await expect
    .poll(async () => Number(await canvas.getAttribute('data-frequency')), {
      message: `scope shows ~${hz} Hz`,
    })
    .toBeGreaterThan(hz - tolerance);
  expect(Number(await canvas.getAttribute('data-frequency'))).toBeLessThan(hz + tolerance);
}

test.beforeEach(async ({ page }) => {
  await openEditor(page);
});

// Scopes are large; give multi-node scenarios a desktop-sized canvas.
test.use({ viewport: { width: 1600, height: 900 } });

test.describe('without live audio', () => {
  test.beforeEach(async ({ page }) => {
    // Start then pause audio: later clicks don't restart it, so scopes use the offline preview.
    await enableAudio(page);
    await page.getByTestId('ribbon-toggle-audio').click();
    await expect(page.getByTestId('status-audio')).toHaveText('Audio paused');
  });

  test('shows a static preview that follows parameter changes', async ({ page }) => {
    const op = await addNode(page, 'operator');
    const scope = await addNode(page, 'scope');
    const canvas = scopeCanvas(page, scope);
    await expect(canvas).toHaveAttribute('data-signal', 'false');

    await wire(page, op, 'out', scope, 'in1');
    await expect(canvas).toHaveAttribute('data-source', 'preview');
    await expect(canvas).toHaveAttribute('data-signal', 'true');
    await expect(nodeEl(page, scope).getByText('Preview')).toBeVisible();
    await expectFrequency(canvas, 440);

    await page.getByRole('slider', { name: 'Operator Ratio' }).focus();
    await page.keyboard.press('PageUp');
    const ratio = (await getGraph(page)).nodes.find((n) => n.id === op)!.params['ratio'] as number;
    await expectFrequency(canvas, 440 * ratio, 4);
    await expect(page.getByTestId('status-audio')).toHaveText('Audio paused');
  });

  test('switches to the live analysers when audio resumes', async ({ page }) => {
    const op = await addNode(page, 'operator');
    const scope = await addNode(page, 'scope');
    await wire(page, op, 'out', scope, 'in1');
    const canvas = scopeCanvas(page, scope);
    await expect(canvas).toHaveAttribute('data-source', 'preview');

    await page.getByTestId('enable-audio').click();
    await expect(canvas).toHaveAttribute('data-source', 'live');
    await expect(canvas).toHaveAttribute('data-signal', 'true');
  });
});

test.describe('with live audio', () => {
  test.beforeEach(async ({ page }) => {
    await enableAudio(page);
  });

  test('shows a live waveform without needing to reach the output', async ({ page }) => {
    const op = await addNode(page, 'operator');
    const scope = await addNode(page, 'scope');
    await wire(page, op, 'out', scope, 'in1');
    const canvas = scopeCanvas(page, scope);
    await expect(canvas).toHaveAttribute('data-source', 'live');
    await expect(canvas).toHaveAttribute('data-channels', '1');
    await expectFrequency(canvas, 440);
    await expectSilent(page);
  });

  test('overlays several inputs and passes each through to its output', async ({ page }) => {
    const a = await addNode(page, 'operator');
    const b = await addNode(page, 'operator');
    const scope = await addNode(page, 'scope');
    await page.getByRole('slider', { name: 'Operator Ratio' }).nth(1).focus();
    await page.keyboard.press('PageUp');

    await wire(page, a, 'out', scope, 'in1');
    await wire(page, b, 'out', scope, 'in3');
    await expect(scopeCanvas(page, scope)).toHaveAttribute('data-channels', '1,3');

    await wire(page, scope, 'out1', await nodeId(page, 'output'), 'in');
    await expectPeakNear(page, 440);
  });

  test('switches to spectrum view and shows when the signal goes away', async ({ page }) => {
    const op = await addNode(page, 'operator');
    const scope = await addNode(page, 'scope');
    await wire(page, op, 'out', scope, 'in1');
    const canvas = scopeCanvas(page, scope);

    await page.getByRole('combobox', { name: 'Scope / Spectrum View' }).selectOption('spectrum');
    await expect(canvas).toHaveAttribute('data-mode', 'spectrum');
    await expect(canvas).toHaveAttribute('data-signal', 'true');

    // Deselect first: edges of the selected scope are raised above other nodes.
    await page.locator('.react-flow__pane').click({ position: { x: 5, y: 5 } });
    await nodeEl(page, op).locator('.synth-node-header').click();
    await page.keyboard.press('Delete');
    await expect(canvas).toHaveAttribute('data-signal', 'false');
  });

  test('draws each channel in its own colour', async ({ page }) => {
    const a = await addNode(page, 'operator');
    const scope = await addNode(page, 'scope');
    await wire(page, a, 'out', scope, 'in2');
    const canvas = scopeCanvas(page, scope);
    await expect(canvas).toHaveAttribute('data-channels', '2');

    // Channel 2 is teal (--scope-2 #2ec4b6); channel 1's purple must be absent.
    const counts = await canvas.evaluate((el: HTMLCanvasElement) => {
      const data = el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data;
      const near = (i: number, r: number, g: number, b: number) =>
        Math.abs(data[i]! - r) < 24 &&
        Math.abs(data[i + 1]! - g) < 24 &&
        Math.abs(data[i + 2]! - b) < 24;
      let teal = 0;
      let purple = 0;
      for (let i = 0; i < data.length; i += 4) {
        if (near(i, 0x2e, 0xc4, 0xb6)) teal++;
        if (near(i, 0x7f, 0x6d, 0xf2)) purple++;
      }
      return { teal, purple };
    });
    expect(counts.teal).toBeGreaterThan(200);
    expect(counts.purple).toBe(0);
  });
});

test.describe('range and clipping', () => {
  test.beforeEach(async ({ page }) => {
    await enableAudio(page);
  });

  test('warns when a signal exceeds full scale, with an adjustable range', async ({ page }) => {
    // Level 1.0 plus a full-depth modulator into Level swings the gain 0..2 (peaks of ±2).
    const modulator = await addNode(page, 'operator');
    const carrier = await addNode(page, 'operator');
    const scope = await addNode(page, 'scope');
    await wire(page, modulator, 'out', carrier, 'level');
    await wire(page, carrier, 'out', scope, 'in1');
    const canvas = scopeCanvas(page, scope);

    await expect(canvas).toHaveAttribute('data-clipping', '1');
    await expect(nodeEl(page, scope).getByTestId('scope-clip')).toHaveText(/clip 1/i);
    await expect(canvas).toHaveAttribute('data-range', '1');

    await page.getByRole('combobox', { name: 'Scope / Spectrum Range' }).selectOption('2');
    await expect(canvas).toHaveAttribute('data-range', '2');
    await expect(nodeEl(page, scope).locator('.scope-range')).toHaveText('±2');

    // Level 0 leaves pure ring modulation (gain -1..1): back within full scale.
    await page.getByRole('slider', { name: 'Operator Level' }).nth(1).focus();
    await page.keyboard.press('Home');
    await expect(canvas).toHaveAttribute('data-clipping', '');
    await expect(nodeEl(page, scope).getByTestId('scope-clip')).toBeHidden();
    await expect(canvas).toHaveAttribute('data-signal', 'true');
  });
});

test('the scope display can be hidden and shown from the node header', async ({ page }) => {
  const scope = await addNode(page, 'scope');
  const node = nodeEl(page, scope);
  const fullHeight = (await node.boundingBox())!.height;

  await node.getByRole('button', { name: 'Hide scope display' }).click();
  await expect(scopeCanvas(page, scope)).toHaveCount(0);
  await expect(node.getByTestId('node-body-toggle')).toHaveAttribute('aria-expanded', 'false');
  expect((await node.boundingBox())!.height).toBeLessThan(fullHeight - 80);
  const saved = (await getGraph(page)).nodes.find((n) => n.id === scope);
  expect(saved?.data).toMatchObject({ bodyHidden: true });

  await node.getByRole('button', { name: 'Show scope display' }).click();
  await expect(scopeCanvas(page, scope)).toBeVisible();
});
