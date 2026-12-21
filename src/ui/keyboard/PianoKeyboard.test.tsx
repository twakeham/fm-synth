import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { noteBus } from '@/input/noteBus';
import { DEFAULT_KEYBOARD_OCTAVE, useUiStore } from '@/state/uiStore';
import { PIANO_OCTAVES, PianoKeyboard } from './PianoKeyboard';
import { octaveStart, velocityFromPosition } from './pianoMath';

const key = (note: number) => screen.getByTestId(`piano-key-${note}`);

beforeEach(() => {
  useUiStore.setState({ keyboardOctave: DEFAULT_KEYBOARD_OCTAVE });
});

afterEach(() => {
  noteBus.allNotesOff('test');
});

describe('piano maths', () => {
  it('maps octaves to MIDI notes and strike position to velocity', () => {
    expect(octaveStart(4)).toBe(60);
    expect(velocityFromPosition(0)).toBe(0.25);
    expect(velocityFromPosition(1)).toBe(1);
    expect(velocityFromPosition(2)).toBe(1);
  });
});

describe('PianoKeyboard', () => {
  it(`shows ${PIANO_OCTAVES} octaves plus a top C from the chosen octave`, () => {
    render(<PianoKeyboard />);
    expect(screen.getByTestId('piano-range')).toHaveTextContent('C3–C7');
    expect(screen.getAllByRole('button', { name: /^[A-G]#?\d$/ })).toHaveLength(
      PIANO_OCTAVES * 12 + 1,
    );
  });

  it('shifts octaves within limits', async () => {
    const user = userEvent.setup();
    useUiStore.setState({ keyboardOctave: 5 });
    render(<PianoKeyboard />);
    await user.click(screen.getByRole('button', { name: 'Octave up' }));
    expect(screen.getByTestId('piano-range')).toHaveTextContent('C6–C10');
    expect(screen.getByRole('button', { name: 'Octave up' })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: 'Octave down' }));
    expect(useUiStore.getState().keyboardOctave).toBe(5);
  });

  it('plays a note on press and releases it on pointer up', () => {
    const listener = vi.fn();
    const off = noteBus.subscribe(listener);
    render(<PianoKeyboard />);
    fireEvent.pointerDown(key(60), { button: 0, clientY: 0, pointerId: 1 });
    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: 'noteOn', note: 60, source: 'piano' }),
    );
    expect(key(60)).toHaveAttribute('aria-pressed', 'true');
    fireEvent.pointerUp(screen.getByTestId('piano'), { pointerId: 1 });
    expect(listener).toHaveBeenLastCalledWith(
      expect.objectContaining({ kind: 'noteOff', note: 60 }),
    );
    expect(key(60)).toHaveAttribute('aria-pressed', 'false');
    off();
  });

  it('plays the focused key with Enter', async () => {
    const user = userEvent.setup();
    render(<PianoKeyboard />);
    key(62).focus();
    await user.keyboard('{Enter>}');
    expect(noteBus.getActiveNotes().has(62)).toBe(true);
    await user.keyboard('{/Enter}');
    expect(noteBus.getActiveNotes().has(62)).toBe(false);
  });

  it('highlights notes played from other sources', () => {
    render(<PianoKeyboard />);
    act(() => noteBus.noteOn(64, 1, 'midi'));
    expect(key(64)).toHaveClass('is-active');
  });

  it('releases a held note when unmounted', () => {
    const { unmount } = render(<PianoKeyboard />);
    fireEvent.pointerDown(key(60), { button: 0, clientY: 0, pointerId: 1 });
    unmount();
    expect(noteBus.getActiveNotes().size).toBe(0);
  });
});
