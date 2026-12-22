import { createWetDry } from '@/audio/controls';
import { disconnectAll, numberParam, smoothParam } from '@/audio/params';
import type { AudioFactory } from '@/audio/types';
import { generateImpulse } from './impulse';

/** Knob drags change the impulse many times a second: regenerate once they pause. */
const REGENERATE_DELAY_MS = 40;
const CROSSFADE_SECONDS = 0.05;

/**
 * Reverb: a stereo ConvolverNode with a generated impulse response. Size,
 * Decay and Damping regenerate the impulse into a new convolver, crossfaded
 * in so the tail doesn't cut off.
 */
export const createReverbAudio: AudioFactory = ({ ctx }, params) => {
  const values = {
    size: numberParam(params['size'], 0.5),
    decay: numberParam(params['decay'], 2),
    damping: numberParam(params['damping'], 0.5),
  };
  const input = new GainNode(ctx);
  const mix = createWetDry(ctx, numberParam(params['mix'], 0.3));
  input.connect(mix.dry);

  const build = (fadeIn: boolean) => {
    const channels = generateImpulse({ sampleRate: ctx.sampleRate, ...values });
    const buffer = new AudioBuffer({
      numberOfChannels: channels.length,
      length: channels[0]!.length,
      sampleRate: ctx.sampleRate,
    });
    channels.forEach((data, i) => buffer.copyToChannel(data as Float32Array<ArrayBuffer>, i));
    const convolver = new ConvolverNode(ctx, { buffer, disableNormalization: true });
    const level = new GainNode(ctx, { gain: fadeIn ? 0 : 1 });
    if (fadeIn) {
      level.gain.setValueAtTime(0, ctx.currentTime);
      level.gain.linearRampToValueAtTime(1, ctx.currentTime + CROSSFADE_SECONDS);
    }
    input.connect(convolver).connect(level).connect(mix.wet);
    return { convolver, level };
  };
  let current = build(false);
  let pending: ReturnType<typeof setTimeout> | undefined;
  const retired = new Set<ReturnType<typeof build>>();

  const regenerate = () => {
    pending = undefined;
    const old = current;
    current = build(true);
    old.level.gain.cancelScheduledValues(ctx.currentTime);
    old.level.gain.setValueAtTime(old.level.gain.value, ctx.currentTime);
    old.level.gain.linearRampToValueAtTime(0, ctx.currentTime + CROSSFADE_SECONDS);
    retired.add(old);
    setTimeout(() => {
      if (!retired.delete(old)) return; // already disposed
      input.disconnect(old.convolver);
      disconnectAll(old.convolver, old.level);
    }, CROSSFADE_SECONDS * 2000);
  };

  return {
    inputs: { in: input, mix: mix.mix },
    outputs: { out: mix.out },
    setParam: (id, value) => {
      if (id === 'mix') {
        smoothParam(mix.mix, numberParam(value, 0.3), ctx);
      } else if (id === 'size' || id === 'decay' || id === 'damping') {
        values[id] = numberParam(value, values[id]);
        clearTimeout(pending);
        pending = setTimeout(regenerate, REGENERATE_DELAY_MS);
      }
    },
    dispose: () => {
      clearTimeout(pending);
      mix.dispose();
      for (const { convolver, level } of [current, ...retired]) disconnectAll(convolver, level);
      retired.clear();
      disconnectAll(input);
    },
  };
};
