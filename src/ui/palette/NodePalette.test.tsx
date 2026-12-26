import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { nodeRegistry } from '@/nodes/registry';
import { createPatchStore } from '@/state/patchStore';
import { PatchStoreContext } from '@/state/patchStores';
import * as bridge from '@/ui/graph/editorBridge';
import { filterDefinitions } from './filterDefinitions';
import { NodePalette } from './NodePalette';

function renderPalette(withStore = true) {
  const store = withStore ? createPatchStore() : null;
  render(
    <PatchStoreContext.Provider value={store}>
      <NodePalette />
    </PatchStoreContext.Provider>,
  );
  return { store, user: userEvent.setup() };
}

const item = (type: string) => screen.getByTestId(`palette-item-${type}`);

describe('filterDefinitions', () => {
  const defs = nodeRegistry.list();
  const types = (query: string) => filterDefinitions(query, defs).map((d) => d.type);

  it('matches labels and ranks label matches first', () => {
    expect(types('operator')[0]).toBe('operator');
    expect(types('filt')[0]).toBe('filter');
  });

  it('matches keywords', () => {
    expect(types('vca')).toContain('gain');
    expect(types('echo')).toContain('delay');
  });

  it('returns nothing for nonsense', () => {
    expect(types('qqqq')).toEqual([]);
  });
});

describe('NodePalette', () => {
  it('lists nodes grouped by category', () => {
    renderPalette();
    expect(screen.getByRole('region', { name: 'Sources' })).toContainElement(item('operator'));
    expect(screen.getByRole('region', { name: 'Effects' })).toContainElement(item('reverb'));
  });

  it('filters by search and shows an empty message', async () => {
    const { user } = renderPalette();
    await user.type(screen.getByTestId('palette-search'), 'reverb');
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(['Reverb']);
    await user.clear(screen.getByTestId('palette-search'));
    await user.type(screen.getByTestId('palette-search'), 'qqqq');
    expect(screen.getByText('No matching nodes.')).toBeInTheDocument();
  });

  it('disables singleton nodes that are already in the patch', () => {
    renderPalette();
    expect(item('output')).toBeDisabled();
    expect(item('output')).toHaveAttribute('title', 'Only one Output node is allowed per patch.');
    expect(item('keyboard')).toBeEnabled();
  });

  it('disables everything when no patch is open', () => {
    renderPalette(false);
    expect(item('operator')).toBeDisabled();
  });

  it('adds the clicked node through the editor bridge', async () => {
    const addNodeAtCenter = vi.fn();
    bridge.setEditorApi({ addNodeAtCenter, revealNode: vi.fn() });
    try {
      const { user } = renderPalette();
      await user.click(item('lfo'));
      expect(addNodeAtCenter).toHaveBeenCalledWith('lfo');
    } finally {
      bridge.setEditorApi(null);
    }
  });

  it('puts the node type on the drag payload', () => {
    renderPalette();
    const setData = vi.fn();
    fireEvent.dragStart(item('noise'), { dataTransfer: { setData, effectAllowed: '' } });
    expect(setData).toHaveBeenCalledWith(bridge.NODE_DRAG_MIME, 'noise');
  });
});
