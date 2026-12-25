import { expect, it } from 'vitest';
import type { Graph } from '@/model/types';
import { manyNodes, sixOpPatch } from '@/test/audio/benchPatches';
import { renderSpeed } from '@/test/audio/graphs';

/*
 * `pnpm bench`: render-speed benchmarks in headless Chromium, in "× realtime"
 * (how many seconds of audio render per second; 1 = a whole core). Budgets
 * sit at ~60% of quiet dev-machine results (DESIGN §6.5), so desktop noise
 * doesn't trip them but real regressions do; missing one fails the run. Run it
 * on an otherwise idle machine.
 */

interface Case {
  name: string;
  graph: () => Graph;
  notes: number;
  budget: number;
}

const RUNS = 5;
const fixed = { mode: 'fixed', frequency: 300 };
const CASES: Case[] = [
  { name: '100 × Operator', graph: () => manyNodes('operator', 100, fixed), notes: 0, budget: 1.5 },
  { name: '100 × Envelope', graph: () => manyNodes('envelope', 100), notes: 0, budget: 2 },
  { name: '100 × LFO', graph: () => manyNodes('lfo', 100), notes: 0, budget: 2.5 },
  { name: '100 × Filter', graph: () => manyNodes('filter', 100), notes: 0, budget: 3 },
  { name: '100 × Math', graph: () => manyNodes('math', 100), notes: 0, budget: 2.5 },
  { name: '6-op × 8 voices + FX, idle', graph: () => sixOpPatch(), notes: 0, budget: 8 },
  { name: '6-op × 8 voices + FX, 1 note', graph: () => sixOpPatch(), notes: 1, budget: 3.5 },
  { name: '6-op × 8 voices + FX, 4 notes', graph: () => sixOpPatch(), notes: 4, budget: 1.5 },
  { name: '6-op × 8 voices + FX, 8 notes', graph: () => sixOpPatch(), notes: 8, budget: 1 },
  {
    name: '6-op × 8 voices, 8 notes, no FX',
    graph: () => sixOpPatch({ effects: false }),
    notes: 8,
    budget: 1.3,
  },
];

it('meets the render-speed budgets', async () => {
  const rows: string[] = [];
  const missed: string[] = [];
  // Warm-up: the first renders after launch are slow (browser and JIT start-up).
  await renderSpeed(sixOpPatch(), 8, 1);
  for (const { name, graph, notes, budget } of CASES) {
    let best = 0;
    for (let run = 0; run < RUNS; run++) best = Math.max(best, await renderSpeed(graph(), notes));
    const ok = best >= budget;
    if (!ok) missed.push(name);
    rows.push(
      `${ok ? '✓' : '✗'} ${name.padEnd(34)} ${best.toFixed(2).padStart(7)}× realtime` +
        `  (${((100 / best) | 0).toString().padStart(3)}% of a core, budget ≥ ${budget}×)`,
    );
  }
  console.log(`\nRender speed (best of ${RUNS}, 2 s renders)\n${rows.join('\n')}\n`);
  expect(missed).toEqual([]);
}, 600_000);
