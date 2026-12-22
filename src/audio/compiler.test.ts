import { describe, expect, it } from 'vitest';
import type { Graph, GraphEdge, GraphNode } from '@/model/types';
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
      domain: 'global',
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
    g.nodes.push(nodeRegistry.createNode('voices', { x: 0, y: 0 }, 'kb'));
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

describe('compileGraph: voice domains', () => {
  const at = { x: 0, y: 0 };
  const n = (type: string, id: string, extra: Partial<GraphNode> = {}): GraphNode => ({
    ...nodeRegistry.createNode(type, at, id),
    ...extra,
  });
  const e = (from: string, to: string): GraphEdge => {
    const [sn, sp] = from.split('.') as [string, string];
    const [tn, tp] = to.split('.') as [string, string];
    return { id: `${from}>${to}`, source: { node: sn, port: sp }, target: { node: tn, port: tp } };
  };
  const domains = (g: Graph) =>
    Object.fromEntries([...compileGraph(g).nodes.values()].map((c) => [c.id, c.domain]));

  it('has no voices without a Voices node: everything is global', () => {
    const g: Graph = {
      nodes: [n('operator', 'op'), n('output', 'out')],
      edges: [e('op.out', 'out.in')],
    };
    expect(domains(g)).toEqual({ op: 'global', out: 'global' });
    expect(compileGraph(g).voiceCount).toBe(0);
  });

  it('makes everything downstream of the Voices node per-voice, up to global nodes', () => {
    const g: Graph = {
      nodes: [
        n('voices', 'kb'),
        n('envelope', 'env'),
        n('operator', 'op'),
        n('gain', 'vca'),
        n('scope', 'sc'),
        n('gain', 'post'),
        n('output', 'out'),
        n('operator', 'drone'),
      ],
      edges: [
        e('kb.pitch', 'op.pitch'),
        e('kb.gate', 'env.gate'),
        e('op.out', 'vca.in'),
        e('env.out', 'vca.gain'),
        e('vca.out', 'sc.in1'),
        e('sc.out1', 'post.in'),
        e('post.out', 'out.in'),
        e('drone.out', 'vca.in'),
      ],
    };
    expect(domains(g)).toEqual({
      kb: 'voice',
      env: 'voice',
      op: 'voice',
      vca: 'voice',
      sc: 'global',
      post: 'global',
      out: 'global',
      drone: 'global',
    });
    expect(compileGraph(g).voiceCount).toBe(8);
  });

  it('takes the voice count from the Voices node', () => {
    const g: Graph = {
      nodes: [n('voices', 'kb', { params: { voices: 3 } }), n('operator', 'op')],
      edges: [e('kb.pitch', 'op.pitch')],
    };
    expect(compileGraph(g).voiceCount).toBe(3);
  });

  it('honours explicit domains on nodes', () => {
    const g: Graph = {
      nodes: [
        n('voices', 'kb'),
        n('operator', 'shared', { domain: 'global' }),
        n('operator', 'pinned', { domain: 'voice' }),
      ],
      edges: [e('kb.pitch', 'shared.pitch')],
    };
    expect(domains(g)).toEqual({ kb: 'voice', shared: 'global', pinned: 'voice' });
  });

  it("takes a node's domain from its domain param (LFO Shared/Per voice) unless pinned", () => {
    const g: Graph = {
      nodes: [
        n('voices', 'kb'),
        n('lfo', 'shared'),
        n('lfo', 'perVoice', { params: { domain: 'voice' } }),
        n('lfo', 'pinned', { params: { domain: 'voice' }, domain: 'global' }),
        n('operator', 'op'),
      ],
      edges: [e('kb.gate', 'shared.sync'), e('perVoice.out', 'op.level')],
    };
    // Per voice also makes everything the LFO feeds per voice.
    expect(domains(g)).toEqual({
      kb: 'voice',
      shared: 'global',
      perVoice: 'voice',
      pinned: 'global',
      op: 'voice',
    });
  });
});
