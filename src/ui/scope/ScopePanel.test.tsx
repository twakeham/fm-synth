import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createPatchStore, type PatchStore } from '@/state/patchStore';
import { PatchStoreContext } from '@/state/patchStores';
import { DEFAULT_SCOPE_PANEL, useUiStore } from '@/state/uiStore';
import * as bridge from '@/ui/graph/editorBridge';
import { ScopePanel } from './ScopePanel';

function renderPanel(store: PatchStore | null) {
  render(
    <PatchStoreContext.Provider value={store}>
      <ScopePanel />
    </PatchStoreContext.Provider>,
  );
  return userEvent.setup();
}

function storeWithScopes(count: number) {
  const store = createPatchStore();
  const ids = Array.from({ length: count }, (_, i) => {
    const result = store.getState().addNode('scope', { x: i * 300, y: 0 });
    if (!result.ok) throw new Error('add failed');
    return result.id;
  });
  store.getState().setSelection({ nodes: [], edges: [] });
  return { store, ids };
}

const source = () => screen.getByRole('combobox', { name: 'Scope source' });

beforeEach(() => {
  useUiStore.setState({ scopePanel: DEFAULT_SCOPE_PANEL });
});

describe('ScopePanel', () => {
  it('asks for a patch when none is open', () => {
    renderPanel(null);
    expect(screen.getByText('Open a patch to use the scope.')).toBeInTheDocument();
  });

  it('offers to add a Scope node when the patch has none', async () => {
    const addNodeAtCenter = vi.fn();
    bridge.setEditorApi({ addNodeAtCenter, revealNode: vi.fn() });
    try {
      const user = renderPanel(createPatchStore());
      await user.click(screen.getByRole('button', { name: 'Add Scope node' }));
      expect(addNodeAtCenter).toHaveBeenCalledWith('scope');
    } finally {
      bridge.setEditorApi(null);
    }
  });

  it('lists the patch’s scopes and shows the first by default', () => {
    const { store, ids } = storeWithScopes(2);
    renderPanel(store);
    expect(screen.getAllByRole('option', { name: /^Scope \d$/ }).map((o) => o.textContent)).toEqual(
      ['Scope 1', 'Scope 2'],
    );
    expect(source()).toHaveValue(ids[0]);
  });

  it('selects the chosen scope on the canvas', async () => {
    const { store, ids } = storeWithScopes(2);
    const user = renderPanel(store);
    await user.selectOptions(source(), ids[1]!);
    expect(source()).toHaveValue(ids[1]);
    expect(store.getState().selection.nodes).toEqual([ids[1]]);
  });

  it('follows a scope selected on the canvas', () => {
    const { store, ids } = storeWithScopes(2);
    renderPanel(store);
    act(() => store.getState().setSelection({ nodes: [ids[1]!], edges: [] }));
    expect(source()).toHaveValue(ids[1]);
  });

  it('keeps its own view/range/time settings in the UI store', async () => {
    const { store } = storeWithScopes(1);
    const user = renderPanel(store);
    await user.selectOptions(screen.getByRole('combobox', { name: 'Scope panel range' }), '4');
    expect(useUiStore.getState().scopePanel.range).toBe(4);

    await user.selectOptions(
      screen.getByRole('combobox', { name: 'Scope panel view' }),
      'spectrum',
    );
    expect(useUiStore.getState().scopePanel.mode).toBe('spectrum');
    expect(screen.getByRole('combobox', { name: 'Scope panel range' })).toBeDisabled();

    screen.getByRole('slider', { name: 'Scope panel time' }).focus();
    await user.keyboard('{End}');
    expect(useUiStore.getState().scopePanel.windowMs).toBe(100);
  });
});
