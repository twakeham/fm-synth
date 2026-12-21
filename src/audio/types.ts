import type { NoteEvent } from '@/input/notes';
import type { ParamValue } from '@/model/types';

/*
 * Contracts between the audio runtime and per-node audio factories.
 * Framework-free: no React imports in `src/audio/`.
 */

export interface BuildContext {
  ctx: BaseAudioContext;
  /** Where the Output node sends audio (the engine's master bus). */
  destination: AudioNode;
}

/** The live Web Audio implementation of one graph node. */
export interface AudioNodeHandle {
  /** Input port id → the AudioNode or AudioParam that edges into that port connect to. */
  inputs: Readonly<Record<string, AudioNode | AudioParam>>;
  /** Output port id → the AudioNode that edges from that port connect from. */
  outputs: Readonly<Record<string, AudioNode>>;
  /** Applies a parameter change; numeric params should be smoothed to avoid clicks. */
  setParam: (id: string, value: ParamValue) => void;
  /** Called after connections change with the set of input ports that have edges. */
  onInputsChanged?: (connected: ReadonlySet<string>) => void;
  /** Optional per-channel analyser taps for visualisation (e.g. the Scope node). */
  analysers?: readonly AnalyserNode[];
  /** Receives note events (e.g. the Keyboard node). */
  onNote?: (event: NoteEvent) => void;
  /** For envelope-like nodes: true once the output has decayed to silence. */
  isIdle?: () => boolean;
  dispose: () => void;
}

export type AudioFactory = (
  build: BuildContext,
  params: Readonly<Record<string, ParamValue>>,
) => AudioNodeHandle;
