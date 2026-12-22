import { createId } from '@/model/ids';
import { defaultParamValues, isModulatable, modulationAmountSpec } from '@/model/params';
import type {
  GraphNode,
  NodePorts,
  NumberParamSpec,
  PortResolver,
  PortSpec,
  XY,
} from '@/model/types';
import { arpNode } from './arp';
import { chordNode } from './chord';
import { commentNode } from './comment';
import { constantNode } from './constant';
import { delayNode } from './delay';
import { distortionNode } from './distortion';
import { envelopeNode } from './envelope';
import { filterNode } from './filter';
import { gainNode } from './gain';
import { keyboardNode } from './keyboard';
import { lfoNode } from './lfo';
import { mathNode } from './math';
import { mixerNode } from './mixer';
import { noiseNode } from './noise';
import { operatorNode } from './operator';
import { outputNode } from './output';
import { reverbNode } from './reverb';
import { scopeNode } from './scope';
import type { NodeCategory, NodeDefinition } from './types';
import { voicesNode } from './voices';

export class NodeRegistry {
  private readonly definitions = new Map<string, NodeDefinition>();
  private readonly portsCache = new Map<string, NodePorts>();

  constructor(definitions: readonly NodeDefinition[] = []) {
    definitions.forEach((d) => this.register(d));
  }

  register(definition: NodeDefinition): void {
    if (this.definitions.has(definition.type)) {
      throw new Error(`Node type "${definition.type}" is already registered`);
    }
    this.definitions.set(definition.type, definition);
  }

  get(type: string): NodeDefinition | undefined {
    return this.definitions.get(type);
  }

  list(): NodeDefinition[] {
    return [...this.definitions.values()];
  }

  byCategory(category: NodeCategory): NodeDefinition[] {
    return this.list().filter((d) => d.category === category);
  }

  /** Signal inputs followed by one control input per modulatable parameter. */
  getPorts(type: string): NodePorts | undefined {
    const cached = this.portsCache.get(type);
    if (cached) return cached;
    const definition = this.get(type);
    if (!definition) return undefined;
    const paramInputs: PortSpec[] = definition.params.filter(isModulatable).map((p) => ({
      id: p.id,
      label: p.label,
      type: 'control',
      param: p.id,
      ...(p.feedback ? { feedback: true } : {}),
    }));
    const ports = { inputs: [...definition.inputs, ...paramInputs], outputs: definition.outputs };
    this.portsCache.set(type, ports);
    return ports;
  }

  resolvePorts: PortResolver = (node) => this.getPorts(node.type);

  /** Depth spec for edges into `portId` of a `type` node, if that port modulates a parameter. */
  getAmountSpec(type: string, portId: string): NumberParamSpec | undefined {
    const port = this.getPorts(type)?.inputs.find((p) => p.id === portId);
    if (port?.amount) return port.amount;
    const target = port?.param
      ? this.get(type)?.params.find((p) => p.id === port.param)
      : undefined;
    return target?.kind === 'number' ? modulationAmountSpec(target) : undefined;
  }

  /** Creates a graph node with default params and data. */
  createNode(type: string, position: XY, id = createId(type)): GraphNode {
    const definition = this.get(type);
    if (!definition) throw new Error(`Unknown node type "${type}"`);
    const node: GraphNode = {
      id,
      type,
      position: { x: position.x, y: position.y },
      params: defaultParamValues(definition.params),
    };
    if (definition.defaultData) node.data = definition.defaultData();
    return node;
  }
}

export const ALL_NODE_DEFINITIONS: readonly NodeDefinition[] = [
  keyboardNode,
  chordNode,
  arpNode,
  voicesNode,
  outputNode,
  operatorNode,
  noiseNode,
  envelopeNode,
  lfoNode,
  gainNode,
  mixerNode,
  filterNode,
  delayNode,
  reverbNode,
  distortionNode,
  constantNode,
  mathNode,
  scopeNode,
  commentNode,
];

export const nodeRegistry = new NodeRegistry(ALL_NODE_DEFINITIONS);
