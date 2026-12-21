export interface HeldNote {
  note: number;
  velocity: number;
}

/**
 * Last-note-priority stack for monophonic playing: the most recent held note
 * sounds; releasing it falls back to the previous held note (legato).
 */
export class MonoNoteStack {
  private held: HeldNote[] = [];

  /** The note that should sound, or null when nothing is held (gate off). */
  get current(): HeldNote | null {
    return this.held.at(-1) ?? null;
  }

  press(note: number, velocity: number): HeldNote {
    this.held = [...this.held.filter((h) => h.note !== note), { note, velocity }];
    return this.current!;
  }

  release(note: number): HeldNote | null {
    this.held = this.held.filter((h) => h.note !== note);
    return this.current;
  }

  clear(): void {
    this.held = [];
  }
}
