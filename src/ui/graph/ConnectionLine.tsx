import { getBezierPath, type ConnectionLineComponentProps } from '@xyflow/react';
import { resolvePort } from '@/model/validation';
import { nodeRegistry } from '@/nodes/registry';
import { usePatch } from '@/state/patchStores';
import type { SynthFlowNode } from './flowAdapter';

/**
 * In-progress connection wire: coloured by the originating port's type, red
 * with an explanatory tooltip while hovering an incompatible handle.
 */
export function ConnectionLine({
  fromX,
  fromY,
  toX,
  toY,
  fromPosition,
  toPosition,
  fromHandle,
  toHandle,
  connectionStatus,
}: ConnectionLineComponentProps<SynthFlowNode>) {
  const graph = usePatch((s) => s.doc.graph);
  const validate = usePatch((s) => s.validate);

  const [path] = getBezierPath({
    sourceX: fromX,
    sourceY: fromY,
    sourcePosition: fromPosition,
    targetX: toX,
    targetY: toY,
    targetPosition: toPosition,
  });

  const fromRef = { node: fromHandle.nodeId, port: fromHandle.id ?? '' };
  const fromPort = resolvePort(
    graph,
    nodeRegistry.resolvePorts,
    fromRef,
    fromHandle.type === 'source' ? 'output' : 'input',
  );

  let message: string | null = null;
  if (connectionStatus === 'invalid' && toHandle) {
    const toRef = { node: toHandle.nodeId, port: toHandle.id ?? '' };
    const request =
      fromHandle.type === 'source'
        ? { source: fromRef, target: toRef }
        : { source: toRef, target: fromRef };
    const check = validate(request);
    message = check.ok ? null : check.message;
  }

  const status = connectionStatus ?? 'pending';
  return (
    <g className={`connection-line is-${status} port-${fromPort?.type ?? 'audio'}`}>
      <path d={path} fill="none" data-testid="connection-line" />
      {message && (
        <foreignObject x={toX + 14} y={toY + 10} width={240} height={80} overflow="visible">
          <div className="connection-tooltip" role="alert" data-testid="connection-error">
            {message}
          </div>
        </foreignObject>
      )}
    </g>
  );
}
