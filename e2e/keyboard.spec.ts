import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import {
  enableAudio,
  expectAudible,
  expectPeakNear,
  expectSilent,
  getLevel,
  spectrumDbAt,
} from './helpers/audio';
import { addNode, dragWire, getGraph, handle, nodeEl, nodeId, openEditor } from './helpers/graph';
import { runCommand } from './helpers/shell';

// Tall enough for a keyboard patch with an envelope above the open piano panel.
test.use({ viewport: { width: 1600, height: 1000 } });

async function wire(page: Page, from: string, fromPort: string, to: string, toPort: string) {
  await dragWire(page, handle(page, from, fromPort, 'source'), handle(page, to, toPort, 'target'));
}

/**
 * Keyboard → Voices; Voices pitch → Operator → VCA (Gain 0) → Output, with
 * `control` driving the VCA (`envelope`: Voices gate → ADSR → VCA). Adding
 * Voices brings its Keyboard, already wired.
 */
async function buildPlayablePatch(page: Page, control: 'gate' | 'velocity' | 'envelope' = 'gate') {
  const kb = await addNode(page, 'voices');
  const op = await addNode(page, 'operator');
  const vca = await addNode(page, 'gain');
  await wire(page, kb, 'pitch', op, 'pitch');
  await wire(page, op, 'out', vca, 'in');
  // Wire the output before adding the (tall) envelope, which may land over its socket.
  await wire(page, vca, 'out', await nodeId(page, 'output'), 'in');
  if (control === 'envelope') {
    const env = await addNode(page, 'envelope');
    await wire(page, kb, 'gate', env, 'gate');
    await wire(page, env, 'out', vca, 'gain');
  } else {
    await wire(page, kb, control, vca, 'gain');
  }
  // A drag that misses its socket fails silently; catch it here rather than as silence later.
  expect((await getGraph(page)).edges).toHaveLength(control === 'envelope' ? 6 : 5);
  await nodeEl(page, vca).getByRole('slider', { name: 'Gain / VCA Gain' }).focus();
  await page.keyboard.press('Home');
}

/** Presses a piano key at a fraction of its height (0 = top) and keeps the mouse down. */
async function pressKey(page: Page, note: number, heightFraction = 0.8) {
  const box = (await page.getByTestId(`piano-key-${note}`).boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height * heightFraction);
  await page.mouse.down();
}

/** Sets the Voices node's Voices knob (1–16) with the keyboard. */
async function setVoices(page: Page, voices: number) {
  const knob = page.getByRole('slider', { name: 'Voices Voices' });
  await knob.focus();
  await page.keyboard.press('Home');
  for (let i = 1; i < voices; i++) await page.keyboard.press('ArrowUp');
  await expect(knob).toHaveAttribute('aria-valuenow', String(voices));
}

const notesOn = (page: Page, notes: number[]) =>
  page.evaluate((ns) => ns.forEach((n) => window.__fmTest!.noteOn(n)), notes);
const notesOff = (page: Page, notes: number[]) =>
  page.evaluate((ns) => ns.forEach((n) => window.__fmTest!.noteOff(n)), notes);

test.beforeEach(async ({ page }) => {
  await openEditor(page);
  await enableAudio(page);
  await page.getByTestId('bottom-tab-keyboard').click();
});

test('playing the on-screen piano sounds the note, glides, and stops on release', async ({
  page,
}) => {
  await buildPlayablePatch(page);
  await expectSilent(page);

  await pressKey(page, 60);
  await expectPeakNear(page, 261.63);
  await expect(page.getByTestId('piano-key-60')).toHaveAttribute('aria-pressed', 'true');

  const d4 = (await page.getByTestId('piano-key-62').boundingBox())!;
  await page.mouse.move(d4.x + d4.width / 2, d4.y + d4.height * 0.8, { steps: 5 });
  await expectPeakNear(page, 293.66);
  await expect(page.getByTestId('piano-key-60')).toHaveAttribute('aria-pressed', 'false');

  await page.mouse.up();
  await expectSilent(page);
  await expect(page.getByTestId('piano-key-62')).toHaveAttribute('aria-pressed', 'false');
});

test('octave shift moves the keyboard range', async ({ page }) => {
  await buildPlayablePatch(page);
  await expect(page.getByTestId('piano-range')).toHaveText('C3–C7');
  await page.getByTestId('octave-up').click();
  await expect(page.getByTestId('piano-range')).toHaveText('C4–C8');
  await pressKey(page, 84);
  await expectPeakNear(page, 1046.5, 4);
  await page.mouse.up();
});

test('velocity follows where the key is struck', async ({ page }) => {
  await buildPlayablePatch(page, 'velocity');
  const levelWhilePressed = async (fraction: number) => {
    await pressKey(page, 60, fraction);
    await expectPeakNear(page, 261.63);
    const level = (await getLevel(page))!.peakDb;
    await page.mouse.up();
    return level;
  };
  const soft = await levelWhilePressed(0.05);
  const loud = await levelWhilePressed(0.95);
  expect(loud - soft).toBeGreaterThan(6);
});

test('the panic command releases stuck notes', async ({ page }) => {
  await buildPlayablePatch(page);
  await page.evaluate(() => window.__fmTest!.noteOn(69));
  await expectPeakNear(page, 440);
  await runCommand(page, 'all notes off');
  await expectSilent(page);
  await expect(page.getByTestId('piano-key-69')).toHaveAttribute('aria-pressed', 'false');
});

