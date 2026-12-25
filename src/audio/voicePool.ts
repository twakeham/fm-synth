import type { NoteEvent } from '@/input/notes';
import { VoiceAllocator } from './voices';

/** How long a stolen voice's gate stays low before the new note (> one render quantum). */
export const STEAL_GAP = 0.005;
/** A released voice with envelopes must stay idle this long before it is freed. */
export const RELEASE_GRACE = 0.05;
/** Time constant of the activity gate's fade-out when a voice is freed (~5 ms to silence). */
const ACTIVITY_FADE_TAU = 0.00125;
/** When the activity gate lands on exactly 0 after a voice is freed. */
const ACTIVITY_FADE_END = ACTIVITY_FADE_TAU * 8;
/** Extra time after the fade before a freed voice is disconnected (parked). */
const PARK_MARGIN = 0.01;

export interface VoiceStats {
  /** Voices sounding: held, or released and still ringing. */
  active: number;
  total: number;
}

export interface VoiceHost {
  /** Delivers a note event to one voice's note-driven nodes (the Keyboard instance). */
  deliver: (voice: number, event: NoteEvent) => void;
  /**
   * Whether every envelope-like node in the voice has decayed to silence;
   * null when the voice has none (it can be freed as soon as it is released).
   */
  isIdle: (voice: number) => boolean | null;
  /**
   * Connects or disconnects (parks) one voice's links into global nodes. A
   * parked voice can't reach the destination, so the browser doesn't render it.
   */
  setConnected: (voice: number, connected: boolean) => void;
}

/**
 * Runs polyphony for an AudioGraphRuntime: assigns note events to voices,
 * steals and retriggers, and frees voices once their sound has died away.
 * Each voice has an activity signal (0/1) that gates its contribution to
 * global nodes, so idle voices are silent and don't add up. Free voices are
 * also parked (disconnected from global nodes) once the gate has closed, so
 * they cost no CPU; a voice is reconnected as soon as it is allocated.
 */
export class VoicePool {
  private readonly ctx: BaseAudioContext;
  private readonly host: VoiceHost;
  private readonly onChange: (stats: VoiceStats) => void;
  private allocator = new VoiceAllocator(0);
  private activitySources: ConstantSourceNode[] = [];
  private readonly releasedAt = new Map<number, number>();
  /** Freed voices → when to park them. */
  private readonly parkAt = new Map<number, number>();
  private connected: boolean[] = [];
  private lastStats: VoiceStats = { active: 0, total: 0 };

  constructor(
    ctx: BaseAudioContext,
    host: VoiceHost,
    onChange: (stats: VoiceStats) => void = () => {},
  ) {
    this.ctx = ctx;
    this.host = host;
    this.onChange = onChange;
  }

  get size(): number {
    return this.allocator.size;
  }

  get stats(): VoiceStats {
    return this.lastStats;
  }

  /** Changes the voice count. Every voice starts free; old activity signals stop. */
  resize(count: number): void {
    if (count === this.size) return;
    const stopAt = this.ctx.currentTime + 0.1;
    for (const source of this.activitySources) source.stop(stopAt);
    this.allocator = new VoiceAllocator(count);
    this.releasedAt.clear();
    this.parkAt.clear();
    // Voice nodes are rebuilt after a resize; they start parked.
    this.connected = Array.from({ length: this.allocator.size }, () => false);
    this.activitySources = Array.from({ length: this.allocator.size }, () => {
      const source = new ConstantSourceNode(this.ctx, { offset: 0 });
      source.start();
      return source;
    });
    this.notify();
  }

  /** Whether `voice`'s links into global nodes are connected (false while parked). */
  isConnected(voice: number): boolean {
    return this.connected[voice] ?? false;
  }

  /** The 0/1 activity signal of `voice`, for gating its edges into global nodes. */
  activity(voice: number): ConstantSourceNode | undefined {
    return this.activitySources[voice];
  }

