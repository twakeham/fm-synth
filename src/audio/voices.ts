/*
 * Voice allocation for polyphony. Pure bookkeeping: which voice plays which
 * note, and which voice a new note should take. The audio side (VoicePool)
 * turns these decisions into per-voice note events and activity gates.
 */

export type VoiceStatus = 'free' | 'held' | 'released';

/** Polyphony of a new Keyboard node. */
export const DEFAULT_VOICE_COUNT = 8;

export interface VoiceState {
  status: VoiceStatus;
  /** The note the voice is playing (held) or letting ring (released). */
  note: number | null;
}

export interface VoiceAssignment {
  voice: number;
  /** The note the voice must let go of first (stolen or retriggered); null if it was free. */
  previous: number | null;
}

interface Voice extends VoiceState {
  /** Allocation clock value of the last status change; lower = older. */
  since: number;
}

/**
 * Fixed pool of voices.
 * - **Poly (size > 1):** each note gets its own voice. A note that is already
 *   sounding retriggers its voice. Otherwise the least recently used free
 *   voice is taken, then the oldest released voice, then the oldest held one.
 * - **Mono (size 1):** every note plays on voice 0, which stays held while any
 *   note is down (the Keyboard handles legato and last-note priority).
 */
export class VoiceAllocator {
  readonly size: number;
  private readonly voices: Voice[];
  private readonly monoHeld = new Set<number>();
  private clock = 0;

  constructor(size: number) {
    this.size = Math.max(0, Math.floor(size));
    this.voices = Array.from({ length: this.size }, () => ({
      status: 'free',
      note: null,
      since: 0,
    }));
  }

  get mono(): boolean {
    return this.size === 1;
  }

  get states(): readonly VoiceState[] {
    return this.voices.map(({ status, note }) => ({ status, note }));
  }

  get activeCount(): number {
    return this.voices.filter((v) => v.status !== 'free').length;
  }

  statusOf(voice: number): VoiceStatus {
    return this.voices[voice]?.status ?? 'free';
  }

  noteOn(note: number): VoiceAssignment | null {
    if (!this.size) return null;
    if (this.mono) {
      this.monoHeld.add(note);
      this.set(0, 'held', note);
      return { voice: 0, previous: null };
    }
    let voice = this.voices.findIndex((v) => v.status !== 'free' && v.note === note);
    if (voice < 0) voice = this.oldest('free') ?? this.oldest('released') ?? this.oldest('held')!;
    const current = this.voices[voice]!;
    const previous = current.status === 'free' ? null : current.note;
    this.set(voice, 'held', note);
    return { voice, previous };
  }

  /** Releases `note`; returns the voice that went from held to released, if any. */
  noteOff(note: number): number | null {
    if (this.mono) {
      if (!this.monoHeld.delete(note) || this.monoHeld.size) return null;
      return this.release(0) ? 0 : null;
    }
    const voice = this.voices.findIndex((v) => v.status === 'held' && v.note === note);
    return voice >= 0 && this.release(voice) ? voice : null;
  }

  /** Releases every held voice; returns them. */
  releaseAll(): number[] {
    this.monoHeld.clear();
    return this.voices.flatMap((_, i) => (this.release(i) ? [i] : []));
  }

  /** Marks a voice free once its sound has died away. */
  free(voice: number): void {
    if (this.voices[voice]) this.set(voice, 'free', null);
  }

  private release(voice: number): boolean {
    if (this.voices[voice]?.status !== 'held') return false;
    this.set(voice, 'released', this.voices[voice].note);
    return true;
  }

  private set(voice: number, status: VoiceStatus, note: number | null): void {
    this.voices[voice] = { status, note, since: ++this.clock };
  }

  private oldest(status: VoiceStatus): number | undefined {
    let best: number | undefined;
    this.voices.forEach((v, i) => {
      if (v.status === status && (best === undefined || v.since < this.voices[best]!.since)) {
        best = i;
      }
    });
    return best;
  }
}
