import type { Graph } from '@/model/types';
import { getActivePatchStore } from '@/state/patchStores';

/**
 * Hooks for e2e tests, exposed on `window.__fmTest` only in test mode
 * (`?test` in the URL or Vite's `test` mode). Later phases add audio probes.
 */
export interface FmTestApi {
  getGraph: () => Graph | null;
}

declare global {
  interface Window {
    __fmTest?: FmTestApi;
  }
}

export function isTestMode(): boolean {
  return import.meta.env.MODE === 'test' || new URLSearchParams(window.location.search).has('test');
}

export function installTestHooks(): void {
  if (!isTestMode()) return;
  window.__fmTest = {
    getGraph: () => getActivePatchStore()?.getState().doc.graph ?? null,
  };
}
