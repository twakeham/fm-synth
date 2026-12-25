// `pnpm bench`: runs the render-speed benchmarks (src/**/*.bench.ts) in
// headless Chromium. The `bench` vitest project only exists when FM_BENCH is
// set, so `vitest run` and the normal suites never include it.
import { spawnSync } from 'node:child_process';

const result = spawnSync(
  'pnpm',
  ['exec', 'vitest', 'run', '--project', 'bench', '--silent=false'],
  {
    stdio: 'inherit',
    shell: true,
    env: { ...process.env, FM_BENCH: '1' },
  },
);
process.exit(result.status ?? 1);
