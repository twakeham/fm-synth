import { playwright } from '@vitest/browser-playwright';
import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.ts';

const browser = {
  enabled: true,
  headless: true,
  provider: playwright(),
  instances: [{ browser: 'chromium' as const }],
};

export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      projects: [
        {
          extends: true,
          test: {
            name: 'unit',
            environment: 'jsdom',
            include: ['src/**/*.test.{ts,tsx}'],
            exclude: ['src/**/*.dsp.test.ts'],
            setupFiles: ['src/test/setup.ts'],
            restoreMocks: true,
          },
        },
        {
          // Real-browser DSP tests rendering audio through OfflineAudioContext.
          extends: true,
          // Pre-bundle deps imported via the node registry to avoid mid-run reloads.
          optimizeDeps: { include: ['lucide-react'] },
          test: {
            name: 'dsp',
            include: ['src/**/*.dsp.test.ts'],
            browser,
          },
        },
        // Render-speed benchmarks: only via `pnpm bench` (scripts/bench.mjs sets FM_BENCH).
        ...(process.env['FM_BENCH']
          ? [
              {
                extends: true,
                optimizeDeps: { include: ['lucide-react'] },
                test: { name: 'bench', include: ['src/**/*.bench.ts'], browser },
              },
            ]
          : []),
      ],
      coverage: {
        provider: 'v8',
        include: ['src/**/*.{ts,tsx}'],
        exclude: ['src/**/*.test.{ts,tsx}', 'src/test/**', 'src/main.tsx'],
        reporter: ['text-summary', 'html'],
      },
    },
  }),
);
