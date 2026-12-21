import {
  audioEngine,
  type EngineSnapshot,
  type EngineState,
  type EngineStats,
} from '@/audio/engine';
import type { Level } from '@/audio/analysis';
import type { VoiceStats } from '@/audio/voicePool';
import { noteBus } from '@/input/noteBus';
import type { Graph } from '@/model/types';
import { getActivePatchStore } from '@/state/patchStores';

/**
 * Hooks for e2e tests, exposed on `window.__fmTest` only in test mode
 * (`?test` in the URL or Vite's `test` mode).
 */
export interface FmTestApi {
  getGraph: () => Graph | null;
  getAudioState: () => EngineState;
  /** RMS and peak level (dBFS) at the master bus. */
  getLevel: () => Level | null;
  /** Dominant frequency (Hz) at the master bus, or null when silent. */
  getPeakFrequency: () => number | null;
  getSpectrum: () => number[] | null;
  /** Hot-patching counters: total syncs/ops and the op kinds of the last non-empty sync. */
  getEngineStats: () => EngineStats;
  /** Node and edge ids live in the audio graph. */
  getEngineSnapshot: () => EngineSnapshot;
  /** Plays notes through the NoteBus (velocity 0..1). */
  noteOn: (note: number, velocity?: number) => void;
  noteOff: (note: number) => void;
  getActiveNotes: () => number[];
  /** Active (sounding) and total voices; total is 0 when the patch has no Keyboard. */
  getVoices: () => VoiceStats;
}

declare global {
  interface Window {
    __fmTest?: FmTestApi;
  }
}

export function isTestMode(): boolean {
  return import.meta.env.MODE === 'test' || new URLSearchParams(window.location.search).has('test');
}

export function installTestHooks(): void {
  if (!isTestMode()) return;
  window.__fmTest = {
    getGraph: () => getActivePatchStore()?.getState().doc.graph ?? null,
    getAudioState: () => audioEngine.getState(),
    getLevel: () => audioEngine.measureLevel(),
    getPeakFrequency: () => audioEngine.measurePeakFrequency(),
    getSpectrum: () => {
      const spectrum = audioEngine.getSpectrum();
      return spectrum ? [...spectrum] : null;
    },
    getEngineStats: () => audioEngine.getStats(),
    getEngineSnapshot: () => audioEngine.getSnapshot(),
    noteOn: (note, velocity = 0.8) => noteBus.noteOn(note, velocity, 'test'),
    noteOff: (note) => noteBus.noteOff(note, 'test'),
    getActiveNotes: () => [...noteBus.getActiveNotes()].sort((a, b) => a - b),
    getVoices: () => audioEngine.getState().voices,
  };
}
