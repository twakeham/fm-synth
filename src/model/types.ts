/**
 * Framework-free graph model. This module (and everything in `src/model/`)
 * must not import React, React Flow, or Web Audio.
 */

/** `notes` carries note events (note processors such as Chord → Keyboard), not signals. */
export type PortType = 'audio' | 'control' | 'gate' | 'pitch' | 'notes';
export const PORT_TYPES: readonly PortType[] = ['audio', 'control', 'gate', 'pitch', 'notes'];

export type Domain = 'auto' | 'voice' | 'global';
export type ParamValue = number | string | boolean;

export interface XY {
  x: number;
  y: number;
}

export interface PortSpec {
  id: string;
  label: string;
  type: PortType;
  /** Cycles may pass through this input (e.g. Delay input, Operator feedback). */
  feedback?: boolean;
  /** Extra source types this input accepts beyond the port-type rules (e.g. Scope inputs take gates). */
  accepts?: readonly PortType[];
  /** Set when the input is a parameter's modulation socket; holds the param id. */
  param?: string;
  /** Depth control for edges into this input (e.g. the FM index); overrides param-derived depth. */
  amount?: NumberParamSpec;
}

interface ParamSpecBase {
  id: string;
  label: string;
  description?: string;
}

export interface NumberParamSpec extends ParamSpecBase {
  kind: 'number';
  min: number;
  max: number;
  default: number;
  step?: number;
  unit?: string;
  /** Knob mapping. `exponential` requires min > 0; `cubic` is symmetric, fine near the centre. */
  curve?: 'linear' | 'exponential' | 'cubic';
  /** Exposes a control-rate modulation input. Defaults to true. */
  modulatable?: boolean;
  /** The modulation input may close a feedback loop. */
  feedback?: boolean;
  /** Fixed decimal places for display; auto when omitted. */
  precision?: number;
}

export interface EnumParamSpec extends ParamSpecBase {
  kind: 'enum';
  options: readonly { value: string; label: string }[];
  default: string;
}

export interface BooleanParamSpec extends ParamSpecBase {
  kind: 'boolean';
  default: boolean;
}

export type ParamSpec = NumberParamSpec | EnumParamSpec | BooleanParamSpec;

export interface PortRef {
  node: string;
  port: string;
}

export interface GraphNode {
  id: string;
  /** Node registry key, e.g. `operator`. */
  type: string;
  position: XY;
  params: Record<string, ParamValue>;
  domain?: Domain;
  label?: string;
  /** For group nodes (Phase 10). */
  subgraph?: Graph;
  /** Free-form per-node data, e.g. comment text or sequencer steps. */
  data?: Record<string, unknown>;
}

export interface GraphEdge {
  id: string;
  source: PortRef;
  target: PortRef;
  /** Modulation depth, applied when the target is a parameter modulation input. */
  amount?: number;
}

export interface Graph {
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface PatchSettings {
  voices: number;
  tempo?: number;
}

export interface PatchMeta {
  created: string;
  modified: string;
  tags?: string[];
}

export interface PatchDoc {
  schemaVersion: number;
  id: string;
  name: string;
  settings: PatchSettings;
  graph: Graph;
  meta: PatchMeta;
}

export interface NodePorts {
  inputs: readonly PortSpec[];
  outputs: readonly PortSpec[];
}

/** Resolves a node's ports; injected so the model stays independent of the node registry. */
export type PortResolver = (node: GraphNode) => NodePorts | undefined;
