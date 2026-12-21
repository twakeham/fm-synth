import { describe, expect, it } from 'vitest';
import { CHORD_SHAPES, chordNotes, type ChordSettings } from './chords';

const C4 = 60;
const chord = (settings: Partial<ChordSettings>, root = C4) =>
  chordNotes(root, { shape: 'major', inversion: 0, voicing: 'close', octave: 0, ...settings });

describe('chordNotes', () => {
  it.each([
    ['major', [60, 64, 67]],
    ['minor', [60, 63, 67]],
    ['7', [60, 64, 67, 70]],
    ['maj7', [60, 64, 67, 71]],
    ['dim', [60, 63, 66]],
    ['aug', [60, 64, 68]],
    ['9', [60, 64, 67, 70, 74]],
    ['power', [60, 67]],
    ['octave', [60, 72]],
  ])('%s on C4', (shape, notes) => {
    expect(chord({ shape })).toEqual(notes);
  });

  it('every shape starts on the root in root position', () => {
    for (const { id } of CHORD_SHAPES) expect(chord({ shape: id })[0]).toBe(C4);
  });

  it('falls back to major for an unknown shape', () => {
    expect(chord({ shape: 'nope' })).toEqual([60, 64, 67]);
  });

  it('inverts by moving the lowest note up an octave each step', () => {
    expect(chord({ inversion: 1 })).toEqual([64, 67, 72]);
    expect(chord({ inversion: 2 })).toEqual([67, 72, 76]);
    expect(chord({ inversion: 3 })).toEqual([72, 76, 79]);
    expect(chord({ shape: 'maj7', inversion: 3 })).toEqual([71, 72, 76, 79]);
  });

  it('open voicing raises every second note an octave', () => {
    expect(chord({ voicing: 'open' })).toEqual([60, 67, 76]);
    expect(chord({ shape: 'maj7', voicing: 'open' })).toEqual([60, 67, 76, 83]);
  });

  it('drop 2 lowers the second-highest note an octave', () => {
    expect(chord({ shape: 'maj7', voicing: 'drop2' })).toEqual([55, 60, 64, 71]);
    expect(chord({ voicing: 'drop2' })).toEqual([52, 60, 67]);
  });

  it('applies voicing after inversion', () => {
    // 1st inversion E G C, then open: E C' G'.
    expect(chord({ inversion: 1, voicing: 'open' })).toEqual([64, 72, 79]);
  });

  it('shifts by octaves and drops notes outside the MIDI range', () => {
    expect(chord({ octave: -1 })).toEqual([48, 52, 55]);
    expect(chord({}, 122)).toEqual([122, 126]);
    expect(chord({ octave: -2 }, 10)).toEqual([]);
  });
});
