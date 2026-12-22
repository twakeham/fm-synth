import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { enableAudio, expectSilent, getLevel, spectrumDbAt } from './helpers/audio';
import { addNode, dragWire, getGraph, handle, nodeEl, nodeId, openEditor } from './helpers/graph';

test.use({ viewport: { width: 1600, height: 1000 } });

interface Effect {
  id: string;
  type: string;
  params: Record<string, string | number>;
}

/** Keyboard → Voices → Operator → VCA (gated envelope) → effects… → Output, as a patch file. */
function voicePatch(name: string, effects: Effect[]) {
  const node = (id: string, type: string, params: Record<string, unknown> = {}, x = 0) => ({
    id,
    type,
    position: { x, y: 0 },
    params,
  });
  const edge = (from: string, to: string, amount?: number) => {
    const [sn, sp] = from.split('.');
    const [tn, tp] = to.split('.');
    return {
      id: `${from}-${to}`,
      source: { node: sn, port: sp },
      target: { node: tn, port: tp },
      ...(amount === undefined ? {} : { amount }),
    };
  };
  const chain = ['vca', ...effects.map((e) => e.id), 'out'];
  const now = new Date().toISOString();
  return {
    schemaVersion: 2,
    id: `e2e-${name}`,
    name,
    settings: { voices: 4 },
    meta: { created: now, modified: now, tags: [] },
    graph: {
      nodes: [
        node('keys', 'keyboard'),
        node('voices', 'voices', { voices: 4 }, 250),
        node('op', 'operator', {}, 500),
        node('env', 'envelope', { attack: 0.002, decay: 0.1, sustain: 1, release: 0.05 }, 500),
        node('vca', 'gain', { gain: 0 }, 750),
        ...effects.map((e, i) => node(e.id, e.type, e.params, 1000 + 250 * i)),
        node('out', 'output', { volume: 0.8 }, 1000 + 250 * effects.length),
      ],
      edges: [
        edge('keys.notes', 'voices.notes'),
        edge('voices.pitch', 'op.pitch'),
        edge('voices.gate', 'env.gate'),
        edge('env.out', 'vca.gain', 1),
        edge('op.out', 'vca.in'),
        ...chain.slice(1).map((id, i) => edge(`${chain[i]}.out`, `${id}.in`)),
      ],
    },
  };
}

async function importPatch(page: Page, patch: ReturnType<typeof voicePatch>) {
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('toolbar-import').click();
  await (
    await chooser
  ).setFiles({
    name: `${patch.name}.fmpatch.json`,
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(patch)),
  });
  await expect.poll(async () => (await getGraph(page)).nodes.length).toBe(patch.graph.nodes.length);
}

const peakDb = async (page: Page) => (await getLevel(page))?.peakDb ?? -Infinity;

/** Plays A4 for `ms`, releases it, and waits until the voice's envelope has finished. */
async function playAndRelease(page: Page, ms = 300) {
  await page.evaluate(() => window.__fmTest!.noteOn(69));
  await expect.poll(() => peakDb(page)).toBeGreaterThan(-20);
  await page.waitForTimeout(ms);
  await page.evaluate(() => window.__fmTest!.noteOff(69));
  await expect.poll(() => page.evaluate(() => window.__fmTest!.getVoices().active)).toBe(0);
}

test.beforeEach(async ({ page }) => {
  await openEditor(page);
  await enableAudio(page);
});

test('Delay echoes on after the note is released; Mix 0 removes the echoes', async ({ page }) => {
  await importPatch(
    page,
    voicePatch('Echo', [
      { id: 'delay', type: 'delay', params: { time: 0.4, feedback: 0.7, mix: 0.5 } },
    ]),
  );
  await playAndRelease(page);
  // The voice is silent and free, but the shared Delay keeps repeating it.
  await expect.poll(() => peakDb(page), { timeout: 3000 }).toBeGreaterThan(-40);

  const mix = nodeEl(page, 'delay').getByRole('slider', { name: 'Delay Mix' });
  await mix.focus();
  await page.keyboard.press('Home');
  await expectSilent(page);
});

test('Reverb rings on after the note is released', async ({ page }) => {
  await importPatch(
    page,
    voicePatch('Hall', [{ id: 'reverb', type: 'reverb', params: { decay: 4, mix: 0.6 } }]),
  );
  await playAndRelease(page);
  // Sampled a moment after the voice ended: still the reverb's tail.
  await page.waitForTimeout(200);
  expect(await peakDb(page)).toBeGreaterThan(-50);
  await expectSilent(page);
});

test('Distortion adds harmonics as Drive rises', async ({ page }) => {
  const op = await addNode(page, 'operator');
  const distortion = await addNode(page, 'distortion');
  await nodeEl(page, distortion)
    .getByRole('combobox', { name: 'Distortion Curve' })
    .selectOption('hard');
  const drive = nodeEl(page, distortion).getByRole('slider', { name: 'Distortion Drive' });
  await drive.focus();
  await page.keyboard.press('Home');

  await page.locator('.react-flow__pane').click({ position: { x: 5, y: 5 } });
  await dragWire(page, handle(page, op, 'out', 'source'), handle(page, distortion, 'in', 'target'));
  await dragWire(
    page,
    handle(page, distortion, 'out', 'source'),
    handle(page, await nodeId(page, 'output'), 'in', 'target'),
  );
  await expect.poll(() => getGraph(page).then((g) => g.edges.length)).toBe(2);
  // Hard clip at Drive 1 passes a unit sine untouched.
  await expect.poll(() => spectrumDbAt(page, 440)).toBeGreaterThan(-20);
  expect(await spectrumDbAt(page, 1320)).toBeLessThan(-50);

  await drive.focus();
  await page.keyboard.press('End');
  // Drive 100: nearly a square wave, whose 3rd harmonic is a third of the fundamental.
  await expect.poll(() => spectrumDbAt(page, 1320)).toBeGreaterThan(-30);
});
