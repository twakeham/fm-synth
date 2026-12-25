import type { NoteEvent } from '@/input/notes';
import type { Graph } from '@/model/types';
import { nodeRegistry, type NodeRegistry } from '@/nodes/registry';
import { levelOf, peakFrequency, type Level } from './analysis';
import type { PatchOp } from './diff';
import { OverloadMonitor } from './overload';
import { AudioGraphRuntime } from './runtime';
import type { VoiceStats } from './voicePool';
import { loadWorklets } from './worklets';

export type AudioStatus = 'off' | 'running' | 'suspended' | 'unsupported' | 'error';

export interface EngineState {
  status: AudioStatus;
  sampleRate: number | null;
  error: string | null;
  voices: VoiceStats;
  /** The audio thread can't keep up: audio is falling behind real time (glitching). */
  overloaded: boolean;
}

export const ANALYSER_FFT_SIZE = 8192;
/**
 * Scheduler period: note generators (Arpeggiator) top up their look-ahead and
 * released voices are checked for silence so they can be reused.
 */
const SCHEDULER_MS = 25;
/** Chord window: how long after a key press note generators wait for other keys of a chord. */
const NOTE_BATCH_MS = 10;

export interface AudioEngineOptions {
  registry?: NodeRegistry;
  createContext?: () => AudioContext;
  /** Defers graph syncs; defaults to the next animation frame so bursts of edits batch. */
  schedule?: (callback: () => void) => void;
}

/** Counters for verifying hot-patching behaviour (exposed to e2e tests). */
export interface EngineStats {
  syncs: number;
  ops: number;
  lastOps: PatchOp['op'][];
}

export interface EngineSnapshot {
  nodes: string[];
  edges: string[];
}

const isSupported = () => typeof AudioContext !== 'undefined';

export const NO_VOICES: VoiceStats = { active: 0, total: 0 };

const nextFrame = (callback: () => void) => {
  if (typeof requestAnimationFrame === 'function') requestAnimationFrame(() => callback());
  else setTimeout(callback, 0);
};

/**
 * Owns the AudioContext lifecycle and hot-patches an AudioGraphRuntime from
 * the active patch graph, at most once per animation frame.
 * Signal chain: Output node → master bus → analyser → speakers.
 */
export class AudioEngine {
  private context: AudioContext | null = null;
  private ready: Promise<void> | null = null;
  private scheduler: ReturnType<typeof setInterval> | null = null;
  private noteBatch: ReturnType<typeof setTimeout> | null = null;
  private runtime: AudioGraphRuntime | null = null;
  private analyser: AnalyserNode | null = null;
  private graph: Graph | null = null;
  private syncScheduled = false;
  private state: EngineState;
  private stats: EngineStats = { syncs: 0, ops: 0, lastOps: [] };
  private readonly listeners = new Set<(state: EngineState) => void>();
  private overload = new OverloadMonitor();
  private readonly registry: NodeRegistry;
  private readonly createContext: () => AudioContext;
  private readonly schedule: (callback: () => void) => void;

  constructor(options: AudioEngineOptions = {}) {
    this.registry = options.registry ?? nodeRegistry;
    this.createContext =
      options.createContext ?? (() => new AudioContext({ latencyHint: 'interactive' }));
    this.schedule = options.schedule ?? nextFrame;
    this.state = {
      status: isSupported() ? 'off' : 'unsupported',
      sampleRate: null,
      error: null,
      voices: NO_VOICES,
      overloaded: false,
    };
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
      this.ready ??= this.createGraph();
      await this.ready;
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
    this.requestSync();
  }

  getStats(): EngineStats {
    return this.stats;
  }

  /** Ids of the nodes and edges currently live in the audio graph. */
  getSnapshot(): EngineSnapshot {
    return { nodes: this.runtime?.nodeIds ?? [], edges: this.runtime?.edgeIds ?? [] };
  }

  /** The per-channel analyser taps of a live node (e.g. a Scope), if it has any. */
  getNodeAnalysers(nodeId: string): readonly AnalyserNode[] | null {
    return this.runtime?.getHandle(nodeId)?.analysers ?? null;
  }

  /**
   * Plays a note event through the live graph (ignored until audio has
   * started). Note generators (the Arpeggiator) are ticked shortly after, so
   * keys of a chord pressed within a few ms of each other start together.
   */
  handleNote(event: NoteEvent): void {
    if (!this.runtime) return;
    this.runtime.dispatchNote(event);
    if (this.noteBatch) return;
    this.noteBatch = setTimeout(() => {
      this.noteBatch = null;
      this.runtime?.tickNotes();
    }, NOTE_BATCH_MS);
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
    if (this.scheduler) clearInterval(this.scheduler);
    if (this.noteBatch) clearTimeout(this.noteBatch);
    this.scheduler = null;
    this.noteBatch = null;
    this.runtime?.clear();
    await this.context?.close();
    this.context = null;
    this.ready = null;
    this.runtime = null;
    this.analyser = null;
    this.overload = new OverloadMonitor();
    this.setState({
      status: isSupported() ? 'off' : 'unsupported',
      sampleRate: null,
      voices: NO_VOICES,
      overloaded: false,
    });
  }

  private async createGraph(): Promise<void> {
    const ctx = this.createContext();
    this.context = ctx;
    await loadWorklets(ctx, this.registry);
    const masterBus = new GainNode(ctx);
    const analyser = new AnalyserNode(ctx, {
      fftSize: ANALYSER_FFT_SIZE,
      smoothingTimeConstant: 0,
    });
    masterBus.connect(analyser).connect(ctx.destination);
    ctx.addEventListener('statechange', () => this.updateStatus());
    this.analyser = analyser;
    this.runtime = new AudioGraphRuntime(ctx, masterBus, {
      registry: this.registry,
      onVoicesChange: (voices) => this.setState({ voices }),
    });
    this.scheduler = setInterval(() => {
      this.runtime?.tickNotes();
      this.runtime?.collectIdleVoices();
      if (this.overload.sample(ctx.currentTime, performance.now(), ctx.state === 'running')) {
        this.setState({ overloaded: this.overload.overloaded });
      }
    }, SCHEDULER_MS);
    this.sync();
  }

  private requestSync(): void {
    if (!this.runtime || this.syncScheduled) return;
    this.syncScheduled = true;
    this.schedule(() => {
      this.syncScheduled = false;
      this.sync();
    });
  }

  private sync(): void {
    if (!this.runtime) return;
    const ops = this.runtime.update(this.graph ?? { nodes: [], edges: [] });
    this.stats = {
      syncs: this.stats.syncs + 1,
      ops: this.stats.ops + ops.length,
      lastOps: ops.length ? ops.map((o) => o.op) : this.stats.lastOps,
    };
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
