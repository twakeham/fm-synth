import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { enableAudio, expectSilent, spectrumDbAt } from './helpers/audio';
import { addNode, dragWire, getGraph, handle, nodeEl, nodeId, openEditor } from './helpers/graph';

test.use({ viewport: { width: 1600, height: 1000 } });

async function wire(page: Page, from: string, fromPort: string, to: string, toPort: string) {
  await dragWire(page, handle(page, from, fromPort, 'source'), handle(page, to, toPort, 'target'));
}

/** Keyboard → Chord → Voices; Voices pitch → Operator → VCA (gated by Voices gate) → Output. */
async function buildChordPatch(page: Page) {
  // With a Keyboard already in the patch, Voices doesn't bring (and wire) its own.
  const keys = await addNode(page, 'keyboard');
  const kb = await addNode(page, 'voices');
  const op = await addNode(page, 'operator');
  const vca = await addNode(page, 'gain');
  await wire(page, kb, 'pitch', op, 'pitch');
  await wire(page, op, 'out', vca, 'in');
  await wire(page, vca, 'out', await nodeId(page, 'output'), 'in');
  await wire(page, kb, 'gate', vca, 'gain');
  const chord = await addNode(page, 'chord');
  await wire(page, keys, 'notes', chord, 'in');
  await wire(page, chord, 'out', kb, 'notes');
  expect((await getGraph(page)).edges).toHaveLength(6);
  await nodeEl(page, vca).getByRole('slider', { name: 'Gain / VCA Gain' }).focus();
  await page.keyboard.press('Home');
  return { kb, chord };
}

const play = (page: Page, kind: 'noteOn' | 'noteOff', note: number) =>
  page.evaluate(([k, n]) => window.__fmTest![k as 'noteOn'](n as number), [kind, note] as const);

test.beforeEach(async ({ page }) => {
  await openEditor(page);
});

test('the preview shows the notes the Chord node plays for C4', async ({ page }) => {
  const chord = await addNode(page, 'chord');
  const preview = nodeEl(page, chord).getByTestId('chord-preview');
  await expect(preview).toHaveText('C4 → C4 E4 G4');

  await page.getByRole('combobox', { name: 'Chord Shape' }).selectOption('minor');
  await expect(preview).toHaveText('C4 → C4 D#4 G4');
  await page.getByRole('slider', { name: 'Chord Inversion' }).focus();
  await page.keyboard.press('ArrowUp');
  await expect(preview).toHaveText('C4 → D#4 G4 C5');
  await page.getByRole('combobox', { name: 'Chord Voicing' }).selectOption('open');
  await expect(preview).toHaveText('C4 → D#4 C5 G5');
});

test('a key played through Chord → Keyboard sounds the whole chord', async ({ page }) => {
  await enableAudio(page);
  await buildChordPatch(page);
  const voices = page.getByTestId('status-voices');

  await play(page, 'noteOn', 60);
  await expect(voices).toHaveText('Voices 3/8');
  for (const hz of [261.63, 329.63, 392]) {
    await expect.poll(() => spectrumDbAt(page, hz)).toBeGreaterThan(-40);
  }

  // Changing the shape while the key is held still releases the notes it started.
  await page.getByRole('combobox', { name: 'Chord Shape' }).selectOption('7');
  await play(page, 'noteOff', 60);
  await expect(voices).toHaveText('Voices 0/8');
  await expectSilent(page);

  await play(page, 'noteOn', 60);
  await expect(voices).toHaveText('Voices 4/8');
  await play(page, 'noteOff', 60);
});

test('a Notes input takes one connection', async ({ page }) => {
  const { kb } = await buildChordPatch(page);
  const second = await addNode(page, 'chord');
  // Deselect first: the selected chord's wires are raised above other sockets.
  await page.locator('.react-flow__pane').click({ position: { x: 5, y: 5 } });
  await dragWire(page, handle(page, second, 'out', 'source'), handle(page, kb, 'notes', 'target'), {
    release: false,
  });
  await expect(page.getByTestId('connection-error')).toHaveText(
    /^Notes inputs take one connection/,
  );
  await page.mouse.up();
  expect((await getGraph(page)).edges).toHaveLength(6);
});
