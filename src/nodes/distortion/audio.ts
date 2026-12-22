import { controlSource, createWetDry } from '@/audio/controls';
import { disconnectAll, numberParam, smoothParam, stringParam } from '@/audio/params';
import type { AudioFactory } from '@/audio/types';
import type { ParamValue } from '@/model/types';
import { DISTORTION_CURVES, DRIVE_MAX, shaperCurve, type DistortionCurve } from './curves';

const curveParam = (value: ParamValue | undefined): DistortionCurve => {
  const curve = stringParam(value, 'soft');
  return (DISTORTION_CURVES as readonly string[]).includes(curve)
    ? (curve as DistortionCurve)
    : 'soft';
};

/** Distortion: drive gain → 4× oversampled WaveShaper, mixed with the dry signal. */
export const createDistortionAudio: AudioFactory = ({ ctx }, params) => {
  const input = new GainNode(ctx);
  const mix = createWetDry(ctx, numberParam(params['mix'], 1));
  input.connect(mix.dry);
  const pre = new GainNode(ctx, { gain: 0 });
  const drive = controlSource(ctx, numberParam(params['drive'], 4), [[pre.gain, 1 / DRIVE_MAX]]);
  input.connect(pre);

  const makeShaper = (curve: DistortionCurve) => {
    const shaper = new WaveShaperNode(ctx, { curve: shaperCurve(curve), oversample: '4x' });
    pre.connect(shaper).connect(mix.wet);
    return shaper;
  };
  let shaper = makeShaper(curveParam(params['curve']));

  return {
    inputs: { in: input, drive: drive.param, mix: mix.mix },
    outputs: { out: mix.out },
    setParam: (id, value) => {
      if (id === 'curve') {
        const old = shaper;
        shaper = makeShaper(curveParam(value));
        pre.disconnect(old);
        old.disconnect();
      } else if (id === 'drive') {
        smoothParam(drive.param, numberParam(value, 4), ctx);
      } else if (id === 'mix') {
        smoothParam(mix.mix, numberParam(value, 1), ctx);
      }
    },
    dispose: () => {
      drive.dispose();
      mix.dispose();
      disconnectAll(input, pre, shaper);
    },
  };
};
