import { create } from 'zustand';
import { NO_VOICES, type EngineState } from '@/audio/engine';

/** Mirror of the audio engine's state for React (status bar, banner, ribbon). */
export const useEngineStore = create<EngineState>()(() => ({
  status: 'off',
  sampleRate: null,
  error: null,
  voices: NO_VOICES,
  overloaded: false,
}));
