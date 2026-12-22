import { createId } from '@/model/ids';
import type { PatchDoc } from '@/model/types';
import { patchLibrary, type PatchLibrary } from '@/persistence/library';
import {
  parsePatchJson,
  patchFileName,
  PATCH_FILE_EXTENSION,
  serializePatch,
} from '@/persistence/schema';
import { confirmAction, promptText } from '@/state/dialogStore';
import { notify } from '@/state/noticeStore';
import { selectDirty, type PatchStore } from '@/state/patchStore';
import {
  findTabByPatchId,
  getActivePatchStore,
  getPatchStore,
  openPatchTab,
} from '@/state/patchStores';
import { useWorkspaceStore } from '@/state/workspaceStore';

/*
 * Patch file operations behind the toolbar, commands and hotkeys. Failures
 * are reported with notices rather than thrown.
 */

const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error));

const stamped = (doc: PatchDoc, changes: Partial<PatchDoc> = {}): PatchDoc => {
  const now = new Date().toISOString();
  return { ...doc, ...changes, meta: { ...doc.meta, ...changes.meta, modified: now } };
};

export function newPatch(): void {
  useWorkspaceStore.getState().newTab();
}

/** Saves the patch to the library under its current name (creating the record if needed). */
export async function savePatch(
  store: PatchStore | null = getActivePatchStore(),
  library: PatchLibrary = patchLibrary,
): Promise<boolean> {
  if (!store) return false;
  const saved = stamped(store.getState().doc);
  try {
    await library.save(saved);
  } catch (error) {
    notify(`Couldn’t save “${saved.name}”: ${errorMessage(error)}`, 'error');
    return false;
  }
  store.getState().markSaved(saved);
  notify(`Saved “${saved.name}”`);
  return true;
}

/**
 * Saves a copy under a new name as a new library patch; the tab switches to
 * the copy and the original stays as it was last saved.
 */
export async function savePatchAs(
  store: PatchStore | null = getActivePatchStore(),
  library: PatchLibrary = patchLibrary,
): Promise<boolean> {
  if (!store) return false;
  const name = (
    await promptText({
      title: 'Save patch as',
      label: 'Patch name',
      value: store.getState().doc.name,
      confirmLabel: 'Save',
    })
  )?.trim();
  if (!name) return false;
  const now = new Date().toISOString();
  const doc = store.getState().doc;
  const saved: PatchDoc = {
    ...doc,
    id: createId('patch'),
    name,
    meta: { created: now, modified: now },
  };
  try {
    await library.save(saved);
  } catch (error) {
    notify(`Couldn’t save “${name}”: ${errorMessage(error)}`, 'error');
    return false;
  }
  store.getState().rename(name);
  store.getState().markSaved(saved);
  notify(`Saved “${name}”`);
  return true;
}

/** Opens a library patch, or switches to its tab if it's already open. */
export async function openFromLibrary(
  id: string,
  library: PatchLibrary = patchLibrary,
): Promise<void> {
  const open = findTabByPatchId(id);
  if (open) {
    useWorkspaceStore.getState().activateTab(open);
    return;
  }
  try {
    const doc = await library.get(id);
    if (!doc) throw new Error('it is no longer in the library');
    openPatchTab(doc, { inLibrary: true });
  } catch (error) {
    notify(`Couldn’t open the patch: ${errorMessage(error)}`, 'error');
  }
}

/** Deletes a library patch; an open tab of it keeps its contents as an unsaved patch. */
export async function deleteFromLibrary(
  id: string,
  library: PatchLibrary = patchLibrary,
): Promise<boolean> {
  try {
    await library.delete(id);
  } catch (error) {
    notify(`Couldn’t delete the patch: ${errorMessage(error)}`, 'error');
    return false;
  }
  const tab = findTabByPatchId(id);
  if (tab) getPatchStore(tab).getState().setInLibrary(false);
  return true;
}

/** Opens a copy of the patch in a new tab (not saved until you save it). */
export function duplicatePatch(store: PatchStore | null = getActivePatchStore()): void {
  if (!store) return;
  const { doc } = store.getState();
  const now = new Date().toISOString();
  openPatchTab({
    ...doc,
    id: createId('patch'),
    name: `${doc.name} copy`,
    meta: { created: now, modified: now },
  });
}

export function renamePatch(name: string, store: PatchStore | null = getActivePatchStore()): void {
  const trimmed = name.trim();
  if (store && trimmed) store.getState().rename(trimmed);
}

/** Downloads the patch as a .fmpatch.json file. */
export function exportPatch(store: PatchStore | null = getActivePatchStore()): void {
  if (!store) return;
  const doc = stamped(store.getState().doc);
  const url = URL.createObjectURL(new Blob([serializePatch(doc)], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = patchFileName(doc.name);
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Opens a .fmpatch.json file in a new tab, as a new (unsaved) patch. */
export async function importPatchFile(file: File): Promise<boolean> {
  try {
    const doc = parsePatchJson(await file.text());
    // A fresh id, so saving it never overwrites a library patch it was exported from.
    openPatchTab({ ...doc, id: createId('patch') });
    notify(`Imported “${doc.name}”`);
    return true;
  } catch (error) {
    notify(`Couldn’t import ${file.name}: ${errorMessage(error)}`, 'error');
    return false;
  }
}

/** Shows the file picker for importing patches. */
export function chooseImportFile(): void {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = `${PATCH_FILE_EXTENSION},.json,application/json`;
  input.multiple = true;
  input.addEventListener('change', () => {
    for (const file of input.files ?? []) void importPatchFile(file);
  });
  input.click();
}

/** Closes a tab, asking first if its patch has unsaved changes. */
export async function closePatchTab(tabId: string): Promise<boolean> {
  const state = getPatchStore(tabId).getState();
  if (selectDirty(state)) {
    const ok = await confirmAction({
      title: 'Close without saving?',
      message: `“${state.doc.name}” has unsaved changes. They’ll be lost if you close it.`,
      confirmLabel: 'Close without saving',
      danger: true,
    });
    if (!ok) return false;
  }
  useWorkspaceStore.getState().closeTab(tabId);
  return true;
}
