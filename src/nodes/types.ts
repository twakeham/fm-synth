import type { LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';
import type { AudioFactory } from '@/audio/types';
import type { Domain, GraphNode, ParamSpec, PortSpec } from '@/model/types';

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
  /**
   * Note-driven node that defines the voice domain (the Keyboard): it is
   * instantiated once per voice, and everything downstream of it is per-voice
   * unless pinned global.
   */
  voiceSource?: boolean;
  /** Signal inputs. Parameter modulation inputs are derived from `params`. */
  inputs: readonly PortSpec[];
  outputs: readonly PortSpec[];
  params: readonly ParamSpec[];
  /** At most one per patch. */
  singleton?: boolean;
  /** Which canvas component renders the node. Defaults to `synth`. */
  view?: 'synth' | 'comment';
  /** Node card width in px (default 200). */
  width?: number;
  /** Extra UI rendered below the params, e.g. the scope display. Hideable from the header. */
  Body?: ComponentType<NodeBodyProps>;
  /** Name of the `Body` in its show/hide toggle (default "display"). */
  bodyLabel?: string;
  defaultData?: () => Record<string, unknown>;
  /** URLs of AudioWorklet modules `createAudio` needs (loaded once per audio context). */
  worklets?: readonly string[];
  createAudio?: AudioFactory;
}

export interface NodeBodyProps {
  nodeId: string;
  node: GraphNode;
  /** Ids of this node's input ports that currently have edges. */
  connectedInputs: ReadonlySet<string>;
}
