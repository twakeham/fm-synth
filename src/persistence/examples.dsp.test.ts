import { describe, expect, it } from 'vitest';
import { compileGraph } from '@/audio/compiler';
import { compileNoteChain } from '@/audio/noteChain';
import { hasNonFinite, magnitudeAt, peak } from '@/test/audio/analysis';
import { TEST_SAMPLE_RATE as SR, noteOff, noteOn, renderNoteSteps } from '@/test/audio/graphs';
import { parsePatchJson } from './schema';

// Every shipped example (examples/*.fmpatch.json) must load, be fully wired, and sound.
const files = import.meta.glob<string>('/examples/*.fmpatch.json', {
  query: '?raw',
  import: 'default',
  eager: true,
});
const examples = Object.entries(files).map(([path, text]) => [path.split('/').pop()!, text]);

describe('example patches', () => {
  it('exist', () => {
    expect(examples.length).toBeGreaterThan(0);
  });

  describe.each(examples)('%s', (_, text) => {
    const doc = parsePatchJson(text!);

    it('has every wire valid and its notes reaching the voices', () => {
      const audioEdges = doc.graph.edges.filter((e) =>
        compileGraph(doc.graph).nodes.has(e.source.node),
      );
      expect(compileGraph(doc.graph).edges.size).toBe(audioEdges.length);
      expect(compileNoteChain(doc.graph)).not.toBeNull();
    });

    it('plays a note: audible, finite, and silent again after release', async () => {
      const [, held, , released] = await renderNoteSteps(
        doc.graph,
        [[], [noteOn(69, 1)], [noteOff(69)], []],
        { stepSeconds: 1, skipSeconds: 0.02 },
      );
      expect(hasNonFinite(held!)).toBe(false);
      expect(peak(held!)).toBeGreaterThan(0.05);
      expect(peak(released!.subarray(-Math.round(0.2 * SR)))).toBeLessThan(0.05);
    });
  });
});

describe('3-Op FM Bell', () => {
  const doc = parsePatchJson(files['/examples/3-op-fm-bell.fmpatch.json']!);

  it('has FM sidebands that fade as the brightness envelope decays', async () => {
    const [, held] = await renderNoteSteps(doc.graph, [[], [noteOn(69, 1)]], {
      stepSeconds: 2,
      skipSeconds: 0,
    });
    const window = (from: number) =>
      held!.subarray(Math.round(from * SR), Math.round((from + 0.2) * SR));
    // A4 carrier with a 3.5× modulator (1540 Hz): sidebands at 440 ± 1540 Hz.
    const sideband = (samples: Float32Array) => magnitudeAt(samples, SR, 1980);
    const early = window(0.05);
    const late = window(1.6);
    expect(sideband(early)).toBeGreaterThan(0.05 * magnitudeAt(early, SR, 440));
    expect(sideband(late) / magnitudeAt(late, SR, 440)).toBeLessThan(
      sideband(early) / magnitudeAt(early, SR, 440),
    );
  });
});
