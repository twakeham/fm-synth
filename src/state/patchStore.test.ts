import { beforeEach, describe, expect, it } from 'vitest';
import { findEdge, findNode } from '@/model/graph';
import { createPatchStore, selectDirty, type PatchStore } from './patchStore';

let store: PatchStore;
const state = () => store.getState();
const graph = () => state().doc.graph;

function add(type: string, x = 0) {
  const result = state().addNode(type, { x, y: 0 });
  if (!result.ok) throw new Error(`could not add ${type}`);
  return result.id;
}

beforeEach(() => {
  store = createPatchStore();
});

describe('patchStore', () => {
  it('starts with a single Output node', () => {
    expect(graph().nodes.map((n) => n.type)).toEqual(['output']);
  });

  it('adds nodes with defaults and refuses unknown types and extra singletons', () => {
    const id = add('operator');
    expect(findNode(graph(), id)?.params['ratio']).toBe(1);
    expect(state().addNode('nope', { x: 0, y: 0 })).toEqual({ ok: false, reason: 'unknown-type' });
    expect(state().addNode('output', { x: 0, y: 0 })).toEqual({ ok: false, reason: 'singleton' });
    add('keyboard');
    expect(state().addNode('keyboard', { x: 0, y: 0 })).toMatchObject({ ok: false });
  });

  it('adding Voices brings a Keyboard wired into it, unless the patch already has one', () => {
    const result = state().addNode('voices', { x: 500, y: 100 });
    if (!result.ok) throw new Error('could not add voices');
    const keyboard = findNode(graph(), result.companionId!);
    expect(keyboard).toMatchObject({ type: 'keyboard', position: { x: 260, y: 100 } });
    expect(graph().edges).toEqual([
      expect.objectContaining({
        source: { node: keyboard!.id, port: 'notes' },
        target: { node: result.id, port: 'notes' },
      }),
    ]);

    const other = createPatchStore();
    other.getState().addNode('keyboard', { x: 0, y: 0 });
    const second = other.getState().addNode('voices', { x: 0, y: 0 });
    expect(second).not.toHaveProperty('companionId');
    expect(other.getState().doc.graph.edges).toEqual([]);
  });

  it('connects valid requests, giving param-modulation edges a default amount', () => {
    const op = add('operator');
    const env = add('envelope');
    const output = graph().nodes[0]!.id;

    const audio = state().connect({
      source: { node: op, port: 'out' },
      target: { node: output, port: 'in' },
    });
    const mod = state().connect({
      source: { node: env, port: 'out' },
      target: { node: op, port: 'level' },
    });
    expect(audio.ok && mod.ok).toBe(true);
    expect(graph().edges).toHaveLength(2);
    expect(graph().edges[0]).not.toHaveProperty('amount');
    expect(graph().edges[1]?.amount).toBe(1);
  });

  it('sets modulation depth, clamped to the target range, and ignores audio edges', () => {
    const op = add('operator');
    const env = add('envelope');
    const output = graph().nodes[0]!.id;
    state().connect({ source: { node: env, port: 'out' }, target: { node: op, port: 'level' } });
    state().connect({ source: { node: op, port: 'out' }, target: { node: output, port: 'in' } });
    const [mod, audio] = graph().edges;

    state().setEdgeAmount(mod!.id, 0.25);
    expect(findEdge(graph(), mod!.id)?.amount).toBe(0.25);
    state().setEdgeAmount(mod!.id, -5);
    expect(findEdge(graph(), mod!.id)?.amount).toBe(-1);

    const before = graph();
    state().setEdgeAmount(audio!.id, 0.5);
    expect(graph()).toBe(before);
  });

  it('defaults new modulation edges to a depth within the target range', () => {
    const delay = add('delay');
    const lfo = add('lfo');
    state().connect({
      source: { node: lfo, port: 'out' },
      target: { node: delay, port: 'feedback' },
    });
    expect(graph().edges[0]?.amount).toBe(0.95);
  });

  it('leaves the graph untouched for invalid connections', () => {
    const kbd = add('voices');
    const before = graph();
    const result = state().connect({
      source: { node: kbd, port: 'gate' },
      target: { node: before.nodes[0]!.id, port: 'in' },
    });
    expect(result).toMatchObject({ ok: false, code: 'incompatible-types' });
    expect(graph()).toBe(before);
  });

  it('removes nodes with their edges and prunes the selection', () => {
    const op = add('operator');
    const output = graph().nodes[0]!.id;
    state().connect({ source: { node: op, port: 'out' }, target: { node: output, port: 'in' } });
    const edgeId = graph().edges[0]!.id;
    state().setSelection({ nodes: [op, output], edges: [edgeId] });

    state().removeElements({ nodes: [op] });
    expect(graph().nodes.map((n) => n.id)).toEqual([output]);
    expect(graph().edges).toEqual([]);
    expect(state().selection).toEqual({ nodes: [output], edges: [] });
  });

  it('disconnects edges', () => {
    const op = add('operator');
    const output = graph().nodes[0]!.id;
    state().connect({ source: { node: op, port: 'out' }, target: { node: output, port: 'in' } });
    const edgeId = graph().edges[0]!.id;
    state().disconnect([edgeId]);
    expect(findEdge(graph(), edgeId)).toBeUndefined();
  });

  it('coerces param values against the spec and ignores unknown params', () => {
    const op = add('operator');
    state().setParam(op, 'ratio', 1000);
    state().setParam(op, 'waveform', 'not-a-wave');
    const before = graph();
    state().setParam(op, 'unknown', 1);
    expect(findNode(graph(), op)?.params).toMatchObject({ ratio: 32, waveform: 'sine' });
    expect(graph()).toBe(before);
  });

  it('moves nodes and stamps the modified time on graph changes', () => {
    const op = add('operator');
    store.setState({ doc: { ...state().doc, meta: { created: 'x', modified: 'old' } } });
    state().moveNodes({ [op]: { x: 32, y: 48 } });
    expect(findNode(graph(), op)?.position).toEqual({ x: 32, y: 48 });
    expect(state().doc.meta.modified).not.toBe('old');
  });

  it('updates node data and renames the patch', () => {
    const note = add('comment');
    state().setNodeData(note, { text: 'hello' });
    state().rename('Bell');
    expect(findNode(graph(), note)?.data).toEqual({ text: 'hello' });
    expect(state().doc.name).toBe('Bell');
  });

  describe('save state', () => {
    it('starts clean and becomes dirty on edits, including renames', () => {
      expect(selectDirty(state())).toBe(false);
      expect(state().inLibrary).toBe(false);
      state().rename('Bell');
      expect(selectDirty(state())).toBe(true);
    });

    it('is clean again once saved, and dirty after the next edit', () => {
      add('operator');
      state().markSaved({ ...state().doc, meta: { ...state().doc.meta, modified: 'saved' } });
      expect(selectDirty(state())).toBe(false);
      expect(state().inLibrary).toBe(true);
      expect(state().doc.meta.modified).toBe('saved');
      add('gain');
      expect(selectDirty(state())).toBe(true);
    });

    it('keeps edits made while a save was in flight, as unsaved', () => {
      const saving = state().doc;
      const graphBefore = graph();
      state().rename('Renamed meanwhile');
      state().markSaved({ ...saving, id: 'patch-saved' });
      expect(state().doc.name).toBe('Renamed meanwhile');
      expect(state().doc.id).toBe('patch-saved');
      expect(graph()).toBe(graphBefore);
      expect(selectDirty(state())).toBe(true);
    });

    it('takes an explicit baseline (restored sessions)', () => {
      const restored = createPatchStore(state().doc, undefined, {
        baseline: 'something else',
        inLibrary: true,
      });
      expect(selectDirty(restored.getState())).toBe(true);
      expect(restored.getState().inLibrary).toBe(true);
    });
  });
});
