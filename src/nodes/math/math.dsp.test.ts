import { describe, expect, it } from 'vitest';
import type { ParamValue } from '@/model/types';
import { renderGraph, testNode, unityOutput, wire } from '@/test/audio/graphs';

/** Math fed by constants A = 0.5 and B = −0.25 (or nothing), rendered straight to the Output. */
async function mathOutput(params: Record<string, ParamValue>, { b = true, scaleMod = 0 } = {}) {
  const samples = await renderGraph(
    {
      nodes: [
        testNode('constant', 'a', { value: 0.5 }),
        testNode('constant', 'b', { value: -0.25 }),
        testNode('constant', 's', { value: scaleMod }),
        testNode('math', 'm', params),
        unityOutput(),
      ],
      edges: [
        wire('a.out', 'm.a'),
        ...(b ? [wire('b.out', 'm.b')] : []),
        ...(scaleMod ? [wire('s.out', 'm.scale', 1)] : []),
        wire('m.out', 'out.in'),
      ],
    },
    0.2,
  );
  return samples.at(-1)!;
}

describe('Math', () => {
  it.each([
    ['add', 0.25],
    ['subtract', 0.75],
    ['multiply', -0.125],
    ['min', -0.25],
    ['max', 0.5],
    ['abs', 0.5],
  ])('%s(A, B) = %f', async (op, expected) => {
    expect(await mathOutput({ op })).toBeCloseTo(expected, 4);
  });

  it('scales then offsets the result, and treats an unconnected input as 0', async () => {
    expect(await mathOutput({ op: 'add', scale: -2, offset: 0.1 }, { b: false })).toBeCloseTo(
      -0.9,
      4,
    );
  });

  it('takes modulation into its Scale socket', async () => {
    // Scale 1 + 0.5 from the socket: (0.5 + −0.25) × 1.5.
    expect(await mathOutput({ op: 'add' }, { scaleMod: 0.5 })).toBeCloseTo(0.375, 4);
  });
});
