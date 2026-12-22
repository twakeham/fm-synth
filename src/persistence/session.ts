import type { PatchDoc } from '@/model/types';
import { getPatchStore, openPatchTab, subscribeAllPatchStores } from '@/state/patchStores';
import { useWorkspaceStore } from '@/state/workspaceStore';
import { isPersistenceAvailable, patchLibrary, type PatchLibrary } from './library';
import { parsePatch } from './schema';

/*
 * Restores the open tabs (with unsaved edits) after a reload. The session is
 * written to IndexedDB shortly after any change to the workspace or a patch;
 * it is separate from the patch library.
 */

const SESSION_KEY = 'workspace';
const SAVE_DELAY_MS = 500;

interface SessionTab {
  id: string;
  title: string;
  doc: PatchDoc;
  baseline: string;
  inLibrary: boolean;
}

interface SessionData {
  version: 1;
  activeTabId: string | null;
  tabs: SessionTab[];
}

export function captureSession(): SessionData {
  const { tabs, activeTabId } = useWorkspaceStore.getState();
  return {
    version: 1,
    activeTabId,
    tabs: tabs.map(({ id, title }) => {
      const { doc, baseline, inLibrary } = getPatchStore(id).getState();
      return { id, title, doc, baseline, inLibrary };
    }),
  };
}

/**
 * Reopens the tabs of the last session. Returns false (leaving the default
 * workspace) when there is no usable session. Tabs whose patch can't be read
 * are skipped.
 */
export async function restoreSession(library: PatchLibrary = patchLibrary): Promise<boolean> {
  if (!isPersistenceAvailable()) return false;
  let data: Partial<SessionData> | undefined;
  try {
    data = (await library.getSession(SESSION_KEY)) as Partial<SessionData> | undefined;
  } catch {
    return false;
  }
  if (data?.version !== 1 || !Array.isArray(data.tabs)) return false;

  const restored: string[] = [];
  useWorkspaceStore.setState({ tabs: [], activeTabId: null });
  for (const tab of data.tabs) {
    try {
      const doc = parsePatch(tab.doc);
      openPatchTab(
        doc,
        { baseline: String(tab.baseline), inLibrary: Boolean(tab.inLibrary) },
        tab.id,
        false,
      );
      restored.push(tab.id);
    } catch {
      // A damaged tab is dropped rather than blocking the rest.
    }
  }
  const active =
    data.activeTabId && restored.includes(data.activeTabId) ? data.activeTabId : restored[0];
  useWorkspaceStore.setState({ activeTabId: active ?? null });
  return true;
}

/** Saves the session (debounced) whenever the workspace or any patch changes. */
export function startSessionAutosave(library: PatchLibrary = patchLibrary): () => void {
  if (!isPersistenceAvailable()) return () => {};
  let timer: ReturnType<typeof setTimeout> | null = null;
  const save = () => {
    timer = null;
    void library.setSession(SESSION_KEY, captureSession()).catch(() => {});
  };
  const schedule = () => {
    if (!timer) timer = setTimeout(save, SAVE_DELAY_MS);
  };
  const offWorkspace = useWorkspaceStore.subscribe(schedule);
  const offPatches = subscribeAllPatchStores(schedule);
  // Save before the page goes away so the last edits aren't lost.
  const onHide = () => {
    if (document.visibilityState === 'hidden' && timer) {
      clearTimeout(timer);
      save();
    }
  };
  document.addEventListener('visibilitychange', onHide);
  return () => {
    offWorkspace();
    offPatches();
    document.removeEventListener('visibilitychange', onHide);
    if (timer) clearTimeout(timer);
  };
}
