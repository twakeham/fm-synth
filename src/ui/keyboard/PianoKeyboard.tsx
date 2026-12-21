import { Minus, Plus } from 'lucide-react';
import {
  useEffect,
  useRef,
  useSyncExternalStore,
  type KeyboardEvent,
  type PointerEvent,
} from 'react';
import { audioEngine } from '@/audio/engine';
import { noteBus } from '@/input/noteBus';
import { isBlackKey, noteName } from '@/input/notes';
import { KEYBOARD_MAX_OCTAVE, KEYBOARD_MIN_OCTAVE, useUiStore } from '@/state/uiStore';
import { octaveStart, velocityFromPosition } from './pianoMath';
import './PianoKeyboard.css';

export const PIANO_OCTAVES = 4;
export const PIANO_SOURCE = 'piano';

function keyFromPoint(x: number, y: number): HTMLElement | null {
  return (
    (document.elementFromPoint?.(x, y) as HTMLElement | null)?.closest<HTMLElement>(
      '[data-note]',
    ) ?? null
  );
}

function velocityAt(key: HTMLElement, clientY: number): number {
  const rect = key.getBoundingClientRect();
  return velocityFromPosition(rect.height ? (clientY - rect.top) / rect.height : 1);
}

/** Starts audio if needed so pressing a key is always audible. */
function ensureAudio() {
  if (audioEngine.getState().status !== 'running') void audioEngine.start();
}

/**
 * On-screen piano: click or drag across keys to play (monophonic glide),
 * velocity from the vertical strike position, octave shift buttons. Keys
 * light up for notes from any source on the NoteBus.
 */
export function PianoKeyboard() {
  const octave = useUiStore((s) => s.keyboardOctave);
  const setOctave = useUiStore((s) => s.setKeyboardOctave);
  const active = useSyncExternalStore(noteBus.subscribeActive, noteBus.getActiveNotes);
  const playing = useRef<number | null>(null);

  const first = octaveStart(octave);
  const notes = Array.from({ length: PIANO_OCTAVES * 12 + 1 }, (_, i) => first + i);
  const whites = notes.filter((n) => !isBlackKey(n));
  const whiteWidth = 100 / whites.length;

  const play = (note: number, velocity: number) => {
    if (playing.current === note) return;
    release();
    ensureAudio();
    playing.current = note;
    noteBus.noteOn(note, velocity, PIANO_SOURCE);
  };
  const release = () => {
    if (playing.current === null) return;
    noteBus.noteOff(playing.current, PIANO_SOURCE);
    playing.current = null;
  };

  // Don't leave a note hanging if the panel closes mid-press.
  useEffect(
    () => () => {
      if (playing.current !== null) noteBus.noteOff(playing.current, PIANO_SOURCE);
    },
    [],
  );

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    const key = (event.target as HTMLElement).closest<HTMLElement>('[data-note]');
    if (!key) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    play(Number(key.dataset['note']), velocityAt(key, event.clientY));
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    if (playing.current === null) return;
    const key = keyFromPoint(event.clientX, event.clientY);
    if (key) play(Number(key.dataset['note']), velocityAt(key, event.clientY));
  };

  const onKeyDown = (note: number) => (event: KeyboardEvent<HTMLDivElement>) => {
    if ((event.key === 'Enter' || event.key === ' ') && !event.repeat) {
      event.preventDefault();
      play(note, 0.8);
    }
  };

  const onKeyUp = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'Enter' || event.key === ' ') release();
  };

  const keyProps = (note: number) => ({
    role: 'button' as const,
    tabIndex: 0,
    'aria-label': noteName(note),
    'aria-pressed': active.has(note),
    'data-note': note,
    'data-testid': `piano-key-${note}`,
    onKeyDown: onKeyDown(note),
    onKeyUp,
  });

  return (
    <div className="piano">
      <div className="piano-toolbar">
        <button
          type="button"
          className="clickable-icon"
          aria-label="Octave down"
          disabled={octave <= KEYBOARD_MIN_OCTAVE}
          onClick={() => setOctave(octave - 1)}
          data-testid="octave-down"
        >
          <Minus size={14} aria-hidden="true" />
        </button>
        <span className="piano-range" data-testid="piano-range">
          {noteName(first)}–{noteName(notes.at(-1)!)}
        </span>
        <button
          type="button"
          className="clickable-icon"
          aria-label="Octave up"
          disabled={octave >= KEYBOARD_MAX_OCTAVE}
          onClick={() => setOctave(octave + 1)}
          data-testid="octave-up"
        >
          <Plus size={14} aria-hidden="true" />
        </button>
      </div>
      {/* Pointer handling lives on the container so a drag can glide across keys. */}
      <div
        className="piano-keys"
        role="group"
        aria-label="Piano keyboard"
        data-testid="piano"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
      >
        {whites.map((note) => (
          <div
            key={note}
            className={`piano-key is-white${active.has(note) ? ' is-active' : ''}`}
            {...keyProps(note)}
          >
            {note % 12 === 0 && <span className="piano-label">{noteName(note)}</span>}
          </div>
        ))}
        {notes.filter(isBlackKey).map((note) => {
          const whitesBefore = whites.filter((w) => w < note).length;
          return (
            <div
              key={note}
              className={`piano-key is-black${active.has(note) ? ' is-active' : ''}`}
              style={{ left: `${whitesBefore * whiteWidth}%`, width: `${whiteWidth * 0.6}%` }}
              {...keyProps(note)}
            />
          );
        })}
      </div>
    </div>
  );
}
