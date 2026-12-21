/*
 * Note events and helpers. Framework-free; shared by the NoteBus, input
 * sources (on-screen piano, MIDI, future sequencer) and the audio engine.
 */

export type NoteEvent =
  | { kind: 'noteOn'; note: number; velocity: number; time?: number; source: string }
  | { kind: 'noteOff'; note: number; time?: number; source: string }
  | { kind: 'allNotesOff'; time?: number; source: string };

/** MIDI note 69 = A4 = 440 Hz; MIDI 60 = C4 (middle C). */
export const A4_NOTE = 69;
export const A4_HZ = 440;

export function noteToFrequency(note: number): number {
  return A4_HZ * 2 ** ((note - A4_NOTE) / 12);
}

const NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'] as const;

export function noteName(note: number): string {
  return `${NAMES[((note % 12) + 12) % 12]}${Math.floor(note / 12) - 1}`;
}

export function isBlackKey(note: number): boolean {
  return NAMES[((note % 12) + 12) % 12]!.includes('#');
}
