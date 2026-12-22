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
const ids = (g: Graph) => compileNoteChain(g)?.map((c) => c.id) ?? null;

describe('compileNoteChain', () => {
  it('connects a Keyboard wired straight into Voices, with no processors', () => {
    const g: Graph = {
      nodes: [n('keyboard', 'keys'), n('voices', 'v')],
      edges: [e('keys.notes', 'v.notes')],
    };
    expect(ids(g)).toEqual([]);
  });

  it('lists the processors between the Keyboard and Voices, in processing order', () => {
    const g: Graph = {
      nodes: [
        n('keyboard', 'keys'),
        n('voices', 'v'),
        n('chord', 'a'),
        n('arp', 'b'),
        n('chord', 'loose'),
      ],
      edges: [e('keys.notes', 'a.in'), e('a.out', 'b.in'), e('b.out', 'v.notes')],
    };
    expect(ids(g)).toEqual(['a', 'b']);
  });

  it('is not connected without Voices, a Keyboard, or an unbroken chain between them', () => {
    expect(ids({ nodes: [n('keyboard', 'keys')], edges: [] })).toBeNull();
    expect(ids({ nodes: [n('keyboard', 'keys'), n('voices', 'v')], edges: [] })).toBeNull();
    const broken: Graph = {
      nodes: [n('keyboard', 'keys'), n('voices', 'v'), n('chord', 'a')],
      edges: [e('a.out', 'v.notes')],
    };
    expect(ids(broken)).toBeNull();
  });

  it('includes full params', () => {
    const g: Graph = {
      nodes: [n('keyboard', 'keys'), n('voices', 'v'), n('chord', 'ch', { shape: 'minor' })],
      edges: [e('keys.notes', 'ch.in'), e('ch.out', 'v.notes')],
    };
    expect(compileNoteChain(g)?.[0]?.params).toMatchObject({ shape: 'minor', inversion: 0 });
  });

  it('stops at loops', () => {
    const g: Graph = {
      nodes: [n('voices', 'v'), n('chord', 'a'), n('chord', 'b')],
      edges: [e('a.out', 'b.in'), e('b.out', 'a.in'), e('b.out', 'v.notes')],
    };
    expect(ids(g)).toBeNull();
  });
});
