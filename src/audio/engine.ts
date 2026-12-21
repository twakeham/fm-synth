import type { Graph } from '@/model/types';
import { nodeRegistry, type NodeRegistry } from '@/nodes/registry';
import { levelOf, peakFrequency, type Level } from './analysis';
import { AudioGraphRuntime } from './runtime';

export type AudioStatus = 'off' | 'running' | 'suspended' | 'unsupported' | 'error';

export interface EngineState {
  status: AudioStatus;
  sampleRate: number | null;
  error: string | null;
}

export const ANALYSER_FFT_SIZE = 8192;

export interface AudioEngineOptions {
  registry?: NodeRegistry;
  createContext?: () => AudioContext;
}

const isSupported = () => typeof AudioContext !== 'undefined';

/**
 * Owns the AudioContext lifecycle and drives an AudioGraphRuntime from the
 * active patch graph. Signal chain: Output node → master bus → analyser → speakers.
 */
export class AudioEngine {
  private context: AudioContext | null = null;
  private runtime: AudioGraphRuntime | null = null;
  private analyser: AnalyserNode | null = null;
  private graph: Graph | null = null;
  private state: EngineState;
  private readonly listeners = new Set<(state: EngineState) => void>();
  private readonly registry: NodeRegistry;
  private readonly createContext: () => AudioContext;

  constructor(options: AudioEngineOptions = {}) {
    this.registry = options.registry ?? nodeRegistry;
    this.createContext =
      options.createContext ?? (() => new AudioContext({ latencyHint: 'interactive' }));
    this.state = { status: isSupported() ? 'off' : 'unsupported', sampleRate: null, error: null };
  }

  getState(): EngineState {
    return this.state;
  }

  subscribe(listener: (state: EngineState) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Creates the AudioContext on first call (needs a user gesture) and resumes it. */
  async start(): Promise<void> {
    if (this.state.status === 'unsupported') return;
    try {
      if (!this.context) this.createGraph();
      await this.context!.resume();
      this.updateStatus();
    } catch (error) {
      this.setState({
        status: 'error',
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }

  async suspend(): Promise<void> {
    if (!this.context) return;
    await this.context.suspend();
    this.updateStatus();
  }

  async toggle(): Promise<void> {
    if (this.state.status === 'running') await this.suspend();
    else await this.start();
  }

  setGraph(graph: Graph | null): void {
    this.graph = graph;
    this.sync();
  }

  getAnalyser(): AnalyserNode | null {
    return this.analyser;
  }

  measureLevel(): Level | null {
    if (!this.analyser) return null;
    const samples = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(samples);
    return levelOf(samples);
  }

  getSpectrum(): Float32Array | null {
    if (!this.analyser) return null;
    const spectrum = new Float32Array(this.analyser.frequencyBinCount);
    this.analyser.getFloatFrequencyData(spectrum);
    return spectrum;
  }

  measurePeakFrequency(): number | null {
    const spectrum = this.getSpectrum();
    return spectrum && this.context ? peakFrequency(spectrum, this.context.sampleRate) : null;
  }

  async dispose(): Promise<void> {
    this.runtime?.clear();
    await this.context?.close();
    this.context = null;
    this.runtime = null;
    this.analyser = null;
    this.setState({ status: isSupported() ? 'off' : 'unsupported', sampleRate: null });
  }

  private createGraph(): void {
    const ctx = this.createContext();
    const masterBus = new GainNode(ctx);
    const analyser = new AnalyserNode(ctx, {
      fftSize: ANALYSER_FFT_SIZE,
      smoothingTimeConstant: 0,
    });
    masterBus.connect(analyser).connect(ctx.destination);
    ctx.addEventListener('statechange', () => this.updateStatus());
    this.context = ctx;
    this.analyser = analyser;
    this.runtime = new AudioGraphRuntime(ctx, masterBus, this.registry);
    this.sync();
  }

  private sync(): void {
    this.runtime?.rebuild(this.graph ?? { nodes: [], edges: [] });
  }

  private updateStatus(): void {
    const state = this.context?.state;
    const status: AudioStatus =
      state === 'running' ? 'running' : state === 'closed' || !state ? 'off' : 'suspended';
    this.setState({ status, sampleRate: this.context?.sampleRate ?? null, error: null });
  }

  private setState(patch: Partial<EngineState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener(this.state);
  }
}

export const audioEngine = new AudioEngine();
