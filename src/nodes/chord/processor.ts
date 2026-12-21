import { numberParam, stringParam } from '@/audio/params';
import type { NoteProcessor, NoteProcessorFactory } from '@/input/noteProcessor';
import type { NoteEvent } from '@/input/notes';
import type { ParamValue } from '@/model/types';
import { chordNotes, type ChordSettings } from './chords';

export const chordSettings = (params: Readonly<Record<string, ParamValue>>): ChordSettings => ({
  shape: stringParam(params['shape'], 'major'),
  inversion: numberParam(params['inversion'], 0),
  voicing: stringParam(params['voicing'], 'close'),
  octave: numberParam(params['octave'], 0),
});

type KeyEvent = Extract<NoteEvent, { note: number }>;

/**
 * Plays a chord for every note. Remembers which notes each key started, so
 * releases are right even after the settings change, and counts overlapping
 * chords so a note shared by two held chords keeps sounding until both let go.
 */
export class ChordProcessor implements NoteProcessor {
  private settings: ChordSettings;
  private readonly started = new Map<number, number[]>();
  private readonly holds = new Map<number, number>();

  constructor(params: Readonly<Record<string, ParamValue>>) {
    this.settings = chordSettings(params);
  }

  setParams(params: Readonly<Record<string, ParamValue>>): void {
    this.settings = chordSettings(params);
  }

  process(event: NoteEvent): NoteEvent[] {
    switch (event.kind) {
      case 'noteOn': {
        // Re-pressing a held key releases its previous chord first.
        const out = this.release(event);
        const notes = chordNotes(event.note, this.settings);
        this.started.set(event.note, notes);
        for (const note of notes) {
          this.holds.set(note, (this.holds.get(note) ?? 0) + 1);
          out.push({ ...event, note });
        }
        return out;
      }
      case 'noteOff':
        return this.release(event);
      case 'allNotesOff':
        this.started.clear();
        this.holds.clear();
        return [event];
    }
  }

  private release(event: KeyEvent): NoteEvent[] {
    const notes = this.started.get(event.note);
    if (!notes) return [];
    this.started.delete(event.note);
    const out: NoteEvent[] = [];
    for (const note of notes) {
      const holds = (this.holds.get(note) ?? 1) - 1;
      if (holds > 0) {
        this.holds.set(note, holds);
        continue;
      }
      this.holds.delete(note);
      out.push({
        kind: 'noteOff',
        note,
        source: event.source,
        ...(event.time !== undefined ? { time: event.time } : {}),
      });
    }
    return out;
  }
}

export const createChordProcessor: NoteProcessorFactory = (params) => new ChordProcessor(params);
