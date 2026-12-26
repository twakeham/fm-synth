import type { AddNodeResult } from '@/state/patchStore';

/**
 * Bridge from UI outside the canvas (palette, commands) to the mounted graph
 * editor, which owns the React Flow viewport.
 */
export interface EditorApi {
  addNodeAtCenter: (type: string) => AddNodeResult;
  /** Pans (keeping the zoom) so the node is centred in view. */
  revealNode: (id: string) => void;
}

let current: EditorApi | null = null;

export function setEditorApi(api: EditorApi | null): void {
  current = api;
}

export function getEditorApi(): EditorApi | null {
  return current;
}

export const NODE_DRAG_MIME = 'application/x-fm-synth-node';
