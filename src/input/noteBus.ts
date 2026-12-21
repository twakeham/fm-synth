import type { NoteEvent } from './notes';

type Listener = (event: NoteEvent) => void;

/**
 * Hub that note sources publish to and the audio engine (and UI) listen to.
 * Tracks which notes are held so displays can follow notes from any source.
 */
export class NoteBus {
  private readonly listeners = new Set<Listener>();
  private readonly activeListeners = new Set<() => void>();
  private active: ReadonlySet<number> = new Set();

  emit(event: NoteEvent): void {
    const next = new Set(this.active);
    if (event.kind === 'noteOn') next.add(event.note);
    else if (event.kind === 'noteOff') next.delete(event.note);
    else next.clear();
    const changed = next.size !== this.active.size || [...next].some((n) => !this.active.has(n));

    for (const listener of this.listeners) listener(event);
    if (changed) {
      this.active = next;
      for (const listener of this.activeListeners) listener();
    }
  }

  noteOn(note: number, velocity: number, source: string): void {
    this.emit({ kind: 'noteOn', note, velocity: Math.min(1, Math.max(0, velocity)), source });
  }

  noteOff(note: number, source: string): void {
    this.emit({ kind: 'noteOff', note, source });
  }

  allNotesOff(source: string): void {
    this.emit({ kind: 'allNotesOff', source });
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Stable snapshot of held notes (new object only when it changes). */
  getActiveNotes = (): ReadonlySet<number> => this.active;

  subscribeActive = (listener: () => void): (() => void) => {
    this.activeListeners.add(listener);
    return () => this.activeListeners.delete(listener);
  };
}

export const noteBus = new NoteBus();
