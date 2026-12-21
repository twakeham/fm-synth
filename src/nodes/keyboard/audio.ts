import { disconnectAll, numberParam } from '@/audio/params';
import type { AudioFactory } from '@/audio/types';
import { MonoNoteStack } from '@/input/monoStack';
import { A4_NOTE, noteToFrequency } from '@/input/notes';

/**
 * Keyboard / MIDI In (monophonic for now): steady pitch, gate, velocity and
 * aftertouch signals driven by note events. Last-note priority; releasing the
 * top note falls back to the previous held note with the gate kept open.
 * Pitch starts at A4 so patches sound sensible before any note is played.
 */
export const createKeyboardAudio: AudioFactory = ({ ctx }, params) => {
  const source = (offset: number) => {
    const node = new ConstantSourceNode(ctx, { offset });
    node.start();
    return node;
  };
  const pitch = source(noteToFrequency(A4_NOTE));
  const gate = source(0);
  const velocity = source(0);
  const aftertouch = source(0);
  const stack = new MonoNoteStack();
  let transpose = numberParam(params['transpose'], 0);
  let lastNote = A4_NOTE;

  const setPitch = (time: number) =>
    pitch.offset.setValueAtTime(noteToFrequency(lastNote + transpose), time);

  return {
    inputs: {},
    outputs: { pitch, gate, velocity, aftertouch },
    setParam: (id, value) => {
      if (id !== 'transpose') return;
      transpose = numberParam(value, 0);
      setPitch(ctx.currentTime);
    },
    onNote: (event) => {
      const time = Math.max(event.time ?? 0, ctx.currentTime);
      const current =
        event.kind === 'noteOn'
          ? stack.press(event.note, event.velocity)
          : event.kind === 'noteOff'
            ? stack.release(event.note)
            : (stack.clear(), null);
      if (current) {
        lastNote = current.note;
        setPitch(time);
        velocity.offset.setValueAtTime(current.velocity, time);
        gate.offset.setValueAtTime(1, time);
      } else {
        gate.offset.setValueAtTime(0, time);
      }
    },
    dispose: () => {
      for (const node of [pitch, gate, velocity, aftertouch]) node.stop();
      disconnectAll(pitch, gate, velocity, aftertouch);
    },
  };
};
