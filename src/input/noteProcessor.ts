import type { ParamValue } from '@/model/types';
import type { NoteEvent } from './notes';

/**
 * Transforms a stream of note events (e.g. Chord turns one note into several).
 * Note processors are chained between the Keyboard and the Voices node via
 * Notes sockets, and run on the main thread before voice allocation. Event
 * times pass through, so processors can also schedule events ahead (arpeggios).
 */
export interface NoteProcessor {
  /** `now` is the current AudioContext time (s). */
  process: (event: NoteEvent, now: number) => NoteEvent[];
  /**
   * For processors that generate notes over time (Arpeggiator): returns the
   * events due before `until`, stamped with their exact times. Called
   * regularly with a short look-ahead, and shortly after played notes (so a
   * chord's keys, pressed a few ms apart, start together). Events due before
   * `now` should start at `now`.
   */
  tick?: (now: number, until: number) => NoteEvent[];
  /** Applies new params. Notes already held must still be released correctly. */
  setParams: (params: Readonly<Record<string, ParamValue>>) => void;
}

export type NoteProcessorFactory = (params: Readonly<Record<string, ParamValue>>) => NoteProcessor;
