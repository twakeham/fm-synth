import { beforeEach, describe, expect, it } from 'vitest';
import { createInitialWorkspace, useWorkspaceStore } from './workspaceStore';

const state = () => useWorkspaceStore.getState();
const titles = () => state().tabs.map((t) => t.title);

beforeEach(() => {
  useWorkspaceStore.setState(createInitialWorkspace());
});

describe('workspaceStore', () => {
  it('starts with one active untitled tab', () => {
    expect(titles()).toEqual(['Untitled patch']);
    expect(state().activeTabId).toBe(state().tabs[0]?.id);
  });

  it('creates uniquely numbered tabs and activates them', () => {
    const id = state().newTab();
    state().newTab();
    expect(titles()).toEqual(['Untitled patch', 'Untitled patch 2', 'Untitled patch 3']);
    expect(state().activeTabId).not.toBe(id);
    state().activateTab(id);
    expect(state().activeTabId).toBe(id);
  });

  it('activates the right-hand neighbour, then the left, when closing the active tab', () => {
    const [first] = state().tabs;
    const second = state().newTab();
    const third = state().newTab();
    state().activateTab(second);

    state().closeTab(second);
    expect(state().activeTabId).toBe(third);
    state().closeTab(third);
    expect(state().activeTabId).toBe(first?.id);
  });

  it('keeps the active tab when closing an inactive one', () => {
    const [first] = state().tabs;
    const second = state().newTab();
    state().closeTab(first!.id);
    expect(state().activeTabId).toBe(second);
  });

  it('allows closing every tab, leaving no active tab', () => {
    state().closeActiveTab();
    expect(state().tabs).toEqual([]);
    expect(state().activeTabId).toBeNull();
    state().closeActiveTab();
    expect(state().tabs).toEqual([]);
  });

  it('ignores unknown tab ids', () => {
    const before = state();
    state().closeTab('nope');
    state().activateTab('nope');
    expect(state().tabs).toBe(before.tabs);
    expect(state().activeTabId).toBe(before.activeTabId);
  });
});
