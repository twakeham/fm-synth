import type { Locator, Page } from '@playwright/test';
import { expect } from '../fixtures';

interface GraphLike {
  nodes: {
    id: string;
    type: string;
    position: { x: number; y: number };
    params: Record<string, unknown>;
    data?: Record<string, unknown>;
  }[];
  edges: {
    id: string;
    source: { node: string; port: string };
    target: { node: string; port: string };
    amount?: number;
  }[];
}

declare global {
  interface Window {
    __fmTest?: {
      getGraph: () => GraphLike | null;
      getLevel: () => { rmsDb: number; peakDb: number } | null;
      getPeakFrequency: () => number | null;
      getSpectrum: () => number[] | null;
      getAudioState: () => { status: string; sampleRate: number | null };
      getEngineStats: () => { syncs: number; ops: number; lastOps: string[] };
      getEngineSnapshot: () => { nodes: string[]; edges: string[] };
      noteOn: (note: number, velocity?: number) => void;
      noteOff: (note: number) => void;
      getActiveNotes: () => number[];
      getVoices: () => { active: number; total: number };
    };
  }
}

/** Opens the app in test mode and waits for the default patch to render. */
export async function openEditor(page: Page): Promise<void> {
  await page.goto('/?test');
  await expect(page.locator('.react-flow__node')).toHaveCount(1);
}

export async function getGraph(page: Page): Promise<GraphLike> {
  const graph = await page.evaluate(() => window.__fmTest?.getGraph() ?? null);
  if (!graph) throw new Error('No active patch graph');
  return graph;
}

export async function nodeIds(page: Page, type: string): Promise<string[]> {
  return (await getGraph(page)).nodes.filter((n) => n.type === type).map((n) => n.id);
}

export async function nodeId(page: Page, type: string): Promise<string> {
  const [id] = await nodeIds(page, type);
  if (!id) throw new Error(`No ${type} node in graph`);
  return id;
}

export async function nodePosition(page: Page, id: string): Promise<{ x: number; y: number }> {
  const node = (await getGraph(page)).nodes.find((n) => n.id === id);
  if (!node) throw new Error(`Node ${id} not found`);
  return node.position;
}

export function nodeEl(page: Page, id: string): Locator {
  return page.locator(`.react-flow__node[data-id="${id}"]`);
}

export function handle(page: Page, id: string, port: string, kind: 'source' | 'target'): Locator {
  return nodeEl(page, id).locator(`.react-flow__handle.${kind}[data-handleid="${port}"]`);
}

/** Adds a node by clicking its palette entry and returns the new node's id. */
export async function addNode(page: Page, type: string): Promise<string> {
  const before = new Set(await nodeIds(page, type));
  await page.getByTestId(`palette-item-${type}`).click();
  await expect.poll(async () => (await nodeIds(page, type)).length).toBe(before.size + 1);
  const id = (await nodeIds(page, type)).find((i) => !before.has(i))!;
  await expect(nodeEl(page, id)).toBeVisible();
  await waitForStableBox(nodeEl(page, id));
  return id;
}

/** Waits until an element stops moving (e.g. after the canvas pans to reveal a new node). */
export async function waitForStableBox(locator: Locator): Promise<void> {
  let last = '';
  await expect
    .poll(
      async () => {
        const box = JSON.stringify(await locator.boundingBox());
        const stable = box === last;
        last = box;
        return stable;
      },
      { intervals: [50, 50, 100] },
    )
    .toBe(true);
}

async function center(locator: Locator): Promise<{ x: number; y: number }> {
  const box = await locator.boundingBox();
  if (!box) throw new Error('Element not visible');
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Drags a wire between two handles. With `release: false` the mouse stays down. */
export async function dragWire(
  page: Page,
  from: Locator,
  to: Locator,
  { release = true } = {},
): Promise<void> {
  const a = await center(from);
  const b = await center(to);
  await page.mouse.move(a.x, a.y);
  await page.mouse.down();
  await page.mouse.move(b.x, b.y, { steps: 12 });
  if (release) await page.mouse.up();
}

/** Drags a node by its header by (dx, dy) screen pixels. */
export async function dragNode(page: Page, id: string, dx: number, dy: number): Promise<void> {
  const header = nodeEl(page, id).locator('.synth-node-header');
  const start = await center(header);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(start.x + dx, start.y + dy, { steps: 8 });
  await page.mouse.up();
}
