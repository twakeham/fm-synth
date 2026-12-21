import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import { createPatchStore, type PatchState, type PatchStore } from './patchStore';
import { useWorkspaceStore } from './workspaceStore';

/*
 * One patch store per open tab. Stores are created lazily and dropped when
 * their tab closes. Phase 8 will seed them from the patch library.
 */
const stores = new Map<string, PatchStore>();

export function getPatchStore(tabId: string): PatchStore {
  let store = stores.get(tabId);
  if (!store) {
    store = createPatchStore();
    stores.set(tabId, store);
  }
  return store;
}

export function getActivePatchStore(): PatchStore | null {
  const { activeTabId } = useWorkspaceStore.getState();
  return activeTabId ? getPatchStore(activeTabId) : null;
}

useWorkspaceStore.subscribe((state) => {
  const open = new Set(state.tabs.map((t) => t.id));
  for (const id of stores.keys()) if (!open.has(id)) stores.delete(id);
});

export const PatchStoreContext = createContext<PatchStore | null>(null);

export function useOptionalPatchStore(): PatchStore | null {
  return useContext(PatchStoreContext);
}

export function usePatchStoreApi(): PatchStore {
  const store = useContext(PatchStoreContext);
  if (!store) throw new Error('usePatchStoreApi must be used inside a PatchStoreContext provider');
  return store;
}

export function usePatch<T>(selector: (state: PatchState) => T): T {
  return useStore(usePatchStoreApi(), selector);
}
