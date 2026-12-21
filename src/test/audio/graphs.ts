import { AudioGraphRuntime } from '@/audio/runtime';
import type { Graph, GraphEdge, GraphNode, ParamValue } from '@/model/types';
import { nodeRegistry } from '@/nodes/registry';

export const TEST_SAMPLE_RATE = 48000;
/** Skipped at the start of renders so edge fade-ins and limiter lookahead settle. */
export const SETTLE_SECONDS = 0.05;

export function testNode(
  type: string,
  id: string,
  params: Record<string, ParamValue> = {},
): GraphNode {
  const node = nodeRegistry.createNode(type, { x: 0, y: 0 }, id);
  return { ...node, params: { ...node.params, ...params } };
}

/** Edge shorthand: `wire('a.out', 'b.in')`, optionally with a modulation amount. */
export function wire(from: string, to: string, amount?: number): GraphEdge {
  const [sourceNode, sourcePort] = from.split('.') as [string, string];
  const [targetNode, targetPort] = to.split('.') as [string, string];
  return {
    id: `${from}->${to}`,
    source: { node: sourceNode, port: sourcePort },
    target: { node: targetNode, port: targetPort },
    ...(amount !== undefined ? { amount } : {}),
  };
}

/** An Output node at unity volume, so rendered levels equal the signal reaching it. */
export const unityOutput = (id = 'out') => testNode('output', id, { volume: 1 });

/** Renders a graph offline through the real runtime; returns samples after the settle time. */
export async function renderGraph(graph: Graph, seconds = 0.5): Promise<Float32Array> {
  const ctx = new OfflineAudioContext({
    numberOfChannels: 1,
    length: Math.round(seconds * TEST_SAMPLE_RATE),
    sampleRate: TEST_SAMPLE_RATE,
  });
  new AudioGraphRuntime(ctx, ctx.destination).update(graph);
  const samples = (await ctx.startRendering()).getChannelData(0);
  return samples.subarray(Math.round(SETTLE_SECONDS * TEST_SAMPLE_RATE));
}
