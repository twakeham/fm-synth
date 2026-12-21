import { describe, expect, it } from 'vitest';
import type { Graph } from '@/model/types';
import { noteToFrequency } from '@/input/notes';
import { magnitudeAt, peak } from '@/test/audio/analysis';
import {
  TEST_SAMPLE_RATE as SR,
  noteOff as off,
  noteOn as on,
  renderNoteSteps,
  testNode,
  unityOutput,
  wire,
} from '@/test/audio/graphs';
import type { VoiceStats } from '@/audio/voicePool';

const LEVEL = 0.2;

/** Chord nodes (in order) → Keyboard → Operator → Output (no envelope: sound while held). */
function chordSynth(...chords: Record<string, string | number>[]): Graph {
  const ids = chords.map((_, i) => `ch${i}`);
  return {
    nodes: [
      ...chords.map((params, i) => testNode('chord', ids[i]!, params)),
      testNode('keyboard', 'kb'),
      testNode('operator', 'op', { level: LEVEL }),
      unityOutput(),
    ],
    edges: [
      ...ids.slice(1).map((id, i) => wire(`${ids[i]}.out`, `${id}.in`)),
      ...(ids.length ? [wire(`${ids.at(-1)}.out`, 'kb.notes')] : []),
      wire('kb.pitch', 'op.pitch'),
      wire('op.out', 'out.in'),
    ],
  };
}

async function play(graph: Graph, steps: Parameters<typeof renderNoteSteps>[1]) {
  const stats: VoiceStats[] = [];
  const samples = await renderNoteSteps(graph, steps, {
    onStep: (runtime, step) => (stats[step] = runtime.voiceStats),
  });
  return { samples, stats };
}

const level = (samples: Float32Array, note: number) =>
  magnitudeAt(samples, SR, noteToFrequency(note));

describe('Chord → Keyboard', () => {
  it('plays a chord on separate voices for each key, and releases it', async () => {
    const { samples, stats } = await play(chordSynth({ shape: 'minor' }), [
      [],
      [on(60)],
      [off(60)],
    ]);
    for (const note of [60, 63, 67]) expect(level(samples[1]!, note)).toBeCloseTo(LEVEL, 1);
    // Minor third, not major: E4 holds only leakage from E♭4 a semitone away.
    expect(level(samples[1]!, 64)).toBeLessThan(0.03);
    expect(stats[1]).toEqual({ active: 3, total: 8 });
    expect(peak(samples[2]!)).toBeLessThan(1e-3);
  });

  it('chains Chord nodes: each one processes the previous one’s notes', async () => {
    // Power: C G; then Octave on each: C C' G G'.
    const graph = chordSynth({ shape: 'power' }, { shape: 'octave' });
    const { samples, stats } = await play(graph, [[], [on(48)]]);
    for (const note of [48, 55, 60, 67]) expect(level(samples[1]!, note)).toBeCloseTo(LEVEL, 1);
    expect(stats[1]).toEqual({ active: 4, total: 8 });
  });

  it('plays single notes when nothing is connected to the Keyboard’s Notes input', async () => {
    const graph = chordSynth({ shape: 'major' });
    graph.edges = graph.edges.filter((e) => e.target.port !== 'notes');
    const { samples } = await play(graph, [[], [on(60)]]);
    expect(level(samples[1]!, 60)).toBeCloseTo(LEVEL, 1);
    expect(level(samples[1]!, 64)).toBeLessThan(0.01);
  });
});
