import type { ParamValue } from '@/model/types';

/** Duration of parameter smoothing ramps. */
export const SMOOTHING_SECONDS = 0.03;

interface Ramp {
  from: number;
  to: number;
  start: number;
  end: number;
}

/** The last ramp `smoothParam` scheduled on each param, to know its value at any time. */
const ramps = new WeakMap<AudioParam, Ramp>();
/** Params whose ramp may still be in progress (pruned once they end), for `resyncRamps`. */
const inProgress = new Set<AudioParam>();

function valueAt(param: AudioParam, time: number): number {
  const ramp = ramps.get(param);
  if (!ramp) return param.value;
  if (time >= ramp.end) return ramp.to;
  return ramp.from + ((ramp.to - ramp.from) * (time - ramp.start)) / (ramp.end - ramp.start);
}

/**
 * Glides an AudioParam to `value` over `duration`, avoiding zipper noise and
 * clicks: a linear ramp anchored at the current time and value.
 *
 * The start value is worked out from the previous ramp rather than read
 * from `param.value` or held with `cancelAndHoldAtTime`: both are stale for
 * nodes that aren't being rendered (parked voices). See also `resyncRamps`.
 */
export function smoothParam(
  param: AudioParam,
  value: number,
  ctx: BaseAudioContext,
  duration = SMOOTHING_SECONDS,
): void {
  const now = ctx.currentTime;
  const from = valueAt(param, now);
  param.cancelScheduledValues(now);
  param.setValueAtTime(from, now);
  param.linearRampToValueAtTime(value, now + duration);
  ramps.set(param, { from, to: value, start: now, end: now + duration });
  inProgress.add(param);
}

/**
 * Re-anchors every smoothing ramp still in progress at its true current
 * value. Call before nodes start rendering again (a parked voice
 * reconnecting): Chromium doesn't evaluate automation on nodes it isn't
 * rendering, and restarts an in-progress ramp from the stale value when
 * rendering resumes. Events already in the past are applied exactly.
 */
export function resyncRamps(ctx: BaseAudioContext): void {
  const now = ctx.currentTime;
  for (const param of inProgress) {
    const ramp = ramps.get(param);
    if (!ramp || ramp.end <= now) {
      inProgress.delete(param);
      continue;
    }
    param.cancelScheduledValues(now);
    param.setValueAtTime(valueAt(param, now), now);
    param.linearRampToValueAtTime(ramp.to, ramp.end);
  }
}

/** Fades an AudioParam to exactly 0 over `duration` seconds without a click. */
export function fadeOutParam(param: AudioParam, ctx: BaseAudioContext, duration: number): void {
  smoothParam(param, 0, ctx, duration);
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
