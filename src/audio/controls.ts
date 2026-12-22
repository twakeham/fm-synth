import { disconnectAll } from './params';

/*
 * Building blocks for nodes whose one setting drives several AudioParams, or
 * needs scaling, while staying a single modulation socket.
 */

/**
 * A modulatable value fanned out to `targets` (each × its scale). The
 * targets' own values should be 0: they receive `value` (plus modulation)
 * through the returned source. Its `offset` is the socket.
 */
export function controlSource(
  ctx: BaseAudioContext,
  value: number,
  targets: readonly (AudioParam | readonly [AudioParam, number])[],
) {
  const source = new ConstantSourceNode(ctx, { offset: value });
  const scalers: GainNode[] = [];
  for (const target of targets) {
    if (target instanceof AudioParam) {
      source.connect(target);
    } else {
      const scaler = new GainNode(ctx, { gain: target[1] });
      source.connect(scaler).connect(target[0]);
      scalers.push(scaler);
    }
  }
  source.start();
  return {
    param: source.offset,
    dispose: () => {
      source.stop();
      disconnectAll(source, ...scalers);
    },
  };
}

/**
 * Wet/dry crossfade: out = dry × (1 − mix) + wet × mix, with `mix` a single
 * modulatable param. Connect the dry signal to `dry` and the effect to `wet`.
 */
export function createWetDry(ctx: BaseAudioContext, mix: number) {
  const dry = new GainNode(ctx, { gain: 1 });
  const wet = new GainNode(ctx, { gain: 0 });
  const out = new GainNode(ctx);
  dry.connect(out);
  wet.connect(out);
  const control = controlSource(ctx, mix, [wet.gain, [dry.gain, -1]]);
  return {
    dry,
    wet,
    out,
    mix: control.param,
    dispose: () => {
      control.dispose();
      disconnectAll(dry, wet, out);
    },
  };
}
