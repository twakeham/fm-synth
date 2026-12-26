import type { Domain, Graph, GraphEdge, GraphNode, ParamValue, XY } from './types';

/*
 * Immutable graph operations. Each returns a new Graph, or the same Graph
 * instance when nothing changed, so React/Zustand subscribers can rely on
 * reference equality. Untouched nodes and edges keep their identity.
 */

export function emptyGraph(): Graph {
  return { nodes: [], edges: [] };
}

export function findNode(graph: Graph, id: string): GraphNode | undefined {
  return graph.nodes.find((n) => n.id === id);
}

export function findEdge(graph: Graph, id: string): GraphEdge | undefined {
  return graph.edges.find((e) => e.id === id);
}

export function addNode(graph: Graph, node: GraphNode): Graph {
  if (findNode(graph, node.id)) throw new Error(`Node "${node.id}" already exists`);
  return { ...graph, nodes: [...graph.nodes, node] };
}

/** Removes nodes and every edge attached to them. */
export function removeNodes(graph: Graph, ids: Iterable<string>): Graph {
  const remove = new Set(ids);
  if (!graph.nodes.some((n) => remove.has(n.id))) return graph;
  return {
    nodes: graph.nodes.filter((n) => !remove.has(n.id)),
    edges: graph.edges.filter((e) => !remove.has(e.source.node) && !remove.has(e.target.node)),
  };
}

export function moveNodes(graph: Graph, positions: Readonly<Record<string, XY>>): Graph {
  let changed = false;
  const nodes = graph.nodes.map((node) => {
    const next = positions[node.id];
    if (!next || (next.x === node.position.x && next.y === node.position.y)) return node;
    changed = true;
    return { ...node, position: { x: next.x, y: next.y } };
  });
  return changed ? { ...graph, nodes } : graph;
}

export function addEdge(graph: Graph, edge: GraphEdge): Graph {
  if (findEdge(graph, edge.id)) throw new Error(`Edge "${edge.id}" already exists`);
  return { ...graph, edges: [...graph.edges, edge] };
}

export function removeEdges(graph: Graph, ids: Iterable<string>): Graph {
  const remove = new Set(ids);
  if (!graph.edges.some((e) => remove.has(e.id))) return graph;
  return { ...graph, edges: graph.edges.filter((e) => !remove.has(e.id)) };
}

function updateNode(graph: Graph, id: string, update: (node: GraphNode) => GraphNode): Graph {
  let changed = false;
  const nodes = graph.nodes.map((node) => {
    if (node.id !== id) return node;
    const next = update(node);
    changed = next !== node;
    return next;
  });
  return changed ? { ...graph, nodes } : graph;
}

export function setNodeParam(
  graph: Graph,
  nodeId: string,
  paramId: string,
  value: ParamValue,
): Graph {
  return updateNode(graph, nodeId, (node) =>
    node.params[paramId] === value
      ? node
      : { ...node, params: { ...node.params, [paramId]: value } },
  );
}

/** Sets a node's display name; blank clears it (back to the type's label). */
export function setNodeLabel(graph: Graph, nodeId: string, label: string): Graph {
  const name = label.trim();
  return updateNode(graph, nodeId, (node) => {
    if ((node.label ?? '') === name) return node;
    const next = { ...node };
    if (name) next.label = name;
    else delete next.label;
    return next;
  });
}

/** Pins a node's domain; `auto` clears the pin (resolved from the graph). */
export function setNodeDomain(graph: Graph, nodeId: string, domain: Domain): Graph {
  return updateNode(graph, nodeId, (node) => {
    if ((node.domain ?? 'auto') === domain) return node;
    const next = { ...node };
    if (domain === 'auto') delete next.domain;
    else next.domain = domain;
    return next;
  });
}

export function updateNodeData(graph: Graph, nodeId: string, data: Record<string, unknown>): Graph {
  return updateNode(graph, nodeId, (node) => ({ ...node, data: { ...node.data, ...data } }));
}

export function setEdgeAmount(graph: Graph, edgeId: string, amount: number): Graph {
  let changed = false;
  const edges = graph.edges.map((edge) => {
    if (edge.id !== edgeId || edge.amount === amount) return edge;
    changed = true;
    return { ...edge, amount };
  });
  return changed ? { ...graph, edges } : graph;
}

export function edgesInto(graph: Graph, nodeId: string, portId?: string): GraphEdge[] {
  return graph.edges.filter(
    (e) => e.target.node === nodeId && (portId === undefined || e.target.port === portId),
  );
}

export function edgesFrom(graph: Graph, nodeId: string, portId?: string): GraphEdge[] {
  return graph.edges.filter(
    (e) => e.source.node === nodeId && (portId === undefined || e.source.port === portId),
  );
}
