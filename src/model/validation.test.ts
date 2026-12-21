import { describe, expect, it } from 'vitest';
import { addEdge } from './graph';
import type { Graph, GraphNode, NodePorts, PortResolver } from './types';
import { validateConnection, type ConnectionRequest } from './validation';

// A tiny fake registry keeps these tests independent of real node definitions.
const PORTS: Record<string, NodePorts> = {
  osc: {
    inputs: [
      { id: 'pitch', label: 'Pitch', type: 'pitch' },
      { id: 'fm', label: 'FM', type: 'audio' },
      { id: 'feedback', label: 'Feedback', type: 'control', param: 'feedback', feedback: true },
    ],
    outputs: [{ id: 'out', label: 'Out', type: 'audio' }],
  },
  delay: {
    inputs: [{ id: 'in', label: 'In', type: 'audio', feedback: true }],
    outputs: [{ id: 'out', label: 'Out', type: 'audio' }],
  },
  probe: {
    inputs: [{ id: 'in', label: 'In', type: 'audio', accepts: ['gate'] }],
    outputs: [],
  },
  kbd: {
    inputs: [{ id: 'notes', label: 'Notes', type: 'notes' }],
    outputs: [
      { id: 'pitch', label: 'Pitch', type: 'pitch' },
      { id: 'gate', label: 'Gate', type: 'gate' },
    ],
  },
  chord: {
    inputs: [{ id: 'in', label: 'Notes in', type: 'notes' }],
    outputs: [{ id: 'out', label: 'Notes', type: 'notes' }],
  },
};
const resolve: PortResolver = (n) => PORTS[n.type];

const n = (id: string, type: string): GraphNode => ({
  id,
  type,
  position: { x: 0, y: 0 },
  params: {},
});
const req = (from: string, out: string, to: string, input: string): ConnectionRequest => ({
  source: { node: from, port: out },
  target: { node: to, port: input },
});

function graphWith(...edges: ConnectionRequest[]): Graph {
  let g: Graph = {
    nodes: [
      n('k', 'kbd'),
      n('a', 'osc'),
      n('b', 'osc'),
      n('c', 'osc'),
      n('d', 'delay'),
      n('p', 'probe'),
      n('x', 'chord'),
      n('y', 'chord'),
    ],
    edges: [],
  };
  edges.forEach((e, i) => (g = addEdge(g, { id: `e${i}`, ...e })));
  return g;
}

const check = (g: Graph, r: ConnectionRequest) => validateConnection(g, resolve, r);
const code = (g: Graph, r: ConnectionRequest) => {
  const result = check(g, r);
  return result.ok ? 'ok' : result.code;
};

describe('validateConnection', () => {
  it('accepts a compatible output → input connection and returns both ports', () => {
    const result = check(graphWith(), req('k', 'pitch', 'a', 'pitch'));
    expect(result).toMatchObject({
      ok: true,
      sourcePort: { id: 'pitch' },
      targetPort: { id: 'pitch' },
    });
  });

  it('rejects unknown nodes and ports, including wrong direction', () => {
    const g = graphWith();
    expect(code(g, req('zzz', 'out', 'a', 'fm'))).toBe('unknown-node');
    expect(code(g, req('a', 'nope', 'b', 'fm'))).toBe('unknown-port');
    expect(code(g, req('a', 'fm', 'b', 'out'))).toBe('unknown-port');
  });

  it('rejects incompatible port types with a readable message', () => {
    const result = check(graphWith(), req('k', 'gate', 'a', 'fm'));
    expect(result).toEqual({
      ok: false,
      code: 'incompatible-types',
      message: "Gate outputs can't connect to audio inputs.",
    });
  });

  it('lets an input accept extra source types beyond the matrix', () => {
    expect(code(graphWith(), req('k', 'gate', 'p', 'in'))).toBe('ok');
    expect(code(graphWith(), req('k', 'pitch', 'p', 'in'))).toBe('incompatible-types');
  });

  it('rejects duplicates but allows several sources into one input', () => {
    const g = graphWith(req('a', 'out', 'c', 'fm'));
    expect(code(g, req('a', 'out', 'c', 'fm'))).toBe('duplicate');
    expect(code(g, req('b', 'out', 'c', 'fm'))).toBe('ok');
  });

  it('rejects loops through ordinary inputs', () => {
    expect(code(graphWith(), req('a', 'out', 'a', 'fm'))).toBe('cycle');
    const chain = graphWith(req('a', 'out', 'b', 'fm'), req('b', 'out', 'c', 'fm'));
    expect(code(chain, req('c', 'out', 'a', 'fm'))).toBe('cycle');
  });

  it('lets a Notes input take only one connection, so note chains stay linear', () => {
    const g = graphWith(req('x', 'out', 'k', 'notes'));
    expect(check(g, req('y', 'out', 'k', 'notes'))).toMatchObject({
      ok: false,
      code: 'occupied',
      message: expect.stringMatching(/^Notes inputs take one connection/),
    });
    expect(code(g, req('y', 'out', 'x', 'in'))).toBe('ok');
    expect(code(g, req('a', 'out', 'k', 'notes'))).toBe('incompatible-types');
  });

  it('allows loops that close through a feedback input', () => {
    expect(code(graphWith(), req('a', 'out', 'a', 'feedback'))).toBe('ok');
    const chain = graphWith(req('a', 'out', 'b', 'fm'));
    expect(code(chain, req('b', 'out', 'a', 'feedback'))).toBe('ok');
  });

  it('treats an existing feedback edge as breaking the loop', () => {
    // a → d(in, feedback) → b → a: the edge into the delay already breaks the cycle.
    const g = graphWith(req('a', 'out', 'd', 'in'), req('d', 'out', 'b', 'fm'));
    expect(code(g, req('b', 'out', 'a', 'fm'))).toBe('ok');
  });

  it('allows unrelated branches that merely share nodes (diamonds)', () => {
    const g = graphWith(req('a', 'out', 'b', 'fm'), req('a', 'out', 'c', 'fm'));
    expect(code(g, req('b', 'out', 'c', 'fm'))).toBe('ok');
  });
});
