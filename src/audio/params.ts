import type { ParamValue } from '@/model/types';

/** Time constant for parameter smoothing; ~99% settled after 5τ = 50 ms. */
export const SMOOTHING_TIME_CONSTANT = 0.01;

/** Glides an AudioParam to `value` from its current value, avoiding zipper noise and clicks. */
export function smoothParam(
  param: AudioParam,
  value: number,
  ctx: BaseAudioContext,
  timeConstant = SMOOTHING_TIME_CONSTANT,
): void {
  const now = ctx.currentTime;
  // Holding (where supported) avoids a jump back to the last scheduled value.
  if (typeof param.cancelAndHoldAtTime === 'function') param.cancelAndHoldAtTime(now);
  else param.cancelScheduledValues(now);
  param.setTargetAtTime(value, now, timeConstant);
}

export function numberParam(value: ParamValue | undefined, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

export function stringParam(value: ParamValue | undefined, fallback: string): string {
  return typeof value === 'string' ? value : fallback;
}

/** Disconnects every node, ignoring nodes that were never connected. */
export function disconnectAll(...nodes: AudioNode[]): void {
  for (const node of nodes) node.disconnect();
}
