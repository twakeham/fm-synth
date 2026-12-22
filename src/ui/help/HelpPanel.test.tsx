import { act, render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { nodeRegistry } from '@/nodes/registry';
import { createPatchStore } from '@/state/patchStore';
import { PatchStoreContext } from '@/state/patchStores';
import { HelpPanel } from './HelpPanel';

/** Keyboard → Voices → Operator (modulated by an LFO at depth 5 Hz) → Output. */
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
  const lfo = add('lfo');
  state().connect({ source: { node: voices, port: 'pitch' }, target: { node: op, port: 'pitch' } });
  state().connect({ source: { node: op, port: 'out' }, target: { node: output, port: 'in' } });
  state().connect({ source: { node: lfo, port: 'out' }, target: { node: op, port: 'frequency' } });
  const lfoEdge = state().doc.graph.edges.at(-1)!;
  state().setEdgeAmount(lfoEdge.id, 5);
  state().setParam(op, 'mode', 'fixed');

  render(
    <PatchStoreContext.Provider value={store}>
      <HelpPanel />
    </PatchStoreContext.Provider>,
  );
  const select = (nodes: string[], edges: string[] = []) =>
    act(() => state().setSelection({ nodes, edges }));
  return { select, add, ids: { voices, op, lfo, output }, lfoEdge };
}

describe('HelpPanel', () => {
  it('shows the patching guide when nothing is selected', () => {
    setup();
    expect(screen.getByTestId('help-guide')).toHaveTextContent('Patching basics');
    expect(screen.getByTestId('help-port-type-gate')).toHaveTextContent(
      'Connects to: Control, Gate',
    );
  });

  it('follows the selected node: summary, live connections, values and options', () => {
    const { select, ids } = setup();
    select([ids.op]);
    const help = screen.getByTestId('node-help');
    expect(within(help).getByRole('heading', { name: 'Operator' })).toBeInTheDocument();
    expect(help).toHaveTextContent('The building block of FM synthesis');
    expect(screen.getByTestId('help-input-pitch')).toHaveTextContent('← Voices › Pitch');
    expect(screen.getByTestId('help-input-fm')).toHaveTextContent('Not connected');
    expect(screen.getByTestId('help-output-out')).toHaveTextContent('→ Output › In');

    const freq = screen.getByTestId('help-param-frequency');
    expect(freq).toHaveTextContent('1.00 Hz – 20.0 kHz · default 440 Hz');
    expect(freq).toHaveTextContent('← LFO › Out (depth 5.00 Hz)');
    const mode = screen.getByTestId('help-param-mode');
    expect(mode.querySelector('[aria-current="true"]')).toHaveTextContent(/^Fixed/);
    expect(mode).toHaveTextContent('Frequency = Freq in Hz');
    expect(screen.getByTestId('help-domain')).toHaveTextContent('Per voice');
  });

  it('flags nodes whose audio isn’t built yet', () => {
    // Every shipped node makes sound now, so register one that doesn't.
    const silent = { ...nodeRegistry.get('gain')!, type: 'test-silent', label: 'Silent' };
    delete silent.createAudio;
    nodeRegistry.register(silent);
    const { select, add, ids } = setup();
    select([add('test-silent')]);
    expect(screen.getByTestId('help-unbuilt')).toBeInTheDocument();
    select([ids.lfo]);
    expect(screen.queryByTestId('help-unbuilt')).not.toBeInTheDocument();
  });

  it('explains a selected wire, and asks for one node when several are selected', () => {
    const { select, ids, lfoEdge } = setup();
    select([], [lfoEdge.id]);
    expect(screen.getByTestId('edge-help')).toHaveTextContent('LFO › Out → Operator › Freq');
    expect(screen.getByTestId('edge-help')).toHaveTextContent('Current depth 5.00 Hz');
    select([ids.op, ids.lfo]);
    expect(screen.getByTestId('help-multiple')).toHaveTextContent('2 nodes selected');
  });
});
