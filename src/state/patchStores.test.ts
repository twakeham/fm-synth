import { beforeEach, describe, expect, it } from 'vitest';
import { getActivePatchStore, getPatchStore } from './patchStores';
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
});
