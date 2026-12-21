import { numberParam, stringParam } from '@/audio/params';
import type { NoteProcessor, NoteProcessorFactory } from '@/input/noteProcessor';
import type { NoteEvent } from '@/input/notes';
import type { ParamValue } from '@/model/types';
import { arpCycle, stepSeconds, type ArpNote, type ArpSettings } from './patterns';

export const arpSettings = (params: Readonly<Record<string, ParamValue>>): ArpSettings => ({
  mode: stringParam(params['mode'], 'up'),
  bpm: numberParam(params['bpm'], 120),
  division: stringParam(params['division'], '1/16'),
  octaves: numberParam(params['octaves'], 1),
  gate: Math.min(1, Math.max(0.01, numberParam(params['gate'], 50) / 100)),
  latch: params['latch'] === true,
});

/**
 * Plays the held notes one step at a time. The first step sounds as soon as
 * a key goes down; later steps are scheduled by `tick` with exact times.
 * With Latch, the pattern keeps playing after the keys are released, and the
 * next key pressed starts a new pattern.
 */
export class ArpProcessor implements NoteProcessor {
  private settings: ArpSettings;
  private readonly random: () => number;
  /** Keys physically down. */
  private readonly pressed = new Set<number>();
  /** Notes the pattern plays, in the order they were pressed. */
  private pattern: ArpNote[] = [];
  private running = false;
  private step = 0;
  private nextStepTime = 0;

  constructor(params: Readonly<Record<string, ParamValue>>, random: () => number = Math.random) {
    this.settings = arpSettings(params);
    this.random = random;
  }

  setParams(params: Readonly<Record<string, ParamValue>>): void {
    this.settings = arpSettings(params);
    if (!this.settings.latch) {
      this.pattern = this.pattern.filter((n) => this.pressed.has(n.note));
      if (!this.pattern.length) this.running = false;
    }
  }

  process(event: NoteEvent, now: number): NoteEvent[] {
    switch (event.kind) {
      case 'noteOn': {
        // A key after a latched pattern was let go starts a new pattern.
        if (this.settings.latch && !this.pressed.size) this.pattern = [];
        this.pressed.add(event.note);
        const held = { note: event.note, velocity: event.velocity };
        const index = this.pattern.findIndex((n) => n.note === event.note);
        if (index >= 0) this.pattern[index] = held;
        else this.pattern.push(held);
        if (!this.running) {
          this.running = true;
          this.step = 0;
          this.nextStepTime = Math.max(event.time ?? now, now);
        }
        return [];
      }
      case 'noteOff':
        this.pressed.delete(event.note);
        if (!this.settings.latch) {
          this.pattern = this.pattern.filter((n) => n.note !== event.note);
          if (!this.pattern.length) this.running = false;
        }
        return [];
      case 'allNotesOff':
        this.pressed.clear();
        this.pattern = [];
        this.running = false;
        return [event];
    }
  }

  tick(now: number, until: number): NoteEvent[] {
    if (!this.running) return [];
    const cycle = arpCycle(this.pattern, this.settings.mode, this.settings.octaves);
    if (!cycle.length) return [];
    const length = stepSeconds(this.settings.bpm, this.settings.division);
    // After a stall (e.g. audio paused) carry on from now rather than catching up.
    if (this.nextStepTime < now) this.nextStepTime = now;

    const out: NoteEvent[] = [];
    while (this.nextStepTime < until) {
      const time = this.nextStepTime;
      const off = time + length * this.settings.gate;
      for (const { note, velocity } of this.stepNotes(cycle)) {
        out.push({ kind: 'noteOn', note, velocity, time, source: 'arp' });
        out.push({ kind: 'noteOff', note, time: off, source: 'arp' });
      }
      this.step++;
      this.nextStepTime += length;
    }
    return out;
  }

  private stepNotes(cycle: ArpNote[][]): ArpNote[] {
    if (this.settings.mode === 'random') {
      return cycle[Math.floor(this.random() * cycle.length) % cycle.length]!;
    }
    return cycle[this.step % cycle.length]!;
  }
}

export const createArpProcessor: NoteProcessorFactory = (params) => new ArpProcessor(params);
