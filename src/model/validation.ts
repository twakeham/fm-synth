import { findNode } from './graph';
import { PORT_TYPE_LABELS, canConnectToPort } from './ports';
import type { Graph, PortRef, PortResolver, PortSpec } from './types';

export interface ConnectionRequest {
  source: PortRef;
  target: PortRef;
}

export type ConnectionErrorCode =
  'unknown-node' | 'unknown-port' | 'incompatible-types' | 'duplicate' | 'occupied' | 'cycle';

export type ConnectionCheck =
  | { ok: true; sourcePort: PortSpec; targetPort: PortSpec }
  | { ok: false; code: ConnectionErrorCode; message: string };

const fail = (code: ConnectionErrorCode, message: string): ConnectionCheck => ({
  ok: false,
  code,
  message,
});

export function resolvePort(
  graph: Graph,
  resolvePorts: PortResolver,
  ref: PortRef,
  direction: 'input' | 'output',
): PortSpec | undefined {
  const node = findNode(graph, ref.node);
  if (!node) return undefined;
  const ports = resolvePorts(node);
  return (direction === 'input' ? ports?.inputs : ports?.outputs)?.find((p) => p.id === ref.port);
}

/**
 * True when adding source → target would close a loop that passes through no
 * feedback-capable input. Walks downstream from the target along edges into
 * non-feedback inputs; reaching the source means an illegal cycle.
 */
export function createsIllegalCycle(
  graph: Graph,
  resolvePorts: PortResolver,
  request: ConnectionRequest,
  targetPort: PortSpec,
): boolean {
  if (targetPort.feedback) return false;
  const isFeedbackInput = (ref: PortRef) =>
    resolvePort(graph, resolvePorts, ref, 'input')?.feedback === true;

  const visited = new Set<string>();
  const queue = [request.target.node];
  while (queue.length) {
    const nodeId = queue.shift()!;
    if (nodeId === request.source.node) return true;
    if (visited.has(nodeId)) continue;
    visited.add(nodeId);
    for (const edge of graph.edges) {
      if (edge.source.node === nodeId && !isFeedbackInput(edge.target)) {
        queue.push(edge.target.node);
      }
    }
  }
  return false;
}

export function validateConnection(
  graph: Graph,
  resolvePorts: PortResolver,
  request: ConnectionRequest,
): ConnectionCheck {
  if (!findNode(graph, request.source.node) || !findNode(graph, request.target.node)) {
    return fail('unknown-node', 'That node no longer exists.');
  }
  const sourcePort = resolvePort(graph, resolvePorts, request.source, 'output');
  const targetPort = resolvePort(graph, resolvePorts, request.target, 'input');
  if (!sourcePort || !targetPort) {
    return fail('unknown-port', 'Connections must go from an output to an input.');
  }
  if (!canConnectToPort(sourcePort.type, targetPort)) {
    return fail(
      'incompatible-types',
      `${PORT_TYPE_LABELS[sourcePort.type]} outputs can't connect to ${PORT_TYPE_LABELS[
        targetPort.type
      ].toLowerCase()} inputs.`,
    );
  }
  const duplicate = graph.edges.some(
    (e) =>
      e.source.node === request.source.node &&
      e.source.port === request.source.port &&
      e.target.node === request.target.node &&
      e.target.port === request.target.port,
  );
  if (duplicate) return fail('duplicate', 'These ports are already connected.');
  const occupied =
    targetPort.type === 'notes' &&
    graph.edges.some(
      (e) => e.target.node === request.target.node && e.target.port === request.target.port,
    );
  if (occupied) {
    return fail(
      'occupied',
      'Notes inputs take one connection. Delete the existing one first, or chain note nodes one after another.',
    );
  }
  if (createsIllegalCycle(graph, resolvePorts, request, targetPort)) {
    return fail(
      'cycle',
      'This would create a loop. Loops must pass through a feedback input, such as a Delay input or Operator feedback.',
    );
  }
  return { ok: true, sourcePort, targetPort };
}
