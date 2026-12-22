import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { enableAudio, expectAudible, expectSilent, spectrumDbAt } from './helpers/audio';
import { addNode, dragWire, getGraph, handle, nodeEl, nodeId, openEditor } from './helpers/graph';

test.use({ viewport: { width: 1600, height: 1000 } });

async function wire(page: Page, from: string, fromPort: string, to: string, toPort: string) {
  await dragWire(page, handle(page, from, fromPort, 'source'), handle(page, to, toPort, 'target'));
}

/** Keyboard → Arp → Voices; Voices pitch → Operator → VCA (gated by Voices gate) → Output. */
async function buildArpPatch(page: Page) {
  // With a Keyboard already in the patch, Voices doesn't bring (and wire) its own.
  const keys = await addNode(page, 'keyboard');
  const kb = await addNode(page, 'voices');
  const op = await addNode(page, 'operator');
  const vca = await addNode(page, 'gain');
  await wire(page, kb, 'pitch', op, 'pitch');
  await wire(page, op, 'out', vca, 'in');
  await wire(page, vca, 'out', await nodeId(page, 'output'), 'in');
  await wire(page, kb, 'gate', vca, 'gain');
  const arp = await addNode(page, 'arp');
  await wire(page, keys, 'notes', arp, 'in');
  await wire(page, arp, 'out', kb, 'notes');
  expect((await getGraph(page)).edges).toHaveLength(6);
  await nodeEl(page, vca).getByRole('slider', { name: 'Gain / VCA Gain' }).focus();
  await page.keyboard.press('Home');
  return arp;
}

const noteOn = (page: Page, note: number) => page.evaluate((n) => window.__fmTest!.noteOn(n), note);
const noteOff = (page: Page, note: number) =>
  page.evaluate((n) => window.__fmTest!.noteOff(n), note);

async function setOctaves(page: Page, octaves: number) {
  await page.getByRole('slider', { name: 'Arpeggiator Octaves' }).focus();
  await page.keyboard.press('Home');
  for (let i = 1; i < octaves; i++) await page.keyboard.press('ArrowUp');
}

test.beforeEach(async ({ page }) => {
  await openEditor(page);
});

test('the preview shows the pattern for a held C-E-G', async ({ page }) => {
  const arp = await addNode(page, 'arp');
  const preview = nodeEl(page, arp).getByTestId('arp-preview');
  await expect(preview).toHaveText('CEG → C4 E4 G4');

  await page.getByRole('combobox', { name: 'Arpeggiator Mode' }).selectOption('updown');
  await expect(preview).toHaveText('CEG → C4 E4 G4 E4');
  await setOctaves(page, 2);
  await expect(preview).toHaveText('CEG → C4 E4 G4 C5 E5 G5 E5 C5 G4 …');
  await page.getByRole('combobox', { name: 'Arpeggiator Mode' }).selectOption('chord');
  await expect(preview).toHaveText('CEG → C4+E4+G4+C5+E5+G5');
});

test('holding one key plays it across octaves, and stops on release', async ({ page }) => {
  await enableAudio(page);
  await buildArpPatch(page);
  await setOctaves(page, 2);

  await noteOn(page, 60);
  // Both octaves sound in turn while the key is held.
  await expect.poll(() => spectrumDbAt(page, 261.63)).toBeGreaterThan(-40);
  await expect.poll(() => spectrumDbAt(page, 523.25)).toBeGreaterThan(-40);

  await noteOff(page, 60);
  await expectSilent(page);
});

test('Latch keeps the pattern going after the keys are released', async ({ page }) => {
  await enableAudio(page);
  await buildArpPatch(page);
  const latch = page.getByRole('checkbox', { name: 'Arpeggiator Latch' });
  await latch.check();

  await noteOn(page, 60);
  await noteOff(page, 60);
  await page.waitForTimeout(400);
  await expectAudible(page);

  await latch.uncheck();
  await expectSilent(page);
});
