import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type LeftSidebarView = 'nodes' | 'patches';
export type RightSidebarView = 'inspector' | 'help';
export type BottomPanelView = 'keyboard' | 'scope';

export const SIDEBAR_MIN_WIDTH = 180;
export const SIDEBAR_MAX_WIDTH = 520;
export const DEFAULT_LEFT_WIDTH = 260;
export const DEFAULT_RIGHT_WIDTH = 300;
export const BOTTOM_PANEL_MIN_HEIGHT = 120;
export const BOTTOM_PANEL_MAX_HEIGHT = 600;
export const DEFAULT_BOTTOM_HEIGHT = 200;
export const UI_STORAGE_KEY = 'fm-synth:ui';

export interface LayoutState {
  leftSidebarOpen: boolean;
  rightSidebarOpen: boolean;
  bottomPanelOpen: boolean;
  leftSidebarWidth: number;
  rightSidebarWidth: number;
  bottomPanelHeight: number;
  leftSidebarView: LeftSidebarView;
  rightSidebarView: RightSidebarView;
  bottomPanelView: BottomPanelView;
}

export interface EditorPrefs {
  snapToGrid: boolean;
  showMinimap: boolean;
}

/** Display settings of the bottom-panel scope, independent of any Scope node's own. */
export interface ScopePanelSettings {
  mode: 'scope' | 'spectrum';
  range: number;
  windowMs: number;
}

export const DEFAULT_EDITOR_PREFS: EditorPrefs = { snapToGrid: true, showMinimap: true };
export const DEFAULT_SCOPE_PANEL: ScopePanelSettings = { mode: 'scope', range: 1, windowMs: 10 };
export const GRID_SIZE = 16;
export const KEYBOARD_MIN_OCTAVE = 0;
export const KEYBOARD_MAX_OCTAVE = 6;
export const DEFAULT_KEYBOARD_OCTAVE = 3;

type PersistedUiState = LayoutState &
  EditorPrefs & { scopePanel: ScopePanelSettings; keyboardOctave: number };

export interface UiState extends PersistedUiState {
  commandPaletteOpen: boolean;
  /** Canvas node to highlight, e.g. while its connection is hovered in the Inspector (not persisted). */
  highlightedNodeId: string | null;
  setHighlightedNode: (id: string | null) => void;
  toggleLeftSidebar: () => void;
  toggleRightSidebar: () => void;
  toggleBottomPanel: () => void;
  toggleSnapToGrid: () => void;
  toggleMinimap: () => void;
  setLeftSidebarWidth: (width: number) => void;
  setRightSidebarWidth: (width: number) => void;
  setBottomPanelHeight: (height: number) => void;
  /** Opens the left sidebar on the given view, or collapses it if already showing that view. */
  showLeftSidebarView: (view: LeftSidebarView, options?: { toggle?: boolean }) => void;
  /** Opens the right sidebar on the given view. */
  showRightSidebarView: (view: RightSidebarView) => void;
  /** Opens the bottom panel on the given view. */
  showBottomPanelView: (view: BottomPanelView) => void;
  setScopePanel: (settings: Partial<ScopePanelSettings>) => void;
  /** Lowest octave shown on the on-screen piano (C<octave>), clamped. */
  setKeyboardOctave: (octave: number) => void;
  setCommandPaletteOpen: (open: boolean) => void;
  resetLayout: () => void;
}

export const DEFAULT_LAYOUT: LayoutState = {
  leftSidebarOpen: true,
  rightSidebarOpen: true,
  bottomPanelOpen: true,
  leftSidebarWidth: DEFAULT_LEFT_WIDTH,
  rightSidebarWidth: DEFAULT_RIGHT_WIDTH,
  bottomPanelHeight: DEFAULT_BOTTOM_HEIGHT,
  leftSidebarView: 'nodes',
  // Help until the Inspector has content (Phase 6).
  rightSidebarView: 'inspector',
  bottomPanelView: 'keyboard',
};

export function clampSidebarWidth(width: number): number {
  if (!Number.isFinite(width)) return SIDEBAR_MIN_WIDTH;
  return Math.round(Math.min(SIDEBAR_MAX_WIDTH, Math.max(SIDEBAR_MIN_WIDTH, width)));
}

