import { describe, expect, it } from 'vitest';
import {
  EMPTY_COMPILED_GRAPH,
  type CompiledEdge,
  type CompiledGraph,
  type CompiledNode,
} from './compiler';
import { diffGraphs } from './diff';

const node = (
  id: string,
  params: CompiledNode['params'] = { a: 1 },
  type = 'osc',
  domain: CompiledNode['domain'] = 'global',
): CompiledNode => ({
  id,
  type,
  params,
  domain,
});
const edge = (id: string, from: string, to: string, amount = 1, port = 'in'): CompiledEdge => ({
  id,
  source: { node: from, port: 'out' },
  target: { node: to, port },
  amount,
});
const graph = (
  nodes: CompiledNode[],
  edges: CompiledEdge[] = [],
  voiceCount = 0,
): CompiledGraph => ({
  nodes: new Map(nodes.map((n) => [n.id, n])),
  edges: new Map(edges.map((e) => [e.id, e])),
  voiceCount,
});

const kinds = (prev: CompiledGraph, next: CompiledGraph) => diffGraphs(prev, next).map((o) => o.op);

describe('diffGraphs', () => {
  it('builds everything from empty, nodes before edges', () => {
    const next = graph([node('a'), node('b')], [edge('ab', 'a', 'b')]);
    expect(kinds(EMPTY_COMPILED_GRAPH, next)).toEqual(['addNode', 'addNode', 'addEdge']);
  });

  it('produces no ops for identical graphs', () => {
    const g = graph([node('a'), node('b')], [edge('ab', 'a', 'b')]);
    expect(diffGraphs(g, graph([node('a'), node('b')], [edge('ab', 'a', 'b')]))).toEqual([]);
  });

  it('emits only changed params', () => {
    const prev = graph([node('a', { x: 1, y: 2 })]);
    const next = graph([node('a', { x: 1, y: 3 })]);
    expect(diffGraphs(prev, next)).toEqual([
      { op: 'setParam', nodeId: 'a', paramId: 'y', value: 3 },
    ]);
  });

  it('removes edges before nodes when deleting', () => {
    const prev = graph([node('a'), node('b')], [edge('ab', 'a', 'b')]);
    expect(diffGraphs(prev, graph([node('b')]))).toEqual([
      { op: 'removeEdge', id: 'ab' },
      { op: 'removeNode', id: 'a' },
    ]);
  });

  it('adds and removes edges independently of nodes', () => {
    const nodes = [node('a'), node('b'), node('c')];
    const prev = graph(nodes, [edge('ab', 'a', 'b')]);
    const next = graph(nodes, [edge('ac', 'a', 'c')]);
    expect(diffGraphs(prev, next)).toEqual([
      { op: 'removeEdge', id: 'ab' },
      { op: 'addEdge', edge: edge('ac', 'a', 'c') },
    ]);
  });

  it('updates edge amounts in place', () => {
    const nodes = [node('a'), node('b')];
    expect(
      diffGraphs(
        graph(nodes, [edge('ab', 'a', 'b', 1)]),
        graph(nodes, [edge('ab', 'a', 'b', 0.25)]),
      ),
    ).toEqual([{ op: 'setEdgeAmount', id: 'ab', amount: 0.25 }]);
  });

  it('reconnects an edge whose endpoints changed under the same id', () => {
    const nodes = [node('a'), node('b')];
    const ops = kinds(
      graph(nodes, [edge('e', 'a', 'b', 1, 'in')]),
      graph(nodes, [edge('e', 'a', 'b', 1, 'fm')]),
    );
    expect(ops).toEqual(['removeEdge', 'addEdge']);
  });

  it('recreates a node whose type changed, along with its edges', () => {
    const prev = graph([node('a'), node('b')], [edge('ab', 'a', 'b')]);
    const next = graph([node('a', { a: 1 }, 'noise'), node('b')], [edge('ab', 'a', 'b')]);
    expect(kinds(prev, next)).toEqual(['removeEdge', 'removeNode', 'addNode', 'addEdge']);
  });

  it('recreates a node whose domain changed, along with its edges', () => {
    const prev = graph([node('a'), node('b')], [edge('ab', 'a', 'b')], 4);
    const next = graph([node('a', { a: 1 }, 'osc', 'voice'), node('b')], [edge('ab', 'a', 'b')], 4);
    expect(kinds(prev, next)).toEqual(['removeEdge', 'removeNode', 'addNode', 'addEdge']);
  });

  it('recreates only voice nodes when the voice count changes', () => {
    const nodes = [node('v', { a: 1 }, 'osc', 'voice'), node('g')];
    const ops = diffGraphs(
      graph(nodes, [edge('vg', 'v', 'g')], 8),
      graph(nodes, [edge('vg', 'v', 'g')], 4),
    );
    expect(ops.map((o) => o.op)).toEqual(['removeEdge', 'removeNode', 'addNode', 'addEdge']);
    expect(ops.find((o) => o.op === 'addNode')).toMatchObject({ node: { id: 'v' } });
  });
});
