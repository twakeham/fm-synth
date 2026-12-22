import { controlSource, createWetDry } from '@/audio/controls';
import { disconnectAll, numberParam, smoothParam, stringParam } from '@/audio/params';
import type { AudioFactory } from '@/audio/types';

/** Longest delay, leaving headroom above the 2 s knob for modulation. */
const MAX_DELAY_SECONDS = 4;
/** Biquad low-pass Q in dB for a flat (Butterworth) response, so the loop never resonates. */
const BUTTERWORTH_Q_DB = -3.0103;

/** Linear below 0.9, then soft-limited towards 1: keeps the loop bounded however high Feedback goes. */
function loopLimiterCurve(points = 4097): Float32Array<ArrayBuffer> {
  const curve = new Float32Array(points);
  for (let i = 0; i < points; i++) {
    const u = (i / (points - 1)) * 2 - 1;
    const a = Math.abs(u);
    curve[i] = Math.sign(u) * (a <= 0.9 ? a : 0.9 + 0.1 * Math.tanh((a - 0.9) / 0.1));
  }
  return curve;
}
const LOOP_LIMITER = loopLimiterCurve();

/** One echo line: delay → tone (→ wet), and tone → feedback → limiter (→ the next delay). */
function echoLine(ctx: BaseAudioContext) {
  const delay = new DelayNode(ctx, { delayTime: 0, maxDelayTime: MAX_DELAY_SECONDS });
  const tone = new BiquadFilterNode(ctx, { type: 'lowpass', frequency: 0, Q: BUTTERWORTH_Q_DB });
  const feedback = new GainNode(ctx, { gain: 0 });
  const limiter = new WaveShaperNode(ctx, { curve: LOOP_LIMITER });
  delay.connect(tone).connect(feedback).connect(limiter);
  return { delay, tone, feedback, limiter, nodes: [delay, tone, feedback, limiter] };
}

interface Route {
  from: AudioNode;
  to: AudioNode;
  input?: number;
}

/**
 * Delay. Mono: one loop, stereo-transparent. Ping-pong: the input (summed
 * to mono) echoes left, then right, then left… Time, Feedback and Tone each
 * drive both lines through one modulatable control.
 */
export const createDelayAudio: AudioFactory = ({ ctx }, params) => {
  const input = new GainNode(ctx);
  const monoIn = new GainNode(ctx, { channelCount: 1, channelCountMode: 'explicit' });
  input.connect(monoIn);
  const mix = createWetDry(ctx, numberParam(params['mix'], 0.3));
  input.connect(mix.dry);
  const left = echoLine(ctx);
  const right = echoLine(ctx);
  const merger = new ChannelMergerNode(ctx, { numberOfInputs: 2 });
  const time = controlSource(ctx, numberParam(params['time'], 0.3), [
    left.delay.delayTime,
    right.delay.delayTime,
  ]);
  const feedback = controlSource(ctx, numberParam(params['feedback'], 0.4), [
    left.feedback.gain,
    right.feedback.gain,
  ]);
  const tone = controlSource(ctx, numberParam(params['tone'], 8000), [
    left.tone.frequency,
    right.tone.frequency,
  ]);

  let routes: Route[] = [];
  const route = (mode: string) => {
    for (const { from, to, input: i } of routes) {
      if (i === undefined) from.disconnect(to);
      else from.disconnect(to, 0, i);
    }
    routes =
      mode === 'pingpong'
        ? [
            { from: monoIn, to: left.delay },
            { from: left.limiter, to: right.delay },
            { from: right.limiter, to: left.delay },
            { from: left.tone, to: merger, input: 0 },
            { from: right.tone, to: merger, input: 1 },
            { from: merger, to: mix.wet },
          ]
        : [
            { from: input, to: left.delay },
            { from: left.limiter, to: left.delay },
            { from: left.tone, to: mix.wet },
          ];
    for (const { from, to, input: i } of routes) {
      if (i === undefined) from.connect(to);
      else from.connect(to, 0, i);
    }
  };
  route(stringParam(params['stereo'], 'mono'));

  return {
    inputs: {
      in: input,
      time: time.param,
      feedback: feedback.param,
      tone: tone.param,
      mix: mix.mix,
    },
    outputs: { out: mix.out },
    setParam: (id, value) => {
      switch (id) {
        case 'stereo':
          route(stringParam(value, 'mono'));
          break;
        case 'time':
          smoothParam(time.param, numberParam(value, 0.3), ctx);
          break;
        case 'feedback':
          smoothParam(feedback.param, numberParam(value, 0.4), ctx);
          break;
        case 'tone':
          smoothParam(tone.param, numberParam(value, 8000), ctx);
          break;
        case 'mix':
          smoothParam(mix.mix, numberParam(value, 0.3), ctx);
          break;
      }
    },
    dispose: () => {
      time.dispose();
      feedback.dispose();
      tone.dispose();
      mix.dispose();
      disconnectAll(input, monoIn, merger, ...left.nodes, ...right.nodes);
    },
  };
};
