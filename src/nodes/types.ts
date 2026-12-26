import type { LucideIcon } from 'lucide-react';
import type { ComponentType } from 'react';
import type { AudioFactory } from '@/audio/types';
import type { NoteProcessorFactory } from '@/input/noteProcessor';
import type { Domain, GraphNode, ParamSpec, PortSpec, XY } from '@/model/types';

export type NodeCategory =
  'io' | 'notes' | 'source' | 'modulator' | 'processor' | 'effect' | 'utility' | 'structure';

export const NODE_CATEGORIES: readonly { id: NodeCategory; label: string }[] = [
  { id: 'io', label: 'Input / Output' },
  { id: 'notes', label: 'Notes' },
  { id: 'source', label: 'Sources' },
  { id: 'modulator', label: 'Modulators' },
  { id: 'processor', label: 'Processors' },
  { id: 'effect', label: 'Effects' },
  { id: 'utility', label: 'Utilities' },
  { id: 'structure', label: 'Structure' },
];

/**
 * Text for the node's Help tab. Every input, output and parameter needs an
 * entry (a param may rely on its spec's `description` instead), and every enum
 * option an explanation; registry tests enforce this.
 */
export interface NodeHelp {
  /** What the node is for, in a sentence or three. */
  summary: string;
  inputs?: Readonly<Record<string, string>>;
  outputs?: Readonly<Record<string, string>>;
  params?: Readonly<Record<string, string>>;
  /** Per enum param: option value → what it does. */
  options?: Readonly<Record<string, Readonly<Record<string, string>>>>;
  tips?: readonly string[];
}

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
   * Note-driven node that defines the voice domain (Voices): it is
   * instantiated once per voice, and everything downstream of it is per-voice
   * unless pinned global.
   */
  voiceSource?: boolean;
  /** Where played notes (piano/MIDI) enter the patch (the Keyboard); has a `notes` output. */
  noteSource?: boolean;
  /**
   * A node added along with this one when the patch has none of `type`, wired
   * `type.output` → `this.input` and placed at `offset` from this node.
   */
  companion?: { type: string; output: string; input: string; offset: XY };
  /** Signal inputs. Parameter modulation inputs are derived from `params`. */
  inputs: readonly PortSpec[];
  outputs: readonly PortSpec[];
  params: readonly ParamSpec[];
  /**
   * Named sections for the Inspector, in order; each param in exactly one.
   * Omitted for nodes with few params (one untitled section).
   */
  paramGroups?: readonly ParamGroup[];
  /** The node only makes sense in its default domain (Output, Scope): no Polyphony choice. */
  domainLocked?: boolean;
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
  /**
   * Id of a choice param (values `voice`/`global`) that pins the node's
   * domain while its own `domain` is `auto`, e.g. the LFO's Shared/Per voice.
   */
  domainParam?: string;
  createAudio?: AudioFactory;
  /**
   * Id of the `notes` input this node takes note events from. When it's
   * connected, the node receives the upstream note processor's output instead
   * of the played notes (piano/MIDI).
   */
  noteInput?: string;
  /** For note processors (e.g. Chord): transforms note events before voices play them. */
  createNoteProcessor?: NoteProcessorFactory;
  /** Help-tab text (right sidebar). */
  help: NodeHelp;
}

export interface ParamGroup {
  label: string;
  params: readonly string[];
}

export interface NodeBodyProps {
  nodeId: string;
  node: GraphNode;
  /** Ids of this node's input ports that currently have edges. */
  connectedInputs: ReadonlySet<string>;
}
