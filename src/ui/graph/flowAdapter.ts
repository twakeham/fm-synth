import type { Connection, Edge, Node } from '@xyflow/react';
import { resolvePort, type ConnectionRequest } from '@/model/validation';
import type { Graph, GraphEdge, GraphNode, NumberParamSpec, PortType } from '@/model/types';
import { nodeRegistry, type NodeRegistry } from '@/nodes/registry';

/*
 * Pure model ⇄ React Flow mapping. The model is the source of truth; React
 * Flow nodes/edges are derived from it plus view-only state (selection,
 * measured size, dragging).
 */

export type SynthNodeData = { node: GraphNode };
export type SynthFlowNode = Node<SynthNodeData, 'synth' | 'comment'>;

export type TypedEdgeData = {
  edge: GraphEdge;
  portType: PortType;
  modulation: boolean;
  /** Depth knob spec, for edges into a parameter's modulation input. */
  amountSpec?: NumberParamSpec;
};
export type TypedFlowEdge = Edge<TypedEdgeData, 'typed'>;

export interface NodeViewState {
  measured?: { width: number; height: number };
  dragging?: boolean;
}

export function toFlowNode(
  node: GraphNode,
  selected: boolean,
  view: NodeViewState | undefined,
  registry: NodeRegistry = nodeRegistry,
): SynthFlowNode {
  const flowNode: SynthFlowNode = {
    id: node.id,
    type: registry.get(node.type)?.view === 'comment' ? 'comment' : 'synth',
    position: node.position,
    data: { node },
    selected,
  };
  if (view?.measured) flowNode.measured = view.measured;
  if (view?.dragging) flowNode.dragging = true;
  return flowNode;
}

const nodeCache = new WeakMap<
  GraphNode,
  { selected: boolean; view: NodeViewState | undefined; flow: SynthFlowNode }
>();

/**
 * Memoised `toFlowNode`. Graph ops preserve identity for untouched nodes, so
 * unchanged nodes map to the same flow node object and React Flow skips them.
 */
export function toFlowNodeCached(
  node: GraphNode,
  selected: boolean,
  view: NodeViewState | undefined,
): SynthFlowNode {
  const hit = nodeCache.get(node);
  if (hit && hit.selected === selected && hit.view === view) return hit.flow;
  const flow = toFlowNode(node, selected, view);
  nodeCache.set(node, { selected, view, flow });
  return flow;
}

export function toFlowEdge(
  edge: GraphEdge,
  graph: Graph,
  selected: boolean,
  registry: NodeRegistry = nodeRegistry,
): TypedFlowEdge {
  const sourcePort = resolvePort(graph, registry.resolvePorts, edge.source, 'output');
  const targetPort = resolvePort(graph, registry.resolvePorts, edge.target, 'input');
  const targetType = graph.nodes.find((n) => n.id === edge.target.node)?.type;
  const amountSpec = targetType ? registry.getAmountSpec(targetType, edge.target.port) : undefined;
  return {
    id: edge.id,
    type: 'typed',
    source: edge.source.node,
    sourceHandle: edge.source.port,
    target: edge.target.node,
    targetHandle: edge.target.port,
    selected,
    data: {
      edge,
      portType: sourcePort?.type ?? 'audio',
      modulation: targetPort?.param !== undefined,
      ...(amountSpec ? { amountSpec } : {}),
    },
  };
}

export function toFlowEdges(
  graph: Graph,
  selectedIds: readonly string[],
  registry: NodeRegistry = nodeRegistry,
): TypedFlowEdge[] {
  const selected = new Set(selectedIds);
  return graph.edges.map((e) => toFlowEdge(e, graph, selected.has(e.id), registry));
}

/** Reconstructs the model graph from flow elements (positions come from the flow nodes). */
export function fromFlow(nodes: readonly SynthFlowNode[], edges: readonly TypedFlowEdge[]): Graph {
  return {
    nodes: nodes.map((n) => ({ ...n.data.node, position: { ...n.position } })),
    edges: edges.map((e) => {
      const edge: GraphEdge = {
        id: e.id,
        source: { node: e.source, port: e.sourceHandle ?? '' },
        target: { node: e.target, port: e.targetHandle ?? '' },
      };
      if (e.data?.edge.amount !== undefined) edge.amount = e.data.edge.amount;
      return edge;
    }),
  };
}

export function connectionToRequest(connection: Connection | Edge): ConnectionRequest | null {
  const { source, target, sourceHandle, targetHandle } = connection;
  if (!sourceHandle || !targetHandle) return null;
  return {
    source: { node: source, port: sourceHandle },
    target: { node: target, port: targetHandle },
  };
}
