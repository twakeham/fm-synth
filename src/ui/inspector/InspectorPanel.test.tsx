import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { findNode } from '@/model/graph';
import { createPatchStore } from '@/state/patchStore';
import { PatchStoreContext } from '@/state/patchStores';
import { useUiStore } from '@/state/uiStore';
import * as bridge from '@/ui/graph/editorBridge';
import { InspectorPanel } from './InspectorPanel';

/** Voices → Operator (Freq modulated by an LFO, FM from a modulator) → Output. */
function setup() {
  const store = createPatchStore();
  const state = () => store.getState();
  const output = state().doc.graph.nodes[0]!.id;
  const add = (type: string) => {
    const result = state().addNode(type, { x: 0, y: 0 });
    if (!result.ok) throw new Error(type);
    return result.id;
  };
  const voices = add('voices');
  const op = add('operator');
  const mod = add('operator');
  const lfo = add('lfo');
  const scope = add('scope');
  const connect = (from: string, fromPort: string, to: string, toPort: string) => {
    state().connect({ source: { node: from, port: fromPort }, target: { node: to, port: toPort } });
    return state().doc.graph.edges.at(-1)!.id;
  };
  connect(voices, 'pitch', op, 'pitch');
  connect(op, 'out', output, 'in');
  const lfoEdge = connect(lfo, 'out', op, 'frequency');
  const fmEdge = connect(mod, 'out', op, 'fm');

  render(
    <PatchStoreContext.Provider value={store}>
      <InspectorPanel />
    </PatchStoreContext.Provider>,
  );
  const select = (nodes: string[], edges: string[] = []) =>
    act(() => state().setSelection({ nodes, edges }));
  const node = (id: string) => findNode(state().doc.graph, id)!;
  return { state, select, node, ids: { voices, op, mod, lfo, scope, output }, lfoEdge, fmEdge };
}

const user = () => userEvent.setup();
const param = (id: string) => within(screen.getByTestId(`inspector-param-${id}`));

afterEach(() => {
  bridge.setEditorApi(null);
  useUiStore.setState({ highlightedNodeId: null });
});

