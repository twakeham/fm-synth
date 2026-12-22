import { readFile } from 'node:fs/promises';
import type { Page } from '@playwright/test';
import { expect, test } from './fixtures';
import { enableAudio, expectPeakNear } from './helpers/audio';
import { addNode, getGraph, openEditor } from './helpers/graph';

const tabs = (page: Page) => page.getByTestId('workspace-tab');
const activeTab = (page: Page) => page.locator('.workspace-tab.is-active');
const status = (page: Page) => page.getByTestId('patch-status');

async function rename(page: Page, name: string) {
  await page.getByTestId('patch-name').click();
  await page.getByTestId('patch-name-input').fill(name);
  await page.keyboard.press('Enter');
  await expect(page.getByTestId('patch-name')).toHaveText(name);
}

async function saveAs(page: Page, name: string) {
  await page.getByTestId('toolbar-save-as').click();
  await page.getByTestId('prompt-input').fill(name);
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(status(page)).toHaveText('Saved');
}

async function openDialogItems(page: Page) {
  await page.getByTestId('toolbar-open').click();
  await expect(page.getByTestId('open-patch-dialog')).toBeVisible();
  return page.getByTestId('open-patch-item');
}

test.beforeEach(async ({ page }) => {
  await openEditor(page);
});

test('the active tab joins the patch toolbar', async ({ page }) => {
  const tab = (await activeTab(page).boundingBox())!;
  const toolbar = (await page.getByTestId('patch-toolbar').boundingBox())!;
  expect(Math.abs(tab.y + tab.height - toolbar.y)).toBeLessThanOrEqual(1);
  const background = (selector: string) =>
    page
      .locator(selector)
      .first()
      .evaluate((el) => getComputedStyle(el).backgroundColor);
  expect(await background('.workspace-tab.is-active')).toBe(
    await background('[data-testid="patch-toolbar"]'),
  );
});

test('edits mark the patch unsaved until it is saved; renaming counts as an edit', async ({
  page,
}) => {
  await expect(status(page)).toHaveText('Not saved');
  await addNode(page, 'operator');
  await expect(status(page)).toHaveText('Unsaved changes');
  await expect(activeTab(page).getByTestId('tab-dirty')).toBeVisible();

  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved');
  await expect(activeTab(page).getByTestId('tab-dirty')).toHaveCount(0);
  await expect(page.getByTestId('notice').last()).toHaveText('Saved “Untitled patch”');

  await rename(page, 'Bell');
  await expect(activeTab(page)).toContainText('Bell');
  await expect(status(page)).toHaveText('Unsaved changes');
  await page.getByTestId('toolbar-save').click();
  await expect(status(page)).toHaveText('Saved');
});

test('Open lists saved patches, switches to open ones, reopens closed ones, and deletes', async ({
  page,
}) => {
  await addNode(page, 'operator');
  await rename(page, 'Bell');
  await page.keyboard.press('Control+s');
  await expect(status(page)).toHaveText('Saved');

  await page.getByTestId('toolbar-new').click();
  await expect(tabs(page)).toHaveCount(2);
  let items = await openDialogItems(page);
  await expect(items).toHaveCount(1);
  await expect(items.first()).toContainText('Bell');
  await expect(items.first()).toContainText('Open');
  await items.first().click();
  await expect(tabs(page)).toHaveCount(2);
  await expect(activeTab(page)).toContainText('Bell');

  await activeTab(page).getByRole('button', { name: 'Close Bell' }).click();
  await expect(tabs(page)).toHaveCount(1);
  await openDialogItems(page);
  await page.getByTestId('open-patch-input').fill('bel');
  await page.keyboard.press('Enter');
  await expect(activeTab(page)).toContainText('Bell');
  await expect(status(page)).toHaveText('Saved');
  expect((await getGraph(page)).nodes.map((n) => n.type).sort()).toEqual(['operator', 'output']);

  items = await openDialogItems(page);
  await items.first().getByRole('button', { name: 'Delete Bell' }).click();
  await items.first().getByRole('button', { name: 'Confirm delete Bell' }).click();
  await expect(page.getByTestId('open-patch-dialog')).toContainText('No saved patches yet');
  await page.keyboard.press('Escape');
  await expect(status(page)).toHaveText('Not saved');
});

test('Save As saves a copy under a new name and switches to it', async ({ page }) => {
  await rename(page, 'Bell');
  await page.keyboard.press('Control+s');
  await addNode(page, 'gain');
  await saveAs(page, 'Bell (bright)');
  await expect(activeTab(page)).toContainText('Bell (bright)');
  const items = await openDialogItems(page);
  await expect(items).toHaveCount(2);
});

