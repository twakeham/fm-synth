/**
 * Indirection that lets node UIs (e.g. the Scope) read audio data without
 * importing the engine or preview renderer, which would create an import
 * cycle through the node registry. `bindAudio` installs the lookups.
 */

/** A static snapshot of a scope's inputs, rendered offline while audio isn't running. */
export interface ScopeCapture {
  sampleRate: number;
  /** Per input channel: the most recent time-domain samples. */
  timeDomain: readonly Float32Array[];
  /** Per input channel: dB magnitude spectrum. */
  spectrum: readonly Float32Array[];
}

type LiveLookup = (nodeId: string) => readonly AnalyserNode[] | null;
type PreviewLookup = (nodeId: string) => ScopeCapture | null;

let liveLookup: LiveLookup = () => null;
let previewLookup: PreviewLookup = () => null;

export function setLiveAnalyserLookup(fn: LiveLookup): void {
  liveLookup = fn;
}

export function setPreviewLookup(fn: PreviewLookup): void {
  previewLookup = fn;
}

/** Per-channel analysers of a live node, or null when audio isn't running. */
export function getLiveAnalysers(nodeId: string): readonly AnalyserNode[] | null {
  return liveLookup(nodeId);
}

export function getPreviewCapture(nodeId: string): ScopeCapture | null {
  return previewLookup(nodeId);
}
