import { createContext, useContext } from 'react';
import { useStore } from 'zustand';
import type { PatchDoc } from '@/model/types';
import {
  createDefaultPatch,
  createPatchStore,
  type PatchState,
  type PatchStore,
  type PatchStoreOptions,
} from './patchStore';
import { createTabId, useWorkspaceStore } from './workspaceStore';

/*
 * One patch store per open tab. A new tab's store is created lazily with a
 * default patch named after the tab; `openPatchTab` opens a tab on an existing
 * document. Stores are dropped when their tab closes.
 */
const stores = new Map<string, PatchStore>();
const unsubscribes = new Map<string, () => void>();
const listeners = new Set<() => void>();

function register(tabId: string, store: PatchStore): PatchStore {
  stores.set(tabId, store);
  unsubscribes.set(
    tabId,
    store.subscribe(() => listeners.forEach((listener) => listener())),
  );
  return store;
}

export function getPatchStore(tabId: string): PatchStore {
  const existing = stores.get(tabId);
  if (existing) return existing;
  const title = useWorkspaceStore.getState().tabs.find((t) => t.id === tabId)?.title;
  return register(tabId, createPatchStore(createDefaultPatch(undefined, title)));
}

export function getActivePatchStore(): PatchStore | null {
  const { activeTabId } = useWorkspaceStore.getState();
  return activeTabId ? getPatchStore(activeTabId) : null;
}

/** Opens `doc` in a new tab (and activates it); returns the tab id. */
export function openPatchTab(
  doc: PatchDoc,
  options: PatchStoreOptions = {},
  tabId = createTabId(),
  activate = true,
): string {
  register(tabId, createPatchStore(doc, undefined, options));
  useWorkspaceStore.getState().addTab({ id: tabId, title: doc.name }, activate);
  return tabId;
}

/** The open tab showing the patch with id `patchId`, if any. */
export function findTabByPatchId(patchId: string): string | null {
  for (const { id } of useWorkspaceStore.getState().tabs) {
    if (stores.get(id)?.getState().doc.id === patchId) return id;
  }
  return null;
}

/** Calls `listener` after any change to any open patch. */
export function subscribeAllPatchStores(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

useWorkspaceStore.subscribe((state) => {
  const open = new Set(state.tabs.map((t) => t.id));
  for (const id of stores.keys()) {
    if (open.has(id)) continue;
    unsubscribes.get(id)?.();
    unsubscribes.delete(id);
    stores.delete(id);
  }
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
