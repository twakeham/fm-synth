# FM Synth

A browser-based, node-graph FM synthesiser with an Obsidian-inspired dark UI.

- Design: [docs/DESIGN.md](docs/DESIGN.md)
- Plan and progress: [docs/IMPLEMENTATION_PLAN.md](docs/IMPLEMENTATION_PLAN.md)

## Getting started

Requires Node 20+ and pnpm.

```sh
pnpm install
pnpm exec playwright install chromium   # for DSP and e2e tests
pnpm dev
```

## Scripts

| Script                        | Purpose                                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------------------- |
| `pnpm dev`                    | Vite dev server                                                                             |
| `pnpm build` / `pnpm preview` | Typecheck and production build, then serve it on port 4173                                  |
| `pnpm lint` / `pnpm format`   | ESLint and Prettier                                                                         |
| `pnpm typecheck`              | `tsc -b` (TypeScript 7 native compiler)                                                     |
| `pnpm test`                   | Unit and component tests (Vitest + jsdom)                                                   |
| `pnpm test:dsp`               | DSP tests in real Chromium via `OfflineAudioContext` (`*.dsp.test.ts`)                      |
| `pnpm test:e2e`               | Playwright e2e tests against the production build                                           |
| `pnpm test:related [files]`   | Only tests related to the given files (defaults to git changes), including mapped e2e specs |
| `pnpm test:all`               | Every test                                                                                  |
| `pnpm bench`                  | Render-speed benchmarks in headless Chromium, checked against budgets (DESIGN §6.5)         |
