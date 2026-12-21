import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { enableAudio, expectPeakNear, expectSilent } from './helpers/audio';
import { addNode, dragWire, getGraph, handle, nodeEl, nodeId, openEditor } from './helpers/graph';

async function wire(page: Page, from: string, to: string) {
  await dragWire(page, handle(page, from, 'out', 'source'), handle(page, to, 'in', 'target'));
}

test.beforeEach(async ({ page }) => {
  await openEditor(page);
  await enableAudio(page);
});

test('a scope shows a live waveform without needing to reach the output', async ({ page }) => {
  const op = await addNode(page, 'operator');
  const scope = await addNode(page, 'scope');
  const canvas = nodeEl(page, scope).getByTestId('scope-canvas');
  await expect(canvas).toHaveAttribute('data-signal', 'false');

  await wire(page, op, scope);
  await expect(canvas).toHaveAttribute('data-signal', 'true');
  await expect(canvas).toHaveAttribute('data-mode', 'scope');
  await expectSilent(page);
});

test('a scope passes audio through to the output', async ({ page }) => {
  const op = await addNode(page, 'operator');
  const scope = await addNode(page, 'scope');
  await wire(page, op, scope);
  await wire(page, scope, await nodeId(page, 'output'));
  await expectPeakNear(page, 440);
});

test('switches to spectrum view and shows when the signal goes away', async ({ page }) => {
  const op = await addNode(page, 'operator');
  const scope = await addNode(page, 'scope');
  await wire(page, op, scope);
  const canvas = nodeEl(page, scope).getByTestId('scope-canvas');

  await page.getByRole('combobox', { name: 'Scope / Spectrum View' }).selectOption('spectrum');
  await expect(canvas).toHaveAttribute('data-mode', 'spectrum');
  await expect(canvas).toHaveAttribute('data-signal', 'true');

  const [edge] = (await getGraph(page)).edges;
  await page.getByTestId(`rf__edge-${edge!.id}`).locator('.react-flow__edge-interaction').click();
  await page.keyboard.press('Delete');
  await expect(canvas).toHaveAttribute('data-signal', 'false');
});

test('draws the trace onto the canvas', async ({ page }) => {
  const op = await addNode(page, 'operator');
  const scope = await addNode(page, 'scope');
  await wire(page, op, scope);
  const canvas = nodeEl(page, scope).getByTestId('scope-canvas');
  await expect(canvas).toHaveAttribute('data-signal', 'true');

  // Count pixels in the trace colour (--port-audio #7f6df2) to prove something was drawn.
  const tracePixels = await canvas.evaluate((el: HTMLCanvasElement) => {
    const data = el.getContext('2d')!.getImageData(0, 0, el.width, el.height).data;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (
        Math.abs(data[i]! - 0x7f) < 24 &&
        Math.abs(data[i + 1]! - 0x6d) < 24 &&
        Math.abs(data[i + 2]! - 0xf2) < 24
      ) {
        count++;
      }
    }
    return count;
  });
  expect(tracePixels).toBeGreaterThan(200);
});
