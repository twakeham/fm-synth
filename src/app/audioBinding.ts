import { audioEngine, type AudioEngine } from '@/audio/engine';
import { scopePreview, type ScopePreview } from '@/audio/preview';
import { setLiveAnalyserLookup, setPreviewLookup } from '@/audio/probes';
import { noteBus } from '@/input/noteBus';
import type { Graph } from '@/model/types';
import { useEngineStore } from '@/state/engineStore';
import { getActivePatchStore } from '@/state/patchStores';
import { useWorkspaceStore } from '@/state/workspaceStore';

/**
 * Connects the audio engine to the app: mirrors engine state into
 * `useEngineStore`, feeds it (and the offline scope preview) the active tab's
 * graph, and starts audio on the first user gesture (browsers require one).
 * Returns a cleanup function.
 */
export function bindAudio(
  engine: AudioEngine = audioEngine,
  preview: ScopePreview = scopePreview,
): () => void {
  const isRunning = () => engine.getState().status === 'running';
  useEngineStore.setState(engine.getState());
  preview.setEnabled(!isRunning());
  const offState = engine.subscribe((state) => {
    useEngineStore.setState(state);
    preview.setEnabled(state.status !== 'running');
  });
  // Scopes read live analysers while audio runs, otherwise the offline preview.
  setLiveAnalyserLookup((nodeId) => (isRunning() ? engine.getNodeAnalysers(nodeId) : null));
  setPreviewLookup((nodeId) => preview.get(nodeId));
  const offNotes = noteBus.subscribe((event) => engine.handleNote(event));

  const setGraph = (graph: Graph | null) => {
    engine.setGraph(graph);
    preview.setGraph(graph);
  };

  let offPatch = () => {};
  const attachActivePatch = () => {
    offPatch();
    const store = getActivePatchStore();
    setGraph(store?.getState().doc.graph ?? null);
    offPatch = store
      ? store.subscribe((next, prev) => {
          if (next.doc.graph !== prev.doc.graph) setGraph(next.doc.graph);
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
    offNotes();
    removeGestureListeners();
    setLiveAnalyserLookup(() => null);
    setPreviewLookup(() => null);
  };
}
