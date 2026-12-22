import { disconnectAll, numberParam } from '@/audio/params';
import type { AudioFactory } from '@/audio/types';
import { MonoNoteStack } from '@/input/monoStack';
import { A4_NOTE, noteToFrequency } from '@/input/notes';

/** Length of the Trig output's pulse on each note-on. */
export const TRIGGER_PULSE_SECONDS = 0.005;

/**
 * One voice of the Voices node: steady pitch, gate, trigger, velocity and
 * aftertouch signals driven by that voice's note events (the VoicePool sends
 * each voice its notes). With a single voice it plays mono: last-note
 * priority, and releasing the top note falls back to the previous held note
 * with the gate kept open. Trig pulses on every note-on, including legato
 * ones where the gate stays high, so it can retrigger envelopes.
 */
export const createVoicesAudio: AudioFactory = ({ ctx }, params) => {
  const source = (offset: number) => {
    const node = new ConstantSourceNode(ctx, { offset });
    node.start();
    return node;
  };
  const pitch = source(noteToFrequency(A4_NOTE));
  const gate = source(0);
  const trigger = source(0);
  const velocity = source(0);
  const aftertouch = source(0);
  const sources = [pitch, gate, trigger, velocity, aftertouch];
  const stack = new MonoNoteStack();
  let transpose = numberParam(params['transpose'], 0);
  let lastNote = A4_NOTE;
  let pulseEnd = -Infinity;

  const setPitch = (time: number) =>
    pitch.offset.setValueAtTime(noteToFrequency(lastNote + transpose), time);

  const pulse = (time: number) => {
    const { offset } = trigger;
    offset.cancelScheduledValues(time);
    let rise = time;
    // Still high from the previous note: drop for one sample so this note gets its own edge.
    if (time < pulseEnd) {
      offset.setValueAtTime(0, time);
      rise = time + 1 / ctx.sampleRate;
    }
    offset.setValueAtTime(1, rise);
    pulseEnd = rise + TRIGGER_PULSE_SECONDS;
    offset.setValueAtTime(0, pulseEnd);
  };

  return {
    inputs: {},
    outputs: { pitch, gate, trigger, velocity, aftertouch },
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
        if (event.kind === 'noteOn') {
          // A voice can be re-used before an earlier note's scheduled release
          // (arpeggios, sequences); that stale release must not cut this note.
          for (const source of [pitch, velocity, gate]) source.offset.cancelScheduledValues(time);
        }
        lastNote = current.note;
        setPitch(time);
        velocity.offset.setValueAtTime(current.velocity, time);
        gate.offset.setValueAtTime(1, time);
        if (event.kind === 'noteOn') pulse(time);
      } else {
        gate.offset.setValueAtTime(0, time);
      }
    },
    dispose: () => {
      for (const node of sources) node.stop();
      disconnectAll(...sources);
    },
  };
};
