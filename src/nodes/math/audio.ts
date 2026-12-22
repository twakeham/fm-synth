import { disconnectAll, numberParam, smoothParam, stringParam } from '@/audio/params';
import type { AudioFactory } from '@/audio/types';
import type { ParamValue } from '@/model/types';
import { MATH_PROCESSOR } from './constants';
import { MATH_OPS } from './mathOps';

const opIndex = (value: ParamValue | undefined) =>
  Math.max(0, MATH_OPS.indexOf(stringParam(value, 'add') as never));

/** Math: the `fm-math` worklet; A and B feed its two inputs through taps. */
export const createMathAudio: AudioFactory = ({ ctx }, params) => {
  const worklet = new AudioWorkletNode(ctx, MATH_PROCESSOR, {
    numberOfInputs: 2,
    numberOfOutputs: 1,
    outputChannelCount: [1],
    channelCount: 1,
    channelCountMode: 'explicit',
    parameterData: {
      scale: numberParam(params['scale'], 1),
      offset: numberParam(params['offset'], 0),
      op: opIndex(params['op']),
    },
  });
  const aIn = new GainNode(ctx, { channelCount: 1, channelCountMode: 'explicit' });
  const bIn = new GainNode(ctx, { channelCount: 1, channelCountMode: 'explicit' });
  aIn.connect(worklet, 0, 0);
  bIn.connect(worklet, 0, 1);
  const param = (id: string) => worklet.parameters.get(id)!;

  return {
    inputs: { a: aIn, b: bIn, scale: param('scale'), offset: param('offset') },
    outputs: { out: worklet },
    setParam: (id, value) => {
      if (id === 'op') param('op').setValueAtTime(opIndex(value), ctx.currentTime);
      else if (id === 'scale') smoothParam(param('scale'), numberParam(value, 1), ctx);
      else if (id === 'offset') smoothParam(param('offset'), numberParam(value, 0), ctx);
    },
    dispose: () => {
      worklet.port.postMessage({ type: 'dispose' });
      disconnectAll(aIn, bIn, worklet);
    },
  };
};
