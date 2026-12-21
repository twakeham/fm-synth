import { describe, expect, it } from 'vitest';
import type { Graph } from '@/model/types';
import { nodeRegistry } from '@/nodes/registry';
import { compileGraph } from './compiler';

function graph(): Graph {
  const op = nodeRegistry.createNode('operator', { x: 0, y: 0 }, 'op');
  const out = nodeRegistry.createNode('output', { x: 100, y: 0 }, 'out');
  const note = nodeRegistry.createNode('comment', { x: 0, y: 200 }, 'note');
  return {
    nodes: [{ ...op, params: { ratio: 2 } }, out, note],
    edges: [
      { id: 'audio', source: { node: 'op', port: 'out' }, target: { node: 'out', port: 'in' } },
      {
        id: 'missing',
        source: { node: 'ghost', port: 'out' },
        target: { node: 'out', port: 'in' },
      },
      { id: 'bad-port', source: { node: 'op', port: 'nope' }, target: { node: 'out', port: 'in' } },
    ],
  };
}

describe('compileGraph', () => {
  it('keeps only nodes that produce audio', () => {
    expect([...compileGraph(graph()).nodes.keys()]).toEqual(['op', 'out']);
  });

  it('fills in default params and drops view data', () => {
    const op = compileGraph(graph()).nodes.get('op')!;
    expect(op).toEqual({
      id: 'op',
      type: 'operator',
      params: expect.objectContaining({ ratio: 2, level: 1 }),
    });
    expect(op).not.toHaveProperty('position');
  });

  it('keeps only edges between audio nodes with valid, compatible ports', () => {
    const edges = compileGraph(graph()).edges;
    expect([...edges.keys()]).toEqual(['audio']);
    expect(edges.get('audio')?.amount).toBe(1);
  });

  it('keeps edges into inputs that accept extra types (gate into a scope)', () => {
    const g = graph();
    g.nodes.push(nodeRegistry.createNode('keyboard', { x: 0, y: 0 }, 'kb'));
    g.nodes.push(nodeRegistry.createNode('scope', { x: 0, y: 0 }, 'sc'));
    g.edges = [
      { id: 'gate', source: { node: 'kb', port: 'gate' }, target: { node: 'sc', port: 'in1' } },
    ];
    expect([...compileGraph(g).edges.keys()]).toEqual(['gate']);
  });

  it('drops edges with incompatible port types (e.g. from hand-edited patches)', () => {
    const g = graph();
    g.edges = [
      { id: 'x', source: { node: 'op', port: 'out' }, target: { node: 'op', port: 'pitch' } },
    ];
    expect(compileGraph(g).edges.size).toBe(0);
  });
});
