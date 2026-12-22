import { StickyNote } from 'lucide-react';
import type { NodeDefinition } from '../types';
import { commentHelp } from './help';

export const commentNode: NodeDefinition = {
  type: 'comment',
  label: 'Comment',
  description: 'A sticky note for annotating the patch. Ignored by the audio engine.',
  category: 'structure',
  icon: StickyNote,
  keywords: ['note', 'sticky', 'annotation', 'text'],
  defaultDomain: 'auto',
  view: 'comment',
  inputs: [],
  outputs: [],
  params: [],
  defaultData: () => ({ text: '' }),
  help: commentHelp,
};
