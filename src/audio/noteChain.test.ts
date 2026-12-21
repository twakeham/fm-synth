import { describe, expect, it } from 'vitest';
import type { Graph, GraphEdge, GraphNode } from '@/model/types';
import { nodeRegistry } from '@/nodes/registry';
import { compileNoteChain } from './noteChain';

const n = (type: string, id: string, params = {}): GraphNode => {
  const node = nodeRegistry.createNode(type, { x: 0, y: 0 }, id);
  return { ...node, params: { ...node.params, ...params } };
};
const e = (from: string, to: string): GraphEdge => {
  const [sn, sp] = from.split('.') as [string, string];
  const [tn, tp] = to.split('.') as [string, string];
  return { id: `${from}>${to}`, source: { node: sn, port: sp }, target: { node: tn, port: tp } };
};
const ids = (g: Graph) => compileNoteChain(g).map((c) => c.id);

describe('compileNoteChain', () => {
  it('is empty without a Keyboard, or when its Notes input is unconnected', () => {
    expect(ids({ nodes: [n('chord', 'ch')], edges: [] })).toEqual([]);
    expect(ids({ nodes: [n('keyboard', 'kb'), n('chord', 'ch')], edges: [] })).toEqual([]);
  });

  it('walks upstream from the Keyboard, listing processors in processing order', () => {
    const g: Graph = {
      nodes: [n('keyboard', 'kb'), n('chord', 'a'), n('chord', 'b'), n('chord', 'loose')],
      edges: [e('a.out', 'b.in'), e('b.out', 'kb.notes')],
    };
    expect(ids(g)).toEqual(['a', 'b']);
  });

  it('includes full params', () => {
    const g: Graph = {
      nodes: [n('keyboard', 'kb'), n('chord', 'ch', { shape: 'minor' })],
      edges: [e('ch.out', 'kb.notes')],
    };
    expect(compileNoteChain(g)[0]?.params).toMatchObject({ shape: 'minor', inversion: 0 });
  });

  it('stops at loops', () => {
    const g: Graph = {
      nodes: [n('keyboard', 'kb'), n('chord', 'a'), n('chord', 'b')],
      edges: [e('a.out', 'b.in'), e('b.out', 'a.in'), e('b.out', 'kb.notes')],
    };
    expect(ids(g)).toEqual(['a', 'b']);
  });
});