test('an ADSR envelope holds the note at its sustain level and releases it', async ({ page }) => {
  await buildPlayablePatch(page, 'envelope');
  await expectSilent(page);

  await pressKey(page, 60);
  await expectPeakNear(page, 261.63);
  // Sustain 0.7 × Output volume 0.8 ≈ −5.0 dB (once the attack peak has left the analyser window).
  const sustainDb = 20 * Math.log10(0.7 * 0.8);
  await expect
    .poll(async () => Math.abs((await getLevel(page))!.peakDb - sustainDb))
    .toBeLessThan(0.5);

  await page.mouse.up();
  await expectSilent(page);
});

test('Voices Trig into ADSR Retrig re-attacks legato notes', async ({ page }) => {
  await buildPlayablePatch(page, 'envelope');
  // Mono: legato notes share one voice and envelope (in poly every note gets a fresh voice).
  await setVoices(page, 1);
  const env = await nodeId(page, 'envelope');
  // Deselect first: the selected envelope's wires are raised above the Voices node's sockets.
  await page.locator('.react-flow__pane').click({ position: { x: 5, y: 5 } });
  await wire(page, await nodeId(page, 'voices'), 'trigger', env, 'retrigger');
  expect((await getGraph(page)).edges).toHaveLength(7);
  // Zero sustain: a held note dies away, so only a re-attack can be heard. A
  // longer decay (~1.3 s) keeps each attack audible long enough to poll reliably.
  await page.getByRole('slider', { name: 'ADSR Envelope Sustain' }).focus();
  await page.keyboard.press('Home');
  await page.getByRole('slider', { name: 'ADSR Envelope Decay' }).focus();
  await page.keyboard.press('PageUp');
  await page.keyboard.press('PageUp');

  await page.evaluate(() => window.__fmTest!.noteOn(60));
  await expectAudible(page);
  await expectSilent(page);
  // Legato: C is still held, so the gate stays high; only Trig restarts the envelope.
  await page.evaluate(() => window.__fmTest!.noteOn(64));
  await expectAudible(page);
  await page.evaluate(() => {
    window.__fmTest!.noteOff(64);
    window.__fmTest!.noteOff(60);
  });
});

test('plays chords with a voice per note, shown in the status bar', async ({ page }) => {
  await buildPlayablePatch(page);
  const voices = page.getByTestId('status-voices');
  await expect(voices).toHaveText('Voices 0/8');

  await notesOn(page, [60, 64, 67]);
  await expect(voices).toHaveText('Voices 3/8');
  for (const hz of [261.63, 329.63, 392]) {
    await expect.poll(() => spectrumDbAt(page, hz)).toBeGreaterThan(-40);
  }

  await notesOff(page, [60, 64, 67]);
  await expect(voices).toHaveText('Voices 0/8');
  await expectSilent(page);
});

test('the Voices knob limits polyphony; extra notes steal the oldest', async ({ page }) => {
  await buildPlayablePatch(page);
  await setVoices(page, 2);
  await expect(page.getByTestId('status-voices')).toHaveText('Voices 0/2');

  await notesOn(page, [60, 64, 67]);
  await expect(page.getByTestId('status-voices')).toHaveText('Voices 2/2');
  await expect.poll(() => spectrumDbAt(page, 392)).toBeGreaterThan(-40);
  const e4 = await spectrumDbAt(page, 329.63);
  expect(e4).toBeGreaterThan(-40);
  // C4 was stolen by G4.
  await expect.poll(() => spectrumDbAt(page, 261.63)).toBeLessThan(e4 - 30);
  await notesOff(page, [60, 64, 67]);
});

test('voices with an envelope stay active through the release, then free up', async ({ page }) => {
  await buildPlayablePatch(page, 'envelope');
  await notesOn(page, [60, 64]);
  await expect(page.getByTestId('status-voices')).toHaveText('Voices 2/8');
  await notesOff(page, [60, 64]);
  // Default release 0.5 s: still ringing just after note-off, free once silent.
  expect((await page.evaluate(() => window.__fmTest!.getVoices())).active).toBe(2);
  await expect(page.getByTestId('status-voices')).toHaveText('Voices 0/8');
});

test('adding Voices brings a Keyboard wired into it', async ({ page }) => {
  const voices = await addNode(page, 'voices');
  const keyboard = await nodeId(page, 'keyboard');
  expect((await getGraph(page)).edges).toEqual([
    expect.objectContaining({
      source: { node: keyboard, port: 'notes' },
      target: { node: voices, port: 'notes' },
    }),
  ]);
  await expect(page.getByTestId('palette-item-keyboard')).toBeDisabled();
  await expect(page.getByTestId('palette-item-voices')).toBeDisabled();
});

test('a gate can be watched on a scope', async ({ page }) => {
  const kb = await addNode(page, 'voices');
  const scope = await addNode(page, 'scope');
  await wire(page, kb, 'gate', scope, 'in1');
  expect((await getGraph(page)).edges).toHaveLength(2);
  const canvas = nodeEl(page, scope).getByTestId('scope-canvas');
  await expect(canvas).toHaveAttribute('data-signal', 'false');

  await pressKey(page, 60);
  await expect(canvas).toHaveAttribute('data-channels', '1');
  await page.mouse.up();
  await expect(canvas).toHaveAttribute('data-signal', 'false');
});
