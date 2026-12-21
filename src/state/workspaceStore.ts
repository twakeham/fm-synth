import { create } from 'zustand';

/**
 * Open editor tabs. In Phase 1 tabs are placeholders; Phase 8 attaches a
 * patch document and its own undo history to each tab.
 */
export interface WorkspaceTab {
  id: string;
  title: string;
}

export interface WorkspaceState {
  tabs: WorkspaceTab[];
  activeTabId: string | null;
  newTab: (title?: string) => string;
  closeTab: (id: string) => void;
  activateTab: (id: string) => void;
  closeActiveTab: () => void;
}

let nextTabNumber = 1;
const createTabId = () => `tab-${Date.now().toString(36)}-${(nextTabNumber++).toString(36)}`;

function nextUntitledTitle(tabs: readonly WorkspaceTab[]): string {
  const base = 'Untitled patch';
  const titles = new Set(tabs.map((t) => t.title));
  if (!titles.has(base)) return base;
  let n = 2;
  while (titles.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

export function createInitialWorkspace(): Pick<WorkspaceState, 'tabs' | 'activeTabId'> {
  const tab = { id: createTabId(), title: 'Untitled patch' };
  return { tabs: [tab], activeTabId: tab.id };
}

export const useWorkspaceStore = create<WorkspaceState>()((set, get) => ({
  ...createInitialWorkspace(),
  newTab: (title) => {
    const tab = { id: createTabId(), title: title ?? nextUntitledTitle(get().tabs) };
    set((s) => ({ tabs: [...s.tabs, tab], activeTabId: tab.id }));
    return tab.id;
  },
  closeTab: (id) => {
    const { tabs, activeTabId } = get();
    const index = tabs.findIndex((t) => t.id === id);
    if (index === -1) return;
    const remaining = tabs.filter((t) => t.id !== id);
    let nextActive = activeTabId;
    if (activeTabId === id) {
      // Match Obsidian: activate the neighbour to the right, else the left.
      nextActive = (remaining[index] ?? remaining[index - 1])?.id ?? null;
    }
    set({ tabs: remaining, activeTabId: nextActive });
  },
  activateTab: (id) => {
    if (get().tabs.some((t) => t.id === id)) set({ activeTabId: id });
  },
  closeActiveTab: () => {
    const { activeTabId, closeTab } = get();
    if (activeTabId) closeTab(activeTabId);
  },
}));
