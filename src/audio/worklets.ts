import { nodeRegistry, type NodeRegistry } from '@/nodes/registry';

const loaded = new WeakMap<BaseAudioContext, Promise<void>>();

/**
 * Loads every AudioWorklet module declared by registered node definitions
 * into `ctx`, once per context. Must resolve before building nodes that use
 * worklets. Contexts without AudioWorklet support resolve immediately.
 */
export function loadWorklets(
  ctx: BaseAudioContext,
  registry: NodeRegistry = nodeRegistry,
): Promise<void> {
  let promise = loaded.get(ctx);
  if (!promise) {
    const urls = [...new Set(registry.list().flatMap((d) => d.worklets ?? []))];
    promise =
      'audioWorklet' in ctx && ctx.audioWorklet
        ? Promise.all(urls.map((url) => ctx.audioWorklet.addModule(url))).then(() => {})
        : Promise.resolve();
    loaded.set(ctx, promise);
  }
  return promise;
}
