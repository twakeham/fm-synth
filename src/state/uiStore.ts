import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type LeftSidebarView = 'nodes' | 'patches';

export const SIDEBAR_MIN_WIDTH = 180;
export const SIDEBAR_MAX_WIDTH = 520;
export const DEFAULT_LEFT_WIDTH = 260;
export const DEFAULT_RIGHT_WIDTH = 300;
export const UI_STORAGE_KEY = 'fm-synth:ui';

export interface LayoutState {
  leftSidebarOpen: boolean;
  rightSidebarOpen: boolean;
  bottomPanelOpen: boolean;
  leftSidebarWidth: number;
  rightSidebarWidth: number;
  leftSidebarView: LeftSidebarView;
}

export interface EditorPrefs {
  snapToGrid: boolean;
  showMinimap: boolean;
}

export const DEFAULT_EDITOR_PREFS: EditorPrefs = { snapToGrid: true, showMinimap: true };
export const GRID_SIZE = 16;

type PersistedUiState = LayoutState & EditorPrefs;

export interface UiState extends PersistedUiState {
  commandPaletteOpen: boolean;
  toggleLeftSidebar: () => void;
  toggleRightSidebar: () => void;
  toggleBottomPanel: () => void;
  toggleSnapToGrid: () => void;
  toggleMinimap: () => void;
  setLeftSidebarWidth: (width: number) => void;
  setRightSidebarWidth: (width: number) => void;
  /** Opens the left sidebar on the given view, or collapses it if already showing that view. */
  showLeftSidebarView: (view: LeftSidebarView, options?: { toggle?: boolean }) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  resetLayout: () => void;
}

export const DEFAULT_LAYOUT: LayoutState = {
  leftSidebarOpen: true,
  rightSidebarOpen: true,
  bottomPanelOpen: true,
  leftSidebarWidth: DEFAULT_LEFT_WIDTH,
  rightSidebarWidth: DEFAULT_RIGHT_WIDTH,
  leftSidebarView: 'nodes',
};

export function clampSidebarWidth(width: number): number {
  if (!Number.isFinite(width)) return SIDEBAR_MIN_WIDTH;
  return Math.round(Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, width)));
}

export const useUiStore = create<UiState>()(
  persist(
    (set, get) => ({
      ...DEFAULT_LAYOUT,
      ...DEFAULT_EDITOR_PREFS,
      commandPaletteOpen: false,
      toggleLeftSidebar: () => set((s) => ({ leftSidebarOpen: !s.leftSidebarOpen })),
      toggleRightSidebar: () => set((s) => ({ rightSidebarOpen: !s.rightSidebarOpen })),
      toggleBottomPanel: () => set((s) => ({ bottomPanelOpen: !s.bottomPanelOpen })),
      toggleSnapToGrid: () => set((s) => ({ snapToGrid: !s.snapToGrid })),
      toggleMinimap: () => set((s) => ({ showMinimap: !s.showMinimap })),
      setLeftSidebarWidth: (width) => set({ leftSidebarWidth: clampSidebarWidth(width) }),
      setRightSidebarWidth: (width) => set({ rightSidebarWidth: clampSidebarWidth(width) }),
      showLeftSidebarView: (view, options) => {
        const { leftSidebarOpen, leftSidebarView } = get();
        if (options?.toggle && leftSidebarOpen && leftSidebarView === view) {
          set({ leftSidebarOpen: false });
        } else {
          set({ leftSidebarOpen: true, leftSidebarView: view });
        }
      },
      setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
      resetLayout: () => set({ ...DEFAULT_LAYOUT }),
    }),
    {
      name: UI_STORAGE_KEY,
      version: 1,
      storage: createJSONStorage(() => localStorage),
      partialize: (s): PersistedUiState => ({
        leftSidebarOpen: s.leftSidebarOpen,
        rightSidebarOpen: s.rightSidebarOpen,
        bottomPanelOpen: s.bottomPanelOpen,
        leftSidebarWidth: s.leftSidebarWidth,
        rightSidebarWidth: s.rightSidebarWidth,
        leftSidebarView: s.leftSidebarView,
        snapToGrid: s.snapToGrid,
        showMinimap: s.showMinimap,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<PersistedUiState>;
        return {
          ...current,
          ...p,
          leftSidebarWidth: clampSidebarWidth(p.leftSidebarWidth ?? current.leftSidebarWidth),
          rightSidebarWidth: clampSidebarWidth(p.rightSidebarWidth ?? current.rightSidebarWidth),
        };
      },
    },
  ),
);
