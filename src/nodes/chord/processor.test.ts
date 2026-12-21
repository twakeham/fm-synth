import { describe, expect, it } from 'vitest';
import type { NoteEvent } from '@/input/notes';
import { ChordProcessor } from './processor';

const on = (note: number, velocity = 0.8, time?: number): NoteEvent => ({
  kind: 'noteOn',
  note,
  velocity,
  source: 'test',
  ...(time !== undefined ? { time } : {}),
});
const off = (note: number): NoteEvent => ({ kind: 'noteOff', note, source: 'test' });
const summary = (events: NoteEvent[]) =>
  events.map((e) =>
    e.kind === 'allNotesOff' ? 'all' : `${e.kind === 'noteOn' ? '+' : '-'}${e.note}`,
  );

describe('ChordProcessor', () => {
  it('plays the chord for a note with its velocity and time, and releases it', () => {
    const p = new ChordProcessor({ shape: 'major' });
    const played = p.process(on(60, 0.5, 1.25));
    expect(summary(played)).toEqual(['+60', '+64', '+67']);
    expect(played.every((e) => e.kind === 'noteOn' && e.velocity === 0.5 && e.time === 1.25)).toBe(
      true,
    );
    expect(summary(p.process(off(60)))).toEqual(['-60', '-64', '-67']);
  });

  it('keeps a note shared by two held chords until both are released', () => {
    const p = new ChordProcessor({ shape: 'major' });
    p.process(on(60)); // C E G
    expect(summary(p.process(on(64)))).toEqual(['+64', '+68', '+71']); // E G# B
    expect(summary(p.process(off(60)))).toEqual(['-60', '-67']);
    expect(summary(p.process(off(64)))).toEqual(['-64', '-68', '-71']);
  });

  it('releases what a key started even after the settings change', () => {
    const p = new ChordProcessor({ shape: 'major' });
    p.process(on(60));
    p.setParams({ shape: 'minor' });
    expect(summary(p.process(off(60)))).toEqual(['-60', '-64', '-67']);
    expect(summary(p.process(on(60)))).toEqual(['+60', '+63', '+67']);
  });

  it('ignores releases of keys it never started', () => {
    expect(new ChordProcessor({}).process(off(60))).toEqual([]);
  });

  it('re-pressing a held key restarts its chord', () => {
    const p = new ChordProcessor({ shape: 'power' });
    p.process(on(60));
    expect(summary(p.process(on(60)))).toEqual(['-60', '-67', '+60', '+67']);
    expect(summary(p.process(off(60)))).toEqual(['-60', '-67']);
  });

  it('passes all-notes-off through and forgets held chords', () => {
    const p = new ChordProcessor({});
    p.process(on(60));
    expect(summary(p.process({ kind: 'allNotesOff', source: 'test' }))).toEqual(['all']);
    expect(p.process(off(60))).toEqual([]);
  });
});
