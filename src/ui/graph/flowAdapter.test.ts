import { describe, expect, it } from 'vitest';
import type { Graph } from '@/model/types';
import { nodeRegistry } from '@/nodes/registry';
import {
  connectionToRequest,
  fromFlow,
  toFlowEdges,
  toFlowNode,
  toFlowNodeCached,
} from './flowAdapter';

function sampleGraph(): Graph {
  const kbd = nodeRegistry.createNode('keyboard', { x: 0, y: 0 }, 'kbd');
  const op = nodeRegistry.createNode('operator', { x: 240, y: 16 }, 'op');
  const env = nodeRegistry.createNode('envelope', { x: 240, y: 300 }, 'env');
  const note = nodeRegistry.createNode('comment', { x: 0, y: 400 }, 'note');
  return {
    nodes: [kbd, op, env, note],
    edges: [
      { id: 'e1', source: { node: 'kbd', port: 'pitch' }, target: { node: 'op', port: 'pitch' } },
      {
        id: 'e2',
        source: { node: 'env', port: 'out' },
        target: { node: 'op', port: 'level' },
        amount: 0.5,
      },
    ],
  };
}

describe('flowAdapter', () => {
  it('round-trips a graph through React Flow nodes and edges', () => {
    const graph = sampleGraph();
    const nodes = graph.nodes.map((n) => toFlowNode(n, false, undefined));
    const edges = toFlowEdges(graph, []);
    expect(fromFlow(nodes, edges)).toEqual(graph);
  });

  it('takes positions from the flow nodes when converting back', () => {
    const graph = sampleGraph();
    const nodes = graph.nodes.map((n) => ({
      ...toFlowNode(n, false, undefined),
      position: { x: 5, y: 6 },
    }));
    expect(fromFlow(nodes, []).nodes.every((n) => n.position.x === 5 && n.position.y === 6)).toBe(
      true,
    );
  });

  it('chooses the node component and carries selection and measured size', () => {
    const [kbd, , , note] = sampleGraph().nodes;
    const flow = toFlowNode(kbd!, true, { measured: { width: 200, height: 120 }, dragging: true });
    expect(flow).toMatchObject({
      type: 'synth',
      selected: true,
      measured: { width: 200, height: 120 },
      dragging: true,
    });
    expect(toFlowNode(note!, false, undefined).type).toBe('comment');
  });

  it('types edges by source port and flags parameter modulation', () => {
    const edges = toFlowEdges(sampleGraph(), ['e2']);
    expect(edges[0]).toMatchObject({
      sourceHandle: 'pitch',
      targetHandle: 'pitch',
      selected: false,
      data: { portType: 'pitch', modulation: false },
    });
    expect(edges[1]).toMatchObject({
      selected: true,
      data: { portType: 'control', modulation: true, amountSpec: { min: -1, max: 1 } },
    });
    expect(edges[0]?.data).not.toHaveProperty('amountSpec');
  });

  it('reuses cached flow nodes while the graph node and view state are unchanged', () => {
    const [kbd] = sampleGraph().nodes;
    const view = { measured: { width: 1, height: 1 } };
    const first = toFlowNodeCached(kbd!, false, view);
    expect(toFlowNodeCached(kbd!, false, view)).toBe(first);
    expect(toFlowNodeCached(kbd!, true, view)).not.toBe(first);
    expect(toFlowNodeCached({ ...kbd! }, true, view)).not.toBe(first);
  });

  it('converts connections to requests, rejecting handle-less ones', () => {
    expect(
      connectionToRequest({ source: 'a', sourceHandle: 'out', target: 'b', targetHandle: 'in' }),
    ).toEqual({ source: { node: 'a', port: 'out' }, target: { node: 'b', port: 'in' } });
    expect(
      connectionToRequest({ source: 'a', sourceHandle: null, target: 'b', targetHandle: 'in' }),
    ).toBeNull();
  });
});
