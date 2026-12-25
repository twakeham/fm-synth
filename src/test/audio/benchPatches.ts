import type { Graph } from '@/model/types';
import { mergeGraphs, noteInput, testNode, unityOutput, wire } from './graphs';

/*
 * Heavy patches for performance tests and `pnpm bench`.
 */

const EFFECTS = ['filter', 'drive', 'delay', 'reverb'] as const;

/**
 * A DX7-style 6-operator voice (algorithm 1: 2→1 and 6→5→4→3, an envelope
 * per operator) with a shared vibrato LFO, per-voice Filter and Distortion,
 * and a shared Ping-pong Delay and Reverb. `effects: false` drops the LFO and
 * effects (carriers straight into the Output).
 */
export function sixOpPatch({ voices = 8, effects = true } = {}): Graph {
  const ratios = [1, 2, 1, 3.5, 7, 0.5];
  const ops = ratios.map((ratio, i) => testNode('operator', `op${i + 1}`, { ratio, level: 0 }));
  const envs = ratios.map((_, i) =>
    testNode('envelope', `env${i + 1}`, { attack: 0.01, decay: 1, sustain: 0.5, release: 0.5 }),
  );
  const chain = effects ? [...EFFECTS, 'out'] : ['out'];
  return mergeGraphs(noteInput({ voices }), {
    nodes: [
      ...ops,
      ...envs,
      ...(effects
        ? [
            testNode('lfo', 'lfo', { rate: 5 }),
            testNode('filter', 'filter', { cutoff: 3000 }),
            testNode('distortion', 'drive', { drive: 2, mix: 0.3 }),
            testNode('delay', 'delay', { stereo: 'pingpong' }),
            testNode('reverb', 'reverb', { decay: 2 }),
          ]
        : []),
      unityOutput(),
    ],
    edges: [
      ...ratios.flatMap((_, i) => [
        wire('kb.pitch', `op${i + 1}.pitch`),
        wire('kb.gate', `env${i + 1}.gate`),
        wire(`env${i + 1}.out`, `op${i + 1}.level`, 1),
      ]),
      wire('op2.out', 'op1.fm', 2),
      wire('op6.out', 'op5.fm', 1.5),
      wire('op5.out', 'op4.fm', 1.5),
      wire('op4.out', 'op3.fm', 2),
      wire('op1.out', `${chain[0]}.in`),
      wire('op3.out', `${chain[0]}.in`),
      ...chain.slice(1).map((id, i) => wire(`${chain[i]}.out`, `${id}.in`)),
      ...(effects ? [wire('lfo.out', 'op1.detune', 5), wire('lfo.out', 'op3.detune', 5)] : []),
    ],
  });
}

/** `count` global `type` nodes summed (at a low level) into the Output. */
export function manyNodes(
  type: string,
  count: number,
  params: Record<string, string | number> = {},
): Graph {
  const nodes = Array.from({ length: count }, (_, i) => testNode(type, `n${i}`, params));
  return {
    nodes: [...nodes, testNode('gain', 'sum', { gain: 0.01 }), unityOutput()],
    edges: [...nodes.map((n) => wire(`${n.id}.out`, 'sum.in')), wire('sum.out', 'out.in')],
  };
}
