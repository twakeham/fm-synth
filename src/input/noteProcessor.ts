import type { ParamValue } from '@/model/types';
import type { NoteEvent } from './notes';

/**
 * Transforms a stream of note events (e.g. Chord turns one note into several).
 * Note processors are chained in front of the Keyboard via Notes sockets and
 * run on the main thread before voice allocation. Event times pass through, so
 * processors can also delay events (strum, arpeggio).
 */
export interface NoteProcessor {
  process: (event: NoteEvent) => NoteEvent[];
  /** Applies new params. Notes already held must still be released correctly. */
  setParams: (params: Readonly<Record<string, ParamValue>>) => void;
}

export type NoteProcessorFactory = (params: Readonly<Record<string, ParamValue>>) => NoteProcessor;
