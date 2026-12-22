import { beforeEach, describe, expect, it } from 'vitest';
import { createDefaultPatch } from './patchStore';
import {
  findTabByPatchId,
  getActivePatchStore,
  getPatchStore,
  openPatchTab,
  subscribeAllPatchStores,
} from './patchStores';
import { createInitialWorkspace, useWorkspaceStore } from './workspaceStore';

beforeEach(() => {
  useWorkspaceStore.setState(createInitialWorkspace());
});

describe('patchStores', () => {
  it('keeps an independent store per tab and tracks the active tab', () => {
    const first = useWorkspaceStore.getState().activeTabId!;
    const second = useWorkspaceStore.getState().newTab();

    expect(getPatchStore(first)).toBe(getPatchStore(first));
    expect(getPatchStore(first)).not.toBe(getPatchStore(second));
    expect(getActivePatchStore()).toBe(getPatchStore(second));
  });

  it('drops a tab’s store when the tab closes', () => {
    const tab = useWorkspaceStore.getState().activeTabId!;
    const store = getPatchStore(tab);
    store.getState().addNode('operator', { x: 0, y: 0 });

    useWorkspaceStore.getState().closeTab(tab);
    expect(getActivePatchStore()).toBeNull();
    expect(getPatchStore(tab)).not.toBe(store);
  });

  it('names a new tab’s patch after the tab', () => {
    const tab = useWorkspaceStore.getState().newTab();
    expect(getPatchStore(tab).getState().doc.name).toBe('Untitled patch 2');
  });

  it('opens a document in a new active tab and finds it by patch id', () => {
    const doc = createDefaultPatch(undefined, 'Bell');
    const tab = openPatchTab(doc, { inLibrary: true });
    expect(useWorkspaceStore.getState().activeTabId).toBe(tab);
    expect(getPatchStore(tab).getState()).toMatchObject({ doc, inLibrary: true });
    expect(findTabByPatchId(doc.id)).toBe(tab);
    expect(findTabByPatchId('nope')).toBeNull();
  });

  it('notifies listeners of changes to any open patch', () => {
    const calls: number[] = [];
    const off = subscribeAllPatchStores(() => calls.push(1));
    const second = useWorkspaceStore.getState().newTab();
    getPatchStore(second).getState().rename('A');
    getPatchStore(useWorkspaceStore.getState().tabs[0]!.id).getState().rename('B');
    off();
    getPatchStore(second).getState().rename('C');
    expect(calls).toHaveLength(2);
  });
});
