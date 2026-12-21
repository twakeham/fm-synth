import { audioEngine, type AudioEngine } from '@/audio/engine';
import { setAnalyserLookup } from '@/audio/probes';
import { useEngineStore } from '@/state/engineStore';
import { getActivePatchStore } from '@/state/patchStores';
import { useWorkspaceStore } from '@/state/workspaceStore';

/**
 * Connects the audio engine to the app: mirrors engine state into
 * `useEngineStore`, feeds it the active tab's graph, and starts audio on the
 * first user gesture (browsers require one). Returns a cleanup function.
 */
export function bindAudio(engine: AudioEngine = audioEngine): () => void {
  useEngineStore.setState(engine.getState());
  const offState = engine.subscribe((state) => useEngineStore.setState(state));
  setAnalyserLookup((nodeId) => engine.getNodeAnalyser(nodeId));

  let offPatch = () => {};
  const attachActivePatch = () => {
    offPatch();
    const store = getActivePatchStore();
    engine.setGraph(store?.getState().doc.graph ?? null);
    offPatch = store
      ? store.subscribe((next, prev) => {
          if (next.doc.graph !== prev.doc.graph) engine.setGraph(next.doc.graph);
        })
      : () => {};
  };
  attachActivePatch();

  let activeTabId = useWorkspaceStore.getState().activeTabId;
  const offWorkspace = useWorkspaceStore.subscribe((state) => {
    if (state.activeTabId === activeTabId) return;
    activeTabId = state.activeTabId;
    attachActivePatch();
  });

  // `click` (not pointerdown) so a click on the banner completes before it unmounts.
  const gestureEvents = ['click', 'keydown'] as const;
  const removeGestureListeners = () =>
    gestureEvents.forEach((type) => window.removeEventListener(type, onFirstGesture, true));
  const onFirstGesture = () => {
    removeGestureListeners();
    if (engine.getState().status === 'off') void engine.start();
  };
  gestureEvents.forEach((type) => window.addEventListener(type, onFirstGesture, true));

  return () => {
    offState();
    offPatch();
    offWorkspace();
    removeGestureListeners();
    setAnalyserLookup(() => null);
  };
}
