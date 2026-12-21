import { describe, expect, it } from 'vitest';
import { VoiceAllocator } from './voices';

const notes = (a: VoiceAllocator) => a.states.map((s) => (s.status === 'free' ? null : s.note));

describe('VoiceAllocator (poly)', () => {
  it('gives each note its own free voice', () => {
    const a = new VoiceAllocator(4);
    expect(a.noteOn(60)).toEqual({ voice: 0, previous: null });
    expect(a.noteOn(64)).toEqual({ voice: 1, previous: null });
    expect(a.noteOn(67)).toEqual({ voice: 2, previous: null });
    expect(notes(a)).toEqual([60, 64, 67, null]);
    expect(a.activeCount).toBe(3);
  });

  it('releases the voice playing a note, and ignores unknown or repeated note-offs', () => {
    const a = new VoiceAllocator(2);
    a.noteOn(60);
    a.noteOn(64);
    expect(a.noteOff(64)).toBe(1);
    expect(a.statusOf(1)).toBe('released');
    expect(a.noteOff(64)).toBeNull();
    expect(a.noteOff(72)).toBeNull();
    expect(a.activeCount).toBe(2);
  });

  it('prefers the least recently used free voice so release tails can ring', () => {
    const a = new VoiceAllocator(3);
    a.noteOn(60);
    a.noteOn(62);
    a.noteOff(60);
    a.free(0);
    // Voice 2 was never used; voice 0 was freed just now.
    expect(a.noteOn(64)!.voice).toBe(2);
    expect(a.noteOn(65)!.voice).toBe(0);
  });

  it('steals the oldest released voice before any held voice', () => {
    const a = new VoiceAllocator(3);
    a.noteOn(60);
    a.noteOn(62);
    a.noteOn(64);
    a.noteOff(64);
    a.noteOff(62);
    expect(a.noteOn(67)).toEqual({ voice: 2, previous: 64 });
    expect(a.noteOn(69)).toEqual({ voice: 1, previous: 62 });
  });

  it('steals the oldest held voice when every voice is held', () => {
    const a = new VoiceAllocator(2);
    a.noteOn(60);
    a.noteOn(62);
    expect(a.noteOn(64)).toEqual({ voice: 0, previous: 60 });
    expect(a.noteOn(65)).toEqual({ voice: 1, previous: 62 });
    // The stolen note's own note-off no longer releases anything.
    expect(a.noteOff(60)).toBeNull();
    expect(notes(a)).toEqual([64, 65]);
  });

  it('retriggers a note that is still sounding on its own voice', () => {
    const a = new VoiceAllocator(4);
    a.noteOn(60);
    a.noteOn(62);
    a.noteOff(60);
    expect(a.noteOn(60)).toEqual({ voice: 0, previous: 60 });
    expect(a.statusOf(0)).toBe('held');
  });

  it('releaseAll releases only held voices', () => {
    const a = new VoiceAllocator(3);
    a.noteOn(60);
    a.noteOn(62);
    a.noteOff(60);
    expect(a.releaseAll()).toEqual([1]);
    expect(a.states.map((s) => s.status)).toEqual(['released', 'released', 'free']);
  });

  it('frees voices', () => {
    const a = new VoiceAllocator(2);
    a.noteOn(60);
    a.noteOff(60);
    a.free(0);
    expect(a.activeCount).toBe(0);
    expect(a.states[0]).toEqual({ status: 'free', note: null });
  });

  it('does nothing with zero voices', () => {
    const a = new VoiceAllocator(0);
    expect(a.noteOn(60)).toBeNull();
    expect(a.noteOff(60)).toBeNull();
  });
});

describe('VoiceAllocator (mono)', () => {
  it('plays every note on voice 0 and stays held while any note is down', () => {
    const a = new VoiceAllocator(1);
    expect(a.noteOn(60)).toEqual({ voice: 0, previous: null });
    expect(a.noteOn(64)).toEqual({ voice: 0, previous: null });
    expect(a.noteOff(64)).toBeNull();
    expect(a.statusOf(0)).toBe('held');
    expect(a.noteOff(60)).toBe(0);
    expect(a.statusOf(0)).toBe('released');
  });

  it('releaseAll clears the held notes', () => {
    const a = new VoiceAllocator(1);
    a.noteOn(60);
    a.noteOn(64);
    expect(a.releaseAll()).toEqual([0]);
    a.noteOn(67);
    expect(a.noteOff(67)).toBe(0);
  });
});
