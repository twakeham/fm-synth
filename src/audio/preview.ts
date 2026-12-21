import type { Graph } from '@/model/types';
import { nodeRegistry, type NodeRegistry } from '@/nodes/registry';
import type { ScopeCapture } from './probes';
import { AudioGraphRuntime } from './runtime';
import { loadWorklets } from './worklets';

export const PREVIEW_SAMPLE_RATE = 48000;
/** Longer than the scope analysers' fftSize so their buffers are full when rendering ends. */
export const PREVIEW_LENGTH = 12288;
const DEBOUNCE_MS = 16;

const isSupported = () => typeof OfflineAudioContext !== 'undefined';

/**
 * Renders the patch offline to give scopes a static picture of their inputs
 * while live audio isn't running. Re-renders (debounced, never overlapping)
 * whenever the graph changes.
 */
export class ScopePreview {
  private readonly registry: NodeRegistry;
  private readonly listeners = new Set<() => void>();
  private graph: Graph | null = null;
  private enabled = true;
  private captures = new Map<string, ScopeCapture>();
  private timer: ReturnType<typeof setTimeout> | null = null;
  private rendering = false;
  private rerender = false;
  private renders = 0;

  constructor(registry: NodeRegistry = nodeRegistry) {
    this.registry = registry;
  }

  get renderCount(): number {
    return this.renders;
  }

  setGraph(graph: Graph | null): void {
    this.graph = graph;
    this.schedule();
  }

  /** Disabled while live audio runs; re-renders on re-enable so the picture is current. */
  setEnabled(enabled: boolean): void {
    if (this.enabled === enabled) return;
    this.enabled = enabled;
    this.schedule();
  }

  get(nodeId: string): ScopeCapture | null {
    return this.captures.get(nodeId) ?? null;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Renders the current graph immediately and updates the captures. */
  async render(): Promise<void> {
    const graph = this.graph;
    if (!graph || !isSupported()) {
      this.publish(new Map());
      return;
    }

    const ctx = new OfflineAudioContext({
      numberOfChannels: 1,
      length: PREVIEW_LENGTH,
      sampleRate: PREVIEW_SAMPLE_RATE,
    });
    await loadWorklets(ctx, this.registry);
    const runtime = new AudioGraphRuntime(ctx, ctx.destination, {
      registry: this.registry,
      fadeTime: 0,
    });
    runtime.update(graph);
    const taps = runtime.nodeIds.flatMap((id) => {
      const analysers = runtime.getHandle(id)?.analysers;
      return analysers?.length ? [{ id, analysers }] : [];
    });
    if (!taps.length) {
      this.publish(new Map());
      return;
    }

    await ctx.startRendering();
    const captures = new Map<string, ScopeCapture>();
    for (const { id, analysers } of taps) {
      captures.set(id, {
        sampleRate: ctx.sampleRate,
        timeDomain: analysers.map((a) => {
          const data = new Float32Array(a.fftSize);
          a.getFloatTimeDomainData(data);
          return data;
        }),
        spectrum: analysers.map((a) => {
          // No smoothing: a single read would otherwise be scaled towards silence.
          a.smoothingTimeConstant = 0;
          const data = new Float32Array(a.frequencyBinCount);
          a.getFloatFrequencyData(data);
          return data;
        }),
      });
    }
    this.renders++;
    this.publish(captures);
  }

  private publish(captures: Map<string, ScopeCapture>): void {
    this.captures = captures;
    for (const listener of this.listeners) listener();
  }

  private schedule(): void {
    if (!this.enabled || this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.flush();
    }, DEBOUNCE_MS);
  }

  private async flush(): Promise<void> {
    if (this.rendering) {
      this.rerender = true;
      return;
    }
    this.rendering = true;
    try {
      await this.render();
    } catch {
      // A failed preview just leaves the previous picture in place.
    } finally {
      this.rendering = false;
    }
    if (this.rerender) {
      this.rerender = false;
      this.schedule();
    }
  }
}

export const scopePreview = new ScopePreview();
