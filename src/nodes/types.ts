import type { LucideIcon } from 'lucide-react';
import type { AudioFactory } from '@/audio/types';
import type { Domain, ParamSpec, PortSpec } from '@/model/types';

export type NodeCategory =
  'io' | 'source' | 'modulator' | 'processor' | 'effect' | 'utility' | 'structure';

export const NODE_CATEGORIES: readonly { id: NodeCategory; label: string }[] = [
  { id: 'io', label: 'Input / Output' },
  { id: 'source', label: 'Sources' },
  { id: 'modulator', label: 'Modulators' },
  { id: 'processor', label: 'Processors' },
  { id: 'effect', label: 'Effects' },
  { id: 'utility', label: 'Utilities' },
  { id: 'structure', label: 'Structure' },
];

/**
 * Self-contained description of a node type. Nodes without `createAudio`
 * are silent (UI-only like Comment, or audio not implemented yet).
 * Phase 6 adds an optional custom `Body` component.
 */
export interface NodeDefinition {
  type: string;
  label: string;
  description: string;
  category: NodeCategory;
  icon: LucideIcon;
  /** Extra search terms for the palette and command palette. */
  keywords?: readonly string[];
  defaultDomain: Domain;
  /** Signal inputs. Parameter modulation inputs are derived from `params`. */
  inputs: readonly PortSpec[];
  outputs: readonly PortSpec[];
  params: readonly ParamSpec[];
  /** At most one per patch. */
  singleton?: boolean;
  /** Which canvas component renders the node. Defaults to `synth`. */
  view?: 'synth' | 'comment';
  defaultData?: () => Record<string, unknown>;
  createAudio?: AudioFactory;
}
