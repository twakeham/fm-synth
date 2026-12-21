import { disconnectAll, numberParam, smoothParam } from '@/audio/params';
import type { AudioFactory } from '@/audio/types';

/** Constant: a steady control value; the Value socket adds to it. */
export const createConstantAudio: AudioFactory = ({ ctx }, params) => {
  const source = new ConstantSourceNode(ctx, { offset: numberParam(params['value'], 1) });
  source.start();
  return {
    inputs: { value: source.offset },
    outputs: { out: source },
    setParam: (id, value) => {
      if (id === 'value') smoothParam(source.offset, numberParam(value, 1), ctx);
    },
    dispose: () => {
      source.stop();
      disconnectAll(source);
    },
  };
};
