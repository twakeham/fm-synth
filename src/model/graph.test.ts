import { describe, expect, it } from 'vitest';
import * as ops from './graph';
import type { Graph, GraphEdge, GraphNode } from './types';

const node = (id: string, x = 0): GraphNode => ({
  id,
  type: 't',
  position: { x, y: 0 },
  params: { p: 1 },
});
const edge = (id: string, from: string, to: string): GraphEdge => ({
  id,
  source: { node: from, port: 'out' },
  target: { node: to, port: 'in' },
});

function sample(): Graph {
  return {
    nodes: [node('a'), node('b'), node('c')],
    edges: [edge('ab', 'a', 'b'), edge('bc', 'b', 'c')],
  };
}

describe('graph operations', () => {
  it('adds nodes and rejects duplicate ids', () => {
    const g = ops.addNode(ops.emptyGraph(), node('a'));
    expect(g.nodes.map((n) => n.id)).toEqual(['a']);
    expect(() => ops.addNode(g, node('a'))).toThrow(/already exists/);
  });

  it('removes nodes together with their attached edges', () => {
    const g = ops.removeNodes(sample(), ['b']);
    expect(g.nodes.map((n) => n.id)).toEqual(['a', 'c']);
    expect(g.edges).toEqual([]);
  });

  it('moves only the given nodes and preserves identity of the rest', () => {
    const before = sample();
    const after = ops.moveNodes(before, { b: { x: 10, y: 20 } });
    expect(ops.findNode(after, 'b')?.position).toEqual({ x: 10, y: 20 });
    expect(after.nodes[0]).toBe(before.nodes[0]);
    expect(after.edges).toBe(before.edges);
  });

  it('renames nodes, with blank names clearing the label', () => {
    const named = ops.setNodeLabel(sample(), 'a', '  Carrier ');
    expect(ops.findNode(named, 'a')?.label).toBe('Carrier');
    expect(ops.setNodeLabel(named, 'a', 'Carrier')).toBe(named);
    expect(ops.findNode(ops.setNodeLabel(named, 'a', ' '), 'a')).not.toHaveProperty('label');
  });

  it('pins node domains, with auto clearing the pin', () => {
    const pinned = ops.setNodeDomain(sample(), 'a', 'voice');
    expect(ops.findNode(pinned, 'a')?.domain).toBe('voice');
    expect(ops.findNode(ops.setNodeDomain(pinned, 'a', 'auto'), 'a')).not.toHaveProperty('domain');
    const before = sample();
    expect(ops.setNodeDomain(before, 'a', 'auto')).toBe(before);
  });

  it('adds and removes edges', () => {
    let g = ops.addEdge(sample(), edge('ac', 'a', 'c'));
    expect(() => ops.addEdge(g, edge('ac', 'a', 'c'))).toThrow(/already exists/);
    g = ops.removeEdges(g, ['ab', 'ac']);
    expect(g.edges.map((e) => e.id)).toEqual(['bc']);
  });

  it('sets params and node data immutably', () => {
    const before = sample();
    const withParam = ops.setNodeParam(before, 'a', 'p', 5);
    expect(ops.findNode(withParam, 'a')?.params['p']).toBe(5);
    expect(ops.findNode(before, 'a')?.params['p']).toBe(1);

    const withData = ops.updateNodeData(withParam, 'a', { text: 'hi' });
    expect(ops.findNode(withData, 'a')?.data).toEqual({ text: 'hi' });
  });

  it('sets edge amounts', () => {
    const g = ops.setEdgeAmount(sample(), 'ab', 0.5);
    expect(ops.findEdge(g, 'ab')?.amount).toBe(0.5);
  });

  it('returns the same graph instance for no-op changes', () => {
    const g = sample();
    expect(ops.removeNodes(g, ['missing'])).toBe(g);
    expect(ops.removeEdges(g, ['missing'])).toBe(g);
    expect(ops.moveNodes(g, { a: { x: 0, y: 0 } })).toBe(g);
    expect(ops.setNodeParam(g, 'a', 'p', 1)).toBe(g);
    expect(ops.setNodeParam(g, 'missing', 'p', 2)).toBe(g);
    const amounted = ops.setEdgeAmount(g, 'ab', 1);
    expect(ops.setEdgeAmount(amounted, 'ab', 1)).toBe(amounted);
  });

  it('queries edges into and out of a node, optionally by port', () => {
    const g = sample();
    expect(ops.edgesInto(g, 'b').map((e) => e.id)).toEqual(['ab']);
    expect(ops.edgesFrom(g, 'b', 'out').map((e) => e.id)).toEqual(['bc']);
    expect(ops.edgesFrom(g, 'b', 'other')).toEqual([]);
  });
});
