import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { serializePatch } from '@/persistence/schema';
import { PatchLibrary } from '@/persistence/library';
import { useDialogStore } from '@/state/dialogStore';
import { useNoticeStore } from '@/state/noticeStore';
import { selectDirty } from '@/state/patchStore';
import { getActivePatchStore, getPatchStore } from '@/state/patchStores';
import { createInitialWorkspace, useWorkspaceStore } from '@/state/workspaceStore';
import {
  closePatchTab,
  deleteFromLibrary,
  duplicatePatch,
  importPatchFile,
  openFromLibrary,
  savePatch,
  savePatchAs,
} from './patchActions';

let library: PatchLibrary;
let n = 0;

beforeEach(() => {
  library = new PatchLibrary(`actions-test-${n++}`);
  useWorkspaceStore.setState(createInitialWorkspace());
  useNoticeStore.setState({ notices: [] });
  useDialogStore.setState({ dialog: null });
});
afterEach(() => library.close());

const active = () => getActivePatchStore()!;
const tabCount = () => useWorkspaceStore.getState().tabs.length;
const lastNotice = () => useNoticeStore.getState().notices.at(-1);

/** Answers the open prompt or confirm dialog. */
function answer(value: string | boolean | null) {
  const dialog = useDialogStore.getState().dialog;
  if (dialog?.kind === 'prompt') dialog.resolve(value as string | null);
  else if (dialog?.kind === 'confirm') dialog.resolve(Boolean(value));
  else throw new Error('no dialog is open');
}

describe('patch actions', () => {
  it('Save writes the patch to the library and marks it saved; saving again updates it', async () => {
    const store = active();
    store.getState().addNode('operator', { x: 0, y: 0 });
    expect(await savePatch(store, library)).toBe(true);
    expect(selectDirty(store.getState())).toBe(false);
    expect(store.getState().inLibrary).toBe(true);
    expect(lastNotice()?.message).toBe('Saved “Untitled patch”');

    store.getState().rename('Bell');
    await savePatch(store, library);
    expect(await library.list()).toEqual([expect.objectContaining({ name: 'Bell' })]);
  });

  it('Save As stores a copy under a new name and switches the tab to it', async () => {
    const store = active();
    await savePatch(store, library);
    const originalId = store.getState().doc.id;
    store.getState().addNode('gain', { x: 0, y: 0 });

    const saving = savePatchAs(store, library);
    expect(useDialogStore.getState().dialog).toMatchObject({
      kind: 'prompt',
      value: 'Untitled patch',
    });
    answer('Bell copy');
    expect(await saving).toBe(true);

    expect(store.getState().doc.name).toBe('Bell copy');
    expect(store.getState().doc.id).not.toBe(originalId);
    expect(selectDirty(store.getState())).toBe(false);
    const saved = await library.list();
    expect(saved.map((p) => p.name).sort()).toEqual(['Bell copy', 'Untitled patch']);
    // The original keeps its last saved contents (no Gain).
    expect((await library.get(originalId))!.graph.nodes.map((node) => node.type)).toEqual([
      'output',
    ]);
  });

  it('Save As does nothing when cancelled', async () => {
    const saving = savePatchAs(active(), library);
    answer(null);
    expect(await saving).toBe(false);
    expect(await library.list()).toEqual([]);
  });

  it('opens library patches in a new tab, or switches to the tab already showing one', async () => {
    const store = active();
    store.getState().rename('Bell');
    await savePatch(store, library);
    const id = store.getState().doc.id;

    useWorkspaceStore.getState().newTab();
    await openFromLibrary(id, library);
    expect(tabCount()).toBe(2);
    expect(active()).toBe(store);

    useWorkspaceStore.getState().closeTab(useWorkspaceStore.getState().tabs[0]!.id);
    await openFromLibrary(id, library);
    expect(tabCount()).toBe(2);
    expect(active().getState()).toMatchObject({ doc: { name: 'Bell' }, inLibrary: true });
  });

  it('deleting a library patch leaves its open tab as an unsaved patch', async () => {
    const store = active();
    await savePatch(store, library);
    expect(await deleteFromLibrary(store.getState().doc.id, library)).toBe(true);
    expect(await library.list()).toEqual([]);
    expect(store.getState().inLibrary).toBe(false);
  });

  it('duplicates into a new, unsaved tab', () => {
    active().getState().addNode('operator', { x: 0, y: 0 });
    const original = active().getState().doc;
    duplicatePatch();
    const copy = active().getState();
    expect(tabCount()).toBe(2);
    expect(copy.doc.name).toBe('Untitled patch copy');
    expect(copy.doc.id).not.toBe(original.id);
    expect(copy.doc.graph).toEqual(original.graph);
    expect(copy.inLibrary).toBe(false);
  });

  it('imports a patch file into a new tab with a fresh id', async () => {
    const doc = { ...active().getState().doc, name: 'Shared' };
    const file = new File([serializePatch(doc)], 'Shared.fmpatch.json');
    expect(await importPatchFile(file)).toBe(true);
    expect(active().getState().doc).toMatchObject({ name: 'Shared', graph: doc.graph });
    expect(active().getState().doc.id).not.toBe(doc.id);
    expect(lastNotice()?.message).toBe('Imported “Shared”');
  });

  it('reports files that are not patches', async () => {
    expect(await importPatchFile(new File(['{"hello": 1}'], 'notes.json'))).toBe(false);
    expect(tabCount()).toBe(1);
    expect(lastNotice()).toMatchObject({
      kind: 'error',
      message: expect.stringMatching(/^Couldn’t import notes\.json: This isn’t an FM Synth patch/),
    });
  });

  it('asks before closing a tab with unsaved changes', async () => {
    const tab = useWorkspaceStore.getState().activeTabId!;
    getPatchStore(tab).getState().addNode('operator', { x: 0, y: 0 });

    const keep = closePatchTab(tab);
    answer(false);
    expect(await keep).toBe(false);
    expect(tabCount()).toBe(1);

    const discard = closePatchTab(tab);
    answer(true);
    expect(await discard).toBe(true);
    expect(tabCount()).toBe(0);
  });

  it('closes a clean tab without asking', async () => {
    expect(await closePatchTab(useWorkspaceStore.getState().activeTabId!)).toBe(true);
    expect(useDialogStore.getState().dialog).toBeNull();
  });
});
