import { describe, expect, it } from 'vitest';
import { createPatchDoc } from '@/model/patch';
import type { Graph } from '@/model/types';
import { splitKeyboardIntoVoices } from './migrations';
import { parsePatch } from './schema';

const node = (id: string, type: string, x = 0, params = {}) => ({
  id,
  type,
  position: { x, y: 50 },
  params,
});
const edge = (from: string, to: string) => {
  const [sn, sp] = from.split('.') as [string, string];
  const [tn, tp] = to.split('.') as [string, string];
  return { id: `${from}>${to}`, source: { node: sn, port: sp }, target: { node: tn, port: tp } };
};

/** A v1 document (the Keyboard was also the voice node). */
const v1 = (graph: Graph) => ({ ...createPatchDoc({ name: 'Old', graph }), schemaVersion: 1 });

const graphOf = (doc: Record<string, unknown>) => doc['graph'] as Graph;

describe('v1 → v2: Keyboard split into Keyboard → Voices', () => {
  it('turns the old Keyboard into Voices and wires a new Keyboard into it', () => {
    const old = v1({
      nodes: [
        node('kb', 'keyboard', 300, { voices: 4, transpose: 12 }),
        node('op', 'operator', 600),
      ],
      edges: [edge('kb.pitch', 'op.pitch')],
    });
    const { nodes, edges } = graphOf(splitKeyboardIntoVoices(old));
    expect(nodes.find((n) => n.id === 'kb')).toMatchObject({
      type: 'voices',
      params: { voices: 4, transpose: 12 },
    });
    expect(nodes.find((n) => n.type === 'keyboard')).toMatchObject({
      id: 'kb-keys',
      position: { x: 60, y: 50 },
    });
    expect(edges).toContainEqual(edge('kb.pitch', 'op.pitch'));
    expect(edges).toContainEqual(
      expect.objectContaining({
        source: { node: 'kb-keys', port: 'notes' },
        target: { node: 'kb', port: 'notes' },
      }),
    );
  });

  it('feeds the new Keyboard into the start of an existing note chain', () => {
    const old = v1({
      nodes: [node('kb', 'keyboard', 600), node('ch', 'chord', 300), node('arp', 'arp', 450)],
      edges: [edge('ch.out', 'arp.in'), edge('arp.out', 'kb.notes')],
    });
    const { nodes, edges } = graphOf(splitKeyboardIntoVoices(old));
    expect(nodes.find((n) => n.type === 'keyboard')?.position).toEqual({ x: 60, y: 50 });
    expect(edges).toContainEqual(
      expect.objectContaining({
        source: { node: 'kb-keys', port: 'notes' },
        target: { node: 'ch', port: 'in' },
      }),
    );
    expect(edges).toHaveLength(3);
  });

  it('leaves patches without a Keyboard (and odd documents) alone', () => {
    const plain = v1({ nodes: [node('op', 'operator')], edges: [] });
    expect(splitKeyboardIntoVoices(plain)).toBe(plain);
    expect(splitKeyboardIntoVoices({ graph: 'nope' })).toEqual({ graph: 'nope' });
  });

  it('runs automatically when a v1 patch is loaded', () => {
    const doc = parsePatch(
      v1({
        nodes: [node('kb', 'keyboard'), node('op', 'operator')],
        edges: [edge('kb.pitch', 'op.pitch')],
      }),
    );
    expect(doc.schemaVersion).toBe(2);
    expect(doc.graph.nodes.map((n) => n.type).sort()).toEqual(['keyboard', 'operator', 'voices']);
  });
});
