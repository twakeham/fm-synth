import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { getPatchStore } from '@/state/patchStores';
import { createInitialWorkspace, useWorkspaceStore } from '@/state/workspaceStore';
import { PatchLibrary } from './library';
import { captureSession, restoreSession } from './session';

let library: PatchLibrary;
let n = 0;

beforeEach(() => {
  library = new PatchLibrary(`session-test-${n++}`);
  useWorkspaceStore.setState(createInitialWorkspace());
});
afterEach(() => library.close());

const names = () =>
  useWorkspaceStore.getState().tabs.map((t) => getPatchStore(t.id).getState().doc.name);

describe('session restore', () => {
  it('reopens the tabs, their unsaved edits, save state and the active tab', async () => {
    const first = useWorkspaceStore.getState().activeTabId!;
    const second = useWorkspaceStore.getState().newTab();
    getPatchStore(first).getState().rename('Bell');
    getPatchStore(first).getState().markSaved(getPatchStore(first).getState().doc);
    getPatchStore(second).getState().addNode('operator', { x: 0, y: 0 });
    useWorkspaceStore.getState().activateTab(first);
    await library.setSession('workspace', captureSession());

    useWorkspaceStore.setState(createInitialWorkspace());
    expect(await restoreSession(library)).toBe(true);

    expect(names()).toEqual(['Bell', 'Untitled patch 2']);
    expect(useWorkspaceStore.getState().activeTabId).toBe(first);
    expect(getPatchStore(first).getState().inLibrary).toBe(true);
    const restored = getPatchStore(second).getState();
    expect(restored.doc.graph.nodes.map((node) => node.type)).toEqual(['output', 'operator']);
    expect(restored.inLibrary).toBe(false);
    expect(restored.baseline).not.toBe(getPatchStore(first).getState().baseline);
  });

  it('keeps the default workspace when there is no session', async () => {
    const before = useWorkspaceStore.getState().tabs;
    expect(await restoreSession(library)).toBe(false);
    expect(useWorkspaceStore.getState().tabs).toBe(before);
  });

  it('skips damaged tabs', async () => {
    const session = captureSession();
    session.tabs.push({ ...session.tabs[0]!, id: 'broken', doc: { nope: true } as never });
    await library.setSession('workspace', session);
    await restoreSession(library);
    expect(useWorkspaceStore.getState().tabs.map((t) => t.id)).toEqual([session.tabs[0]!.id]);
  });
});