export function clampBottomPanelHeight(height: number): number {
  if (!Number.isFinite(height)) return DEFAULT_BOTTOM_HEIGHT;
  return Math.round(Math.min(BOTTOM_PANEL_MAX_HEIGHT, Math.max(BOTTOM_PANEL_MIN_HEIGHT, height)));
}

export const useUiStore = create<UiState>()(
  persist(
    (set, get) => ({
      ...DEFAULT_LAYOUT,
      ...DEFAULT_EDITOR_PREFS,
      scopePanel: DEFAULT_SCOPE_PANEL,
      keyboardOctave: DEFAULT_KEYBOARD_OCTAVE,
      commandPaletteOpen: false,
      highlightedNodeId: null,
      toggleLeftSidebar: () => set((s) => ({ leftSidebarOpen: !s.leftSidebarOpen })),
      toggleRightSidebar: () => set((s) => ({ rightSidebarOpen: !s.rightSidebarOpen })),
      toggleBottomPanel: () => set((s) => ({ bottomPanelOpen: !s.bottomPanelOpen })),
      toggleSnapToGrid: () => set((s) => ({ snapToGrid: !s.snapToGrid })),
      toggleMinimap: () => set((s) => ({ showMinimap: !s.showMinimap })),
      setLeftSidebarWidth: (width) => set({ leftSidebarWidth: clampSidebarWidth(width) }),
      setRightSidebarWidth: (width) => set({ rightSidebarWidth: clampSidebarWidth(width) }),
      setBottomPanelHeight: (height) => set({ bottomPanelHeight: clampBottomPanelHeight(height) }),
      showLeftSidebarView: (view, options) => {
        const { leftSidebarOpen, leftSidebarView } = get();
        if (options?.toggle && leftSidebarOpen && leftSidebarView === view) {
          set({ leftSidebarOpen: false });
        } else {
          set({ leftSidebarOpen: true, leftSidebarView: view });
        }
      },
      showBottomPanelView: (view) => set({ bottomPanelOpen: true, bottomPanelView: view }),
      showRightSidebarView: (view) => set({ rightSidebarOpen: true, rightSidebarView: view }),
      setScopePanel: (settings) => set((s) => ({ scopePanel: { ...s.scopePanel, ...settings } })),
      setKeyboardOctave: (octave) =>
        set({
          keyboardOctave: Math.min(
            KEYBOARD_MAX_OCTAVE,
            Math.max(KEYBOARD_MIN_OCTAVE, Math.round(octave)),
          ),
        }),
      setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
      setHighlightedNode: (id) => set({ highlightedNodeId: id }),
      resetLayout: () => set({ ...DEFAULT_LAYOUT }),
    }),
    {
      name: UI_STORAGE_KEY,
      version: 2,
      storage: createJSONStorage(() => localStorage),
      // v2: the Inspector became the default right-sidebar tab (it was a placeholder before).
      migrate: (persisted, version) => {
        const p = (persisted ?? {}) as Partial<PersistedUiState>;
        return version < 2 ? { ...p, rightSidebarView: 'inspector' } : p;
      },
      partialize: (s): PersistedUiState => ({
        leftSidebarOpen: s.leftSidebarOpen,
        rightSidebarOpen: s.rightSidebarOpen,
        bottomPanelOpen: s.bottomPanelOpen,
        leftSidebarWidth: s.leftSidebarWidth,
        rightSidebarWidth: s.rightSidebarWidth,
        bottomPanelHeight: s.bottomPanelHeight,
        leftSidebarView: s.leftSidebarView,
        rightSidebarView: s.rightSidebarView,
        bottomPanelView: s.bottomPanelView,
        snapToGrid: s.snapToGrid,
        showMinimap: s.showMinimap,
        scopePanel: s.scopePanel,
        keyboardOctave: s.keyboardOctave,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<PersistedUiState>;
        return {
          ...current,
          ...p,
          leftSidebarWidth: clampSidebarWidth(p.leftSidebarWidth ?? current.leftSidebarWidth),
          rightSidebarWidth: clampSidebarWidth(p.rightSidebarWidth ?? current.rightSidebarWidth),
          bottomPanelHeight: clampBottomPanelHeight(
            p.bottomPanelHeight ?? current.bottomPanelHeight,
          ),
          scopePanel: { ...current.scopePanel, ...p.scopePanel },
        };
      },
    },
  ),
);
