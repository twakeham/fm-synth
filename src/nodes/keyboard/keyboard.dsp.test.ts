import { describe, expect, it } from 'vitest';
import { AudioGraphRuntime } from '@/audio/runtime';
import type { NoteEvent } from '@/input/notes';
import type { Graph } from '@/model/types';
import { estimateFrequency, peak } from '@/test/audio/analysis';
import { TEST_SAMPLE_RATE as SR, testNode, unityOutput, wire } from '@/test/audio/graphs';

const on = (note: number, velocity = 1): NoteEvent => ({
  kind: 'noteOn',
  note,
  velocity,
  source: 'test',
});
const off = (note: number): NoteEvent => ({ kind: 'noteOff', note, source: 'test' });

/**
 * Renders `graph` for 0.2 s per step; before each step's audio, the step's
 * note events are dispatched (via OfflineAudioContext.suspend).
 */
async function renderSteps(graph: Graph, steps: NoteEvent[][]): Promise<Float32Array[]> {
  const stepSeconds = 0.2;
  const ctx = new OfflineAudioContext({
    numberOfChannels: 1,
    length: Math.round(steps.length * stepSeconds * SR),
    sampleRate: SR,
  });
  const runtime = new AudioGraphRuntime(ctx, ctx.destination, { fadeTime: 0 });
  runtime.update(graph);
  steps[0]!.forEach((e) => runtime.dispatchNote(e));
  steps.slice(1).forEach((events, i) => {
    void ctx.suspend((i + 1) * stepSeconds).then(() => {
      events.forEach((e) => runtime.dispatchNote(e));
      return ctx.resume();
    });
  });
  const samples = (await ctx.startRendering()).getChannelData(0);
  const len = Math.round(stepSeconds * SR);
  // Skip the first 20 ms of each step so the output limiter settles.
  return steps.map((_, i) => samples.subarray(i * len + Math.round(0.02 * SR), (i + 1) * len));
}

const pitchedTone = (keyboardParams = {}): Graph => ({
  nodes: [testNode('keyboard', 'kb', keyboardParams), testNode('operator', 'op'), unityOutput()],
  edges: [wire('kb.pitch', 'op.pitch'), wire('op.out', 'out.in')],
});

describe('Keyboard / MIDI In audio', () => {
  it('drives operator pitch in ratio mode, starting at A4', async () => {
    const [idle, c4] = await renderSteps(pitchedTone(), [[], [on(60)]]);
    expect(estimateFrequency(idle!, SR)).toBeCloseTo(440, 0);
    expect(estimateFrequency(c4!, SR)).toBeCloseTo(261.63, 0);
  });

  it('falls back to the previous held note when the top note is released', async () => {
    const [, e4, back] = await renderSteps(pitchedTone(), [[on(60)], [on(64)], [off(64)]]);
    expect(estimateFrequency(e4!, SR)).toBeCloseTo(329.63, 0);
    expect(estimateFrequency(back!, SR)).toBeCloseTo(261.63, 0);
  });

  it('applies transpose in semitones', async () => {
    const [c5] = await renderSteps(pitchedTone({ transpose: 12 }), [[on(60)]]);
    expect(estimateFrequency(c5!, SR)).toBeCloseTo(523.25, 0);
  });

  it('opens the gate while any note is held', async () => {
    // Gates can't feed audio inputs directly; measure it as a VCA control on a constant.
    const graph: Graph = {
      nodes: [
        testNode('keyboard', 'kb'),
        testNode('constant', 'one', { value: 1 }),
        testNode('gain', 'vca', { gain: 0 }),
        unityOutput(),
      ],
      edges: [wire('one.out', 'vca.in'), wire('kb.gate', 'vca.gain'), wire('vca.out', 'out.in')],
    };
    const [idle, held, legato, released] = await renderSteps(graph, [
      [],
      [on(60)],
      [on(64), off(60)],
      [off(64)],
    ]);
    expect(peak(idle!)).toBe(0);
    expect(Math.min(...held!.subarray(-100))).toBeCloseTo(1, 2);
    expect(Math.min(...legato!.subarray(-100))).toBeCloseTo(1, 2);
    expect(peak(released!.subarray(-100))).toBeLessThan(0.01);
  });

  it('outputs the note velocity', async () => {
    const graph: Graph = {
      nodes: [testNode('keyboard', 'kb'), unityOutput()],
      edges: [wire('kb.velocity', 'out.in')],
    };
    const [soft] = await renderSteps(graph, [[on(60, 0.4)]]);
    expect(soft![soft!.length - 1]).toBeCloseTo(0.4, 2);
  });
});
