import { describe, expect, it, vi } from 'vitest';
import { MonoNoteStack } from './monoStack';
import { NoteBus } from './noteBus';
import { isBlackKey, noteName, noteToFrequency } from './notes';

describe('note helpers', () => {
  it('converts MIDI notes to frequencies (A4 = 440 Hz)', () => {
    expect(noteToFrequency(69)).toBe(440);
    expect(noteToFrequency(81)).toBe(880);
    expect(noteToFrequency(60)).toBeCloseTo(261.626, 3);
  });

  it('names notes with octave numbers (middle C = C4) and spots black keys', () => {
    expect(noteName(60)).toBe('C4');
    expect(noteName(61)).toBe('C#4');
    expect(noteName(21)).toBe('A0');
    expect(isBlackKey(61)).toBe(true);
    expect(isBlackKey(64)).toBe(false);
  });
});

describe('NoteBus', () => {
  it('forwards events and tracks held notes', () => {
    const bus = new NoteBus();
    const listener = vi.fn();
    bus.subscribe(listener);
    bus.noteOn(60, 0.5, 'test');
    bus.noteOn(64, 2, 'test');
    expect(listener).toHaveBeenLastCalledWith({
      kind: 'noteOn',
      note: 64,
      velocity: 1,
      source: 'test',
    });
    expect([...bus.getActiveNotes()]).toEqual([60, 64]);

    bus.noteOff(60, 'test');
    expect([...bus.getActiveNotes()]).toEqual([64]);
    bus.allNotesOff('panic');
    expect(bus.getActiveNotes().size).toBe(0);
    expect(listener).toHaveBeenCalledTimes(4);
  });

  it('notifies active-note subscribers only when the held set changes', () => {
    const bus = new NoteBus();
    const onActive = vi.fn();
    bus.subscribeActive(onActive);
    const before = bus.getActiveNotes();
    bus.noteOff(60, 'test');
    expect(onActive).not.toHaveBeenCalled();
    expect(bus.getActiveNotes()).toBe(before);
    bus.noteOn(60, 1, 'test');
    expect(onActive).toHaveBeenCalledOnce();
  });
});

describe('MonoNoteStack', () => {
  it('plays the most recent note and falls back to earlier held notes', () => {
    const stack = new MonoNoteStack();
    expect(stack.press(60, 0.5)).toEqual({ note: 60, velocity: 0.5 });
    expect(stack.press(64, 0.9)).toEqual({ note: 64, velocity: 0.9 });
    expect(stack.release(64)).toEqual({ note: 60, velocity: 0.5 });
    expect(stack.release(60)).toBeNull();
  });

  it('keeps the current note when an earlier one is released, and re-presses move to the top', () => {
    const stack = new MonoNoteStack();
    stack.press(60, 1);
    stack.press(64, 1);
    expect(stack.release(60)).toEqual({ note: 64, velocity: 1 });
    stack.press(67, 1);
    stack.press(64, 0.2);
    expect(stack.current).toEqual({ note: 64, velocity: 0.2 });
    stack.clear();
    expect(stack.current).toBeNull();
  });
});
