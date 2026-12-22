import { describe, expect, it } from 'vitest';
import type { Graph } from '@/model/types';
import { peak } from '@/test/audio/analysis';
import {
  TEST_SAMPLE_RATE as SR,
  mergeGraphs,
  noteInput,
  noteOff as off,
  noteOn as on,
  renderNoteSteps,
  testNode,
  unityOutput,
  wire,
} from '@/test/audio/graphs';

const ENV = { attack: 0.01, decay: 0.05, sustain: 0.5, release: 0.05, velocitySens: 1 };

/**
 * Keyboard → Voices gate → envelope → output, so rendered samples are the
 * envelope itself. Mono, so legato notes share one envelope (as Retrig expects).
 */
function envelopeGraph(params: Record<string, number | string> = {}, extra: Partial<Graph> = {}) {
  return mergeGraphs(noteInput({ voices: 1 }), {
    nodes: [
      testNode('envelope', 'env', { ...ENV, ...params }),
      unityOutput(),
      ...(extra.nodes ?? []),
    ],
    edges: [wire('kb.gate', 'env.gate'), wire('env.out', 'out.in'), ...(extra.edges ?? [])],
  });
}

const steps = (graph: Graph, events: Parameters<typeof renderNoteSteps>[1]) =>
  renderNoteSteps(graph, events, { stepSeconds: 0.3, skipSeconds: 0 });

const at = (samples: Float32Array, seconds: number) => samples[Math.round(seconds * SR)]!;

describe('ADSR envelope worklet', () => {
  it('runs attack → decay → sustain while held, then releases to silence', async () => {
    // Start after an idle step: the output limiter misreads the first few ms of a render.
    const [, held, release, after] = await steps(envelopeGraph(), [[], [on(60)], [off(60)], []]);
    // The limiter also delays the signal by a few ms, so allow some slack in timing.
    expect(peak(held!.subarray(0, Math.round(0.04 * SR)))).toBeGreaterThan(0.9);
    expect(at(held!, 0.25)).toBeCloseTo(0.5, 2);
    expect(at(release!, 0.03)).toBeLessThan(0.1);
    expect(at(release!, 0.03)).toBeGreaterThan(0);
    expect(peak(after!)).toBeLessThan(1e-3);
  });

  it('is silent before any note', async () => {
    const [idle] = await steps(envelopeGraph(), [[]]);
    expect(peak(idle!)).toBe(0);
  });

  it('scales by velocity when the Velocity input is connected', async () => {
    const graph = envelopeGraph({}, { edges: [wire('kb.velocity', 'env.velocity')] });
    const [held] = await steps(graph, [[on(60, 0.4)]]);
    expect(at(held!, 0.25)).toBeCloseTo(0.2, 2);
  });

  it('ignores velocity sensitivity when Velocity is unconnected', async () => {
    const [held] = await steps(envelopeGraph(), [[on(60, 0.4)]]);
    expect(at(held!, 0.25)).toBeCloseTo(0.5, 2);
  });

  it('accepts modulation on its parameter sockets', async () => {
    const graph = envelopeGraph(
      { sustain: 0 },
      {
        nodes: [testNode('constant', 'c', { value: 0.3 })],
        edges: [wire('c.out', 'env.sustain', 1)],
      },
    );
    const [held] = await steps(graph, [[on(60)]]);
    expect(at(held!, 0.25)).toBeCloseTo(0.3, 2);
  });

  it.each([
    ['re-attacks', true],
    ['does not re-attack', false],
  ])('%s a legato note when Keyboard Trig drives Retrig: %s', async (_, wired) => {
    // Zero sustain, so a held note decays to silence and only a re-attack is audible.
    const graph = envelopeGraph(
      { sustain: 0, decay: 0.02 },
      { edges: wired ? [wire('kb.trigger', 'env.retrigger')] : [] },
    );
    const [, held, legato] = await steps(graph, [[], [on(60)], [on(64)]]);
    expect(peak(held!.subarray(-1000))).toBeLessThan(1e-3);
    if (wired) expect(peak(legato!)).toBeGreaterThan(0.9);
    else expect(peak(legato!)).toBeLessThan(1e-3);
  });
});