describe('InspectorPanel', () => {
  it('asks for a selection, and for one node when several are selected', () => {
    const { select, ids } = setup();
    expect(screen.getByTestId('inspector-empty')).toBeInTheDocument();
    select([ids.op, ids.lfo]);
    expect(screen.getByTestId('inspector-multiple')).toHaveTextContent('2 nodes selected');
  });

  it('shows the node’s settings in its sections and edits them', async () => {
    const { select, node, ids } = setup();
    select([ids.op]);
    const sections = screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'));
    expect(sections).toEqual(['Tuning', 'Tone', 'Output', 'Connections']);

    const ratio = param('ratio').getByRole('textbox', { name: 'Ratio value' });
    await user().clear(ratio);
    await user().type(ratio, '2{Enter}');
    expect(node(ids.op).params['ratio']).toBe(2);
    expect(param('ratio').getByRole('slider', { name: 'Ratio' })).toHaveAttribute(
      'aria-valuenow',
      '2',
    );

    await user().selectOptions(param('mode').getByRole('combobox', { name: 'Mode' }), 'fixed');
    expect(node(ids.op).params['mode']).toBe('fixed');
  });

  it('uses one Settings section for nodes without sections, with toggles for booleans', async () => {
    const { select, node, ids } = setup();
    select([ids.output]);
    expect(screen.getAllByRole('region').map((r) => r.getAttribute('aria-label'))).toEqual([
      'Settings',
      'Connections',
    ]);
    select([ids.lfo]);
    await user().click(param('bipolar').getByRole('checkbox', { name: 'Bipolar' }));
    expect(node(ids.lfo).params['bipolar']).toBe(false);
  });

  it('shows a setting’s help text on demand', async () => {
    const { select, ids } = setup();
    select([ids.op]);
    const about = param('ratio').getByRole('button', { name: 'About Ratio' });
    expect(about).toHaveAttribute('aria-expanded', 'false');
    await user().click(about);
    expect(screen.getByTestId('inspector-param-ratio')).toHaveTextContent(/an octave up/);
  });

  it('lists the wires modulating a setting, with depth, jump and disconnect', async () => {
    const { select, state, ids, lfoEdge } = setup();
    const revealNode = vi.fn();
    bridge.setEditorApi({ addNodeAtCenter: vi.fn(), revealNode });
    select([ids.op]);
    const wire = within(screen.getByTestId(`inspector-edge-${lfoEdge}`));

    const depth = wire.getByRole('textbox', { name: 'Freq depth from LFO › Out value' });
    await user().clear(depth);
    await user().type(depth, '25{Enter}');
    expect(state().doc.graph.edges.find((e) => e.id === lfoEdge)?.amount).toBe(25);

    await user().click(wire.getByRole('button', { name: 'LFO › Out' }));
    expect(state().selection.nodes).toEqual([ids.lfo]);
    expect(revealNode).toHaveBeenCalledWith(ids.lfo);

    select([ids.op]);
    await user().click(
      within(screen.getByTestId(`inspector-edge-${lfoEdge}`)).getByRole('button', {
        name: 'Disconnect LFO › Out',
      }),
    );
    expect(state().doc.graph.edges.some((e) => e.id === lfoEdge)).toBe(false);
  });

  it('highlights the node at the other end of a hovered or focused connection', async () => {
    const { select, ids, lfoEdge } = setup();
    const highlighted = () => useUiStore.getState().highlightedNodeId;
    select([ids.op]);
    const u = user();
    const row = screen.getByTestId(`inspector-edge-${lfoEdge}`);
    await u.hover(row);
    expect(highlighted()).toBe(ids.lfo);
    await u.unhover(row);
    expect(highlighted()).toBeNull();

    act(() =>
      within(row)
        .getByRole('button', { name: /^LFO › Out$/ })
        .focus(),
    );
    expect(highlighted()).toBe(ids.lfo);
    // Disconnecting removes the row: the highlight goes with it.
    await u.click(within(row).getByRole('button', { name: 'Disconnect LFO › Out' }));
    expect(highlighted()).toBeNull();
  });

  it('lists signal connections, including the FM index of FM wires', async () => {
    const { select, state, ids, fmEdge } = setup();
    select([ids.op]);
    expect(screen.getByTestId('inspector-port-input-pitch')).toHaveTextContent('Voices › Pitch');
    expect(screen.getByTestId('inspector-port-output-out')).toHaveTextContent('Output › In');
    const index = within(screen.getByTestId(`inspector-edge-${fmEdge}`)).getByRole('textbox', {
      name: /^FM index from Operator › Out/,
    });
    await user().clear(index);
    await user().type(index, '3.5{Enter}');
    expect(state().doc.graph.edges.find((e) => e.id === fmEdge)?.amount).toBe(3.5);
    select([ids.mod]);
    expect(screen.getByTestId('inspector-port-input-pitch')).toHaveTextContent('Not connected');
  });

  it('pins polyphony, showing what Auto resolves to; only where it is a choice', async () => {
    const { select, node, ids } = setup();
    select([ids.op]);
    const domain = screen.getByTestId('inspector-domain');
    expect(within(domain).getByRole('option', { name: 'Auto (Per voice)' })).toBeInTheDocument();
    await user().selectOptions(domain, 'global');
    expect(node(ids.op).domain).toBe('global');
    await user().selectOptions(domain, 'auto');
    expect(node(ids.op)).not.toHaveProperty('domain');

    select([ids.mod]);
    expect(screen.getByRole('option', { name: 'Auto (Shared)' })).toBeInTheDocument();
    // The LFO has its own Mode setting; Output, Scope and Voices have no choice.
    for (const id of [ids.lfo, ids.output, ids.scope, ids.voices]) {
      select([id]);
      expect(screen.queryByTestId('inspector-domain')).not.toBeInTheDocument();
    }
  });

  it('renames the node: Enter applies, Escape cancels, blank restores the type name', async () => {
    const { select, node, ids } = setup();
    select([ids.op]);
    const name = screen.getByRole('textbox', { name: 'Node name' });
    expect(name).toHaveAttribute('placeholder', 'Operator');
    await user().type(name, 'Carrier{Enter}');
    expect(node(ids.op).label).toBe('Carrier');
    await user().type(name, ' 2{Escape}');
    expect(name).toHaveValue('Carrier');
    await user().clear(name);
    await user().type(name, '{Enter}');
    expect(node(ids.op)).not.toHaveProperty('label');
  });

  it('edits a selected wire, and opens a Scope in the Scope panel', async () => {
    const { select, ids, lfoEdge } = setup();
    select([], [lfoEdge]);
    const wire = screen.getByTestId('inspector-wire');
    expect(wire).toHaveTextContent('LFO › Out');
    expect(wire).toHaveTextContent('Operator › Freq');

    useUiStore.setState({ bottomPanelOpen: false, bottomPanelView: 'keyboard' });
    select([ids.scope]);
    await user().click(screen.getByTestId('inspector-scope-open'));
    expect(useUiStore.getState()).toMatchObject({
      bottomPanelOpen: true,
      bottomPanelView: 'scope',
    });
  });
});
