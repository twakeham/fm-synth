import { useMemo } from 'react';
import { noteName } from '@/input/notes';
import type { NodeBodyProps } from '../types';
import { chordNotes } from './chords';
import { chordSettings } from './processor';

const PREVIEW_ROOT = 60;

/** Shows what the Chord node plays for middle C with its current settings. */
export function ChordBody({ node }: NodeBodyProps) {
  const notes = useMemo(() => chordNotes(PREVIEW_ROOT, chordSettings(node.params)), [node.params]);
  return (
    <div className="chord-body" data-testid="chord-preview">
      <span className="chord-preview-root">{noteName(PREVIEW_ROOT)} →</span>{' '}
      {notes.map(noteName).join(' ')}
    </div>
  );
}
