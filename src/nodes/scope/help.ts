import type { NodeHelp } from '../types';
import { SCOPE_RANGES, formatRange } from './options';

const CHANNELS = [1, 2, 3, 4];
const COLOURS = ['purple', 'teal', 'orange', 'pink'];

export const scopeHelp: NodeHelp = {
  summary:
    'Shows signals as waveforms or spectra, up to four at once in different colours. It passes each input straight through, so you can put it anywhere in a signal path. While audio is paused it shows a static preview.',
  inputs: Object.fromEntries(
    CHANNELS.map((n, i) => [
      `in${n}`,
      `Signal for trace ${n} (${COLOURS[i]}). Accepts audio, control and gate signals.`,
    ]),
  ),
  outputs: Object.fromEntries(
    CHANNELS.map((n) => [`out${n}`, `In ${n}, passed through unchanged.`]),
  ),
  params: {
    mode: 'What to draw.',
    range: 'The vertical scale. Signals beyond it are flagged with a red CLIP warning.',
    window: 'How much time the waveform view spans, in ms. Longer shows more cycles.',
  },
  options: {
    mode: {
      scope: 'The waveform over time, steadied on channel 1 so repeating waves stand still.',
      spectrum: 'How loud each frequency is: FM sidebands show up as separate peaks.',
    },
    range: Object.fromEntries(
      SCOPE_RANGES.map((r) => [
        String(r),
        `Show ${formatRange(r)}.${r === 1 ? ' Full scale for audio.' : ''}`,
      ]),
    ),
  },
  tips: [
    'The Scope tab in the bottom panel can show any Scope node larger, with its own range and time.',
    'Hide the display with the chevron in the node’s header to keep the canvas tidy.',
  ],
};