  dispatch(event: NoteEvent): void {
    if (!this.size) return;
    const time = Math.max(event.time ?? 0, this.ctx.currentTime);
    if (this.allocator.mono) this.dispatchMono(event, time);
    else this.dispatchPoly(event, time);
    this.collectIdle();
  }

  /** Frees released voices whose sound has died away. Call regularly. */
  collectIdle(): void {
    const now = this.ctx.currentTime;
    for (const [voice, releasedAt] of this.releasedAt) {
      const idle = this.host.isIdle(voice);
      if (idle === null || (idle && now >= releasedAt + RELEASE_GRACE)) {
        this.releasedAt.delete(voice);
        this.allocator.free(voice);
        const at = Math.max(now, releasedAt);
        this.setActivity(voice, false, at);
        this.parkAt.set(voice, at + ACTIVITY_FADE_END + PARK_MARGIN);
      }
    }
    for (const [voice, at] of this.parkAt) {
      if (now < at) continue;
      this.parkAt.delete(voice);
      this.setConnected(voice, false);
    }
    this.notify();
  }

  dispose(): void {
    this.resize(0);
  }

  private dispatchMono(event: NoteEvent, time: number): void {
    // The Keyboard does legato and last-note priority itself, so it sees every event.
    this.host.deliver(0, { ...event, time });
    if (event.kind === 'noteOn') {
      this.allocator.noteOn(event.note);
      this.start(0, time);
    } else {
      const released =
        event.kind === 'noteOff'
          ? this.allocator.noteOff(event.note) !== null
          : this.allocator.releaseAll().length > 0;
      if (released) this.releasedAt.set(0, time);
    }
  }

  private dispatchPoly(event: NoteEvent, time: number): void {
    if (event.kind === 'noteOn') {
      const { voice, previous } = this.allocator.noteOn(event.note)!;
      // A released voice's gate is already down by `time` unless its release is still ahead.
      const releasedAt = this.releasedAt.get(voice);
      const gateUp = previous !== null && (releasedAt === undefined || releasedAt > time);
      if (gateUp) {
        // Drop the gate briefly so envelopes re-attack from where they are (no click).
        this.host.deliver(voice, { kind: 'noteOff', note: previous, time, source: event.source });
        this.host.deliver(voice, { ...event, time: time + STEAL_GAP });
      } else {
        this.host.deliver(voice, { ...event, time });
      }
      this.start(voice, time);
    } else if (event.kind === 'noteOff') {
      const voice = this.allocator.noteOff(event.note);
      if (voice === null) return;
      this.host.deliver(voice, { ...event, time });
      this.releasedAt.set(voice, time);
    } else {
      for (const voice of this.allocator.releaseAll()) {
        this.host.deliver(voice, { ...event, time });
        this.releasedAt.set(voice, time);
      }
    }
  }

  private start(voice: number, time: number): void {
    this.releasedAt.delete(voice);
    this.parkAt.delete(voice);
    this.setConnected(voice, true);
    this.setActivity(voice, true, time);
  }

  private setConnected(voice: number, connected: boolean): void {
    if (this.connected[voice] === connected || voice >= this.connected.length) return;
    this.connected[voice] = connected;
    this.host.setConnected(voice, connected);
  }

  private setActivity(voice: number, active: boolean, time: number): void {
    const offset = this.activitySources[voice]?.offset;
    if (!offset) return;
    offset.cancelScheduledValues(time);
    if (active) {
      offset.setValueAtTime(1, time);
    } else {
      offset.setTargetAtTime(0, time, ACTIVITY_FADE_TAU);
      offset.setValueAtTime(0, time + ACTIVITY_FADE_TAU * 8);
    }
  }

  private notify(): void {
    const stats = { active: this.allocator.activeCount, total: this.size };
    if (stats.active === this.lastStats.active && stats.total === this.lastStats.total) return;
    this.lastStats = stats;
    this.onChange(stats);
  }
}
