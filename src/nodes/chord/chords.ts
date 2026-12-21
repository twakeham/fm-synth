/*
 * Chord shapes and voicings: which notes a Chord node plays for a root note.
 * Pure functions, shared by the note processor and the node's preview.
 */

export const CHORD_SHAPES = [
  { id: 'major', label: 'Major', intervals: [0, 4, 7] },
  { id: 'minor', label: 'Minor', intervals: [0, 3, 7] },
  { id: '7', label: '7', intervals: [0, 4, 7, 10] },
  { id: 'maj7', label: 'Maj7', intervals: [0, 4, 7, 11] },
  { id: 'm7', label: 'm7', intervals: [0, 3, 7, 10] },
  { id: '6', label: '6', intervals: [0, 4, 7, 9] },
  { id: 'm6', label: 'm6', intervals: [0, 3, 7, 9] },
  { id: '9', label: '9', intervals: [0, 4, 7, 10, 14] },
  { id: 'add9', label: 'Add9', intervals: [0, 4, 7, 14] },
  { id: 'sus2', label: 'Sus2', intervals: [0, 2, 7] },
  { id: 'sus4', label: 'Sus4', intervals: [0, 5, 7] },
  { id: 'dim', label: 'Dim', intervals: [0, 3, 6] },
  { id: 'dim7', label: 'Dim7', intervals: [0, 3, 6, 9] },
  { id: 'm7b5', label: 'm7b5', intervals: [0, 3, 6, 10] },
  { id: 'aug', label: 'Aug', intervals: [0, 4, 8] },
  { id: 'power', label: 'Power (5th)', intervals: [0, 7] },
  { id: 'octave', label: 'Octave', intervals: [0, 12] },
] as const;

export const VOICINGS = [
  { id: 'close', label: 'Close' },
  { id: 'open', label: 'Open' },
  { id: 'drop2', label: 'Drop 2' },
] as const;

export interface ChordSettings {
  shape: string;
  /** 0 = root position; each step moves the lowest note up an octave. */
  inversion: number;
  voicing: string;
  /** Whole-chord shift in octaves. */
  octave: number;
}

const MIDI_MAX = 127;

/**
 * The notes played for `root`, ascending, in MIDI range, without duplicates.
 * Order of operations: shape → inversion → voicing → octave shift.
 * - **Open:** every second note of the close voicing goes up an octave.
 * - **Drop 2:** the second-highest note goes down an octave.
 */
export function chordNotes(root: number, settings: ChordSettings): number[] {
  const shape = CHORD_SHAPES.find((s) => s.id === settings.shape) ?? CHORD_SHAPES[0];
  let notes = shape.intervals.map((i) => root + i);

  const inversions = Math.max(0, Math.round(settings.inversion));
  for (let i = 0; i < inversions; i++) {
    notes.sort((a, b) => a - b);
    notes[0]! += 12;
  }
  notes.sort((a, b) => a - b);

  if (settings.voicing === 'open') {
    notes = notes.map((n, i) => (i % 2 === 1 ? n + 12 : n));
  } else if (settings.voicing === 'drop2' && notes.length >= 2) {
    notes[notes.length - 2]! -= 12;
  }

  const shift = 12 * Math.round(settings.octave);
  return [...new Set(notes.map((n) => n + shift))]
    .filter((n) => n >= 0 && n <= MIDI_MAX)
    .sort((a, b) => a - b);
}
