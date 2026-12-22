import { disconnectAll, numberParam, smoothParam, stringParam } from '@/audio/params';
import type { AudioFactory } from '@/audio/types';
import type { ParamValue } from '@/model/types';
import { NOISE_COLORS, generateNoise, type NoiseColor } from './generate';

/** Long enough that the loop isn't heard as a repeating pattern. */
const BUFFER_SECONDS = 4;

const buffers = new WeakMap<BaseAudioContext, Map<NoiseColor, AudioBuffer>>();

/** One looping buffer per colour per context, shared by every Noise node and voice. */
function noiseBuffer(ctx: BaseAudioContext, color: NoiseColor): AudioBuffer {
  let byColor = buffers.get(ctx);
  if (!byColor) buffers.set(ctx, (byColor = new Map()));
  let buffer = byColor.get(color);
  if (!buffer) {
    const length = Math.round(BUFFER_SECONDS * ctx.sampleRate);
    buffer = new AudioBuffer({ length, sampleRate: ctx.sampleRate, numberOfChannels: 1 });
    buffer.copyToChannel(generateNoise(color, length) as Float32Array<ArrayBuffer>, 0);
    byColor.set(color, buffer);
  }
  return buffer;
}

const colorParam = (value: ParamValue | undefined): NoiseColor => {
  const color = stringParam(value, 'white');
  return (NOISE_COLORS as readonly string[]).includes(color) ? (color as NoiseColor) : 'white';
};

/**
 * Noise: a looping buffer → level gain. Each instance (and voice) starts at a
 * random point in the loop, so voices don't add up coherently.
 */
export const createNoiseAudio: AudioFactory = ({ ctx }, params) => {
  const level = new GainNode(ctx, { gain: numberParam(params['level'], 0.5) });
  let source: AudioBufferSourceNode | null = null;

  const play = (color: NoiseColor) => {
    const buffer = noiseBuffer(ctx, color);
    const next = new AudioBufferSourceNode(ctx, { buffer, loop: true });
    next.connect(level);
    next.start(ctx.currentTime, Math.random() * buffer.duration);
    if (source) {
      source.stop(ctx.currentTime);
      source.disconnect();
    }
    source = next;
  };
  play(colorParam(params['color']));

  return {
    inputs: { level: level.gain },
    outputs: { out: level },
    setParam: (id, value) => {
      if (id === 'color') play(colorParam(value));
      else if (id === 'level') smoothParam(level.gain, numberParam(value, 0.5), ctx);
    },
    dispose: () => {
      source?.stop();
      if (source) disconnectAll(source);
      disconnectAll(level);
    },
  };
};
