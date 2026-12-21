import { BaseEdge, EdgeLabelRenderer, getBezierPath, type EdgeProps } from '@xyflow/react';
import { memo } from 'react';
import { usePatchStoreApi } from '@/state/patchStores';
import { Knob } from '@/ui/controls/Knob';
import type { TypedFlowEdge } from './flowAdapter';

/**
 * Edge coloured by its source port type; dashed when it modulates a
 * parameter, with a depth knob at its midpoint.
 */
export const TypedEdge = memo(function TypedEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps<TypedFlowEdge>) {
  const store = usePatchStoreApi();
  const [path, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    sourcePosition,
    targetX,
    targetY,
    targetPosition,
  });
  const classes = [
    'typed-edge',
    `port-${data?.portType ?? 'audio'}`,
    data?.modulation ? 'is-modulation' : '',
    selected ? 'is-selected' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const spec = data?.amountSpec;

  return (
    <>
      <BaseEdge id={id} path={path} className={classes} interactionWidth={16} />
      {spec && (
        <EdgeLabelRenderer>
          <div
            className={`edge-amount nodrag nopan port-${data.portType}${selected ? ' is-selected' : ''}`}
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
            data-testid={`edge-amount-${id}`}
          >
            <Knob
              spec={spec}
              value={data.edge.amount ?? spec.default}
              label={spec.label}
              size={14}
              onChange={(amount) => store.getState().setEdgeAmount(id, amount)}
            />
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
});
