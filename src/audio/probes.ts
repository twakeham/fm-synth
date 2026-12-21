/**
 * Indirection that lets node UIs (e.g. the Scope) read live analyser taps
 * without importing the engine, which would create an import cycle through
 * the node registry. `bindAudio` points this at the running engine.
 */
type AnalyserLookup = (nodeId: string) => AnalyserNode | null;

let lookup: AnalyserLookup = () => null;

export function setAnalyserLookup(fn: AnalyserLookup): void {
  lookup = fn;
}

export function getNodeAnalyser(nodeId: string): AnalyserNode | null {
  return lookup(nodeId);
}
