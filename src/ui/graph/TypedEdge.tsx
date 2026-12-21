import { BaseEdge, getBezierPath, type EdgeProps } from '@xyflow/react';
import { memo } from 'react';
import type { TypedFlowEdge } from './flowAdapter';

/** Edge coloured by its source port type; dashed when it modulates a parameter. */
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
  const [path] = getBezierPath({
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

  return <BaseEdge id={id} path={path} className={classes} interactionWidth={16} />;
});
