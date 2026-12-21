import { beforeEach, describe, expect, it } from 'vitest';
import {
  DEFAULT_LAYOUT,
  SIDEBAR_MAX_WIDTH,
  SIDEBAR_MIN_WIDTH,
  UI_STORAGE_KEY,
  clampSidebarWidth,
  useUiStore,
} from './uiStore';

const state = () => useUiStore.getState();

beforeEach(() => {
  useUiStore.setState({ ...DEFAULT_LAYOUT, commandPaletteOpen: false });
});

describe('uiStore', () => {
  it('toggles each panel independently', () => {
    state().toggleLeftSidebar();
    state().toggleBottomPanel();
    expect(state()).toMatchObject({
      leftSidebarOpen: false,
      rightSidebarOpen: true,
      bottomPanelOpen: false,
    });
  });

  it('clamps sidebar widths to the allowed range', () => {
    state().setLeftSidebarWidth(10);
    state().setRightSidebarWidth(10_000);
    expect(state().leftSidebarWidth).toBe(SIDEBAR_MIN_WIDTH);
    expect(state().rightSidebarWidth).toBe(SIDEBAR_MAX_WIDTH);
    expect(clampSidebarWidth(Number.NaN)).toBe(SIDEBAR_MIN_WIDTH);
  });

  it('showLeftSidebarView opens the sidebar on a view and optionally toggles it closed', () => {
    useUiStore.setState({ leftSidebarOpen: false });
    state().showLeftSidebarView('patches');
    expect(state()).toMatchObject({ leftSidebarOpen: true, leftSidebarView: 'patches' });

    state().showLeftSidebarView('patches', { toggle: true });
    expect(state().leftSidebarOpen).toBe(false);

    state().showLeftSidebarView('nodes', { toggle: true });
    expect(state()).toMatchObject({ leftSidebarOpen: true, leftSidebarView: 'nodes' });
  });

  it('resetLayout restores defaults', () => {
    state().toggleRightSidebar();
    state().setLeftSidebarWidth(400);
    state().resetLayout();
    expect(state()).toMatchObject(DEFAULT_LAYOUT);
  });

  it('persists layout but not transient state', () => {
    state().setLeftSidebarWidth(333);
    state().setCommandPaletteOpen(true);
    const stored = JSON.parse(localStorage.getItem(UI_STORAGE_KEY) ?? '{}');
    expect(stored.state.leftSidebarWidth).toBe(333);
    expect(stored.state).not.toHaveProperty('commandPaletteOpen');
  });

  it('rehydrates persisted widths with clamping', async () => {
    localStorage.setItem(
      UI_STORAGE_KEY,
      JSON.stringify({ state: { leftSidebarWidth: 5000, rightSidebarOpen: false }, version: 1 }),
    );
    await useUiStore.persist.rehydrate();
    expect(state().leftSidebarWidth).toBe(SIDEBAR_MAX_WIDTH);
    expect(state().rightSidebarOpen).toBe(false);
  });
});