test('export then import gives the same patch in a new tab; bad files are reported', async ({
  page,
}) => {
  await addNode(page, 'operator');
  await rename(page, 'Shared Bell');
  const exported = page.waitForEvent('download');
  await page.getByTestId('toolbar-export').click();
  const download = await exported;
  expect(download.suggestedFilename()).toBe('Shared-Bell.fmpatch.json');
  const path = await download.path();
  const file = JSON.parse(await readFile(path, 'utf8'));
  expect(file).toMatchObject({ schemaVersion: 2, name: 'Shared Bell' });
  const original = await getGraph(page);

  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('toolbar-import').click();
  await (await chooser).setFiles(path);
  await expect(tabs(page)).toHaveCount(2);
  await expect(activeTab(page)).toContainText('Shared Bell');
  expect(await getGraph(page)).toEqual(original);

  const badChooser = page.waitForEvent('filechooser');
  await page.getByTestId('toolbar-import').click();
  await (
    await badChooser
  ).setFiles({
    name: 'notes.json',
    mimeType: 'application/json',
    buffer: Buffer.from('{"hello": "world"}'),
  });
  await expect(page.getByTestId('notice').last()).toContainText(
    'Couldn’t import notes.json: This isn’t an FM Synth patch.',
  );
  await expect(tabs(page)).toHaveCount(2);
});

test('Duplicate opens an unsaved copy in a new tab', async ({ page }) => {
  await addNode(page, 'operator');
  const original = await getGraph(page);
  await page.getByTestId('toolbar-duplicate').click();
  await expect(tabs(page)).toHaveCount(2);
  await expect(activeTab(page)).toContainText('Untitled patch copy');
  await expect(status(page)).toHaveText('Not saved');
  expect(await getGraph(page)).toEqual(original);
});

test('open tabs and unsaved edits come back after a reload', async ({ page }) => {
  await addNode(page, 'operator');
  await rename(page, 'Work in progress');
  await page.getByTestId('toolbar-new').click();
  await tabs(page).first().getByRole('tab').click();
  const graph = await getGraph(page);
  // The session is written shortly after the last change.
  await page.waitForTimeout(1000);

  await page.reload();
  await expect(tabs(page)).toHaveCount(2);
  await expect(activeTab(page)).toContainText('Work in progress');
  await expect(status(page)).toHaveText('Unsaved changes');
  expect(await getGraph(page)).toEqual(graph);
});

test('an older patch file (Keyboard as the voice node) is upgraded and still plays', async ({
  page,
}) => {
  await enableAudio(page);
  const position = { x: 100, y: 100 };
  const v1 = {
    schemaVersion: 1,
    id: 'patch-old',
    name: 'Old organ',
    settings: { voices: 8 },
    meta: { created: '2026-01-01T00:00:00.000Z', modified: '2026-01-01T00:00:00.000Z' },
    graph: {
      nodes: [
        { id: 'kb', type: 'keyboard', position, params: { voices: 8, transpose: 0 } },
        { id: 'op', type: 'operator', position: { x: 400, y: 100 }, params: {} },
        { id: 'out', type: 'output', position: { x: 700, y: 100 }, params: { volume: 0.8 } },
      ],
      edges: [
        { id: 'e1', source: { node: 'kb', port: 'pitch' }, target: { node: 'op', port: 'pitch' } },
        { id: 'e2', source: { node: 'op', port: 'out' }, target: { node: 'out', port: 'in' } },
      ],
    },
  };
  const chooser = page.waitForEvent('filechooser');
  await page.getByTestId('toolbar-import').click();
  await (
    await chooser
  ).setFiles({
    name: 'old.fmpatch.json',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(v1)),
  });
  await expect(activeTab(page)).toContainText('Old organ');
  const types = (await getGraph(page)).nodes.map((n) => n.type).sort();
  expect(types).toEqual(['keyboard', 'operator', 'output', 'voices']);

  await page.evaluate(() => window.__fmTest!.noteOn(69));
  await expectPeakNear(page, 440);
  await page.evaluate(() => window.__fmTest!.noteOff(69));
});

test('closing a tab with unsaved changes asks first', async ({ page }) => {
  await addNode(page, 'operator');
  await page.getByTestId('toolbar-new').click();
  await tabs(page).first().getByRole('button', { name: 'Close Untitled patch' }).click();
  const confirm = page.getByTestId('confirm-dialog');
  await expect(confirm).toContainText('“Untitled patch” has unsaved changes');

  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(tabs(page)).toHaveCount(2);

  await tabs(page).first().getByRole('button', { name: 'Close Untitled patch' }).click();
  await confirm.getByRole('button', { name: 'Close without saving' }).click();
  await expect(tabs(page)).toHaveCount(1);
});
