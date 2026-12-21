#!/usr/bin/env node
/**
 * Runs only the tests relevant to a set of changed files.
 *
 *   pnpm test:related                 # files changed vs HEAD (incl. untracked)
 *   pnpm test:related src/foo.ts ...  # explicit files
 *   pnpm test:related --no-e2e        # skip Playwright
 *
 * Vitest's `related` mode selects unit/component/DSP tests via the import graph;
 * e2e specs are selected via e2e/map.json path-prefix mappings.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { relative, resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const args = process.argv.slice(2);
const skipE2e = args.includes('--no-e2e');
const explicit = args.filter((a) => !a.startsWith('--'));

const toPosix = (p) => relative(root, resolve(root, p)).split('\\').join('/');

function changedFiles() {
  const result = spawnSync('git', ['status', '--porcelain=v1', '-uall'], {
    cwd: root,
    encoding: 'utf8',
  });
  if (result.status !== 0) throw new Error(result.stderr);
  return result.stdout
    .split('\n')
    .filter(Boolean)
    .map((line) => line.slice(3).split(' -> ').at(-1).replace(/^"|"$/g, ''));
}

function run(command, commandArgs) {
  console.log(`\n> ${command} ${commandArgs.join(' ')}\n`);
  const result = spawnSync(command, commandArgs, { cwd: root, stdio: 'inherit', shell: true });
  return result.status ?? 1;
}

const files = (explicit.length ? explicit : changedFiles()).map(toPosix);
if (files.length === 0) {
  console.log('No changed files; nothing to test.');
  process.exit(0);
}
console.log(`Changed files:\n  ${files.join('\n  ')}`);

let exitCode = 0;

const vitestFiles = files.filter(
  (f) => /\.(ts|tsx|css|json)$/.test(f) && existsSync(resolve(root, f)),
);
if (vitestFiles.length) {
  exitCode ||= run('pnpm', [
    'exec',
    'vitest',
    'related',
    '--run',
    '--passWithNoTests',
    ...vitestFiles,
  ]);
}

if (!skipE2e) {
  const map = JSON.parse(readFileSync(resolve(root, 'e2e/map.json'), 'utf8'));
  delete map.$comment;
  const specs = new Set();
  let all = false;
  for (const file of files) {
    if (/^e2e\/.*\.spec\.ts$/.test(file) && existsSync(resolve(root, file))) specs.add(file);
    for (const [prefix, targets] of Object.entries(map)) {
      if (file === prefix || (prefix.endsWith('/') && file.startsWith(prefix))) {
        if (targets.includes('*')) all = true;
        targets.forEach((t) => t !== '*' && specs.add(t));
      }
    }
  }
  if (all) {
    exitCode ||= run('pnpm', ['exec', 'playwright', 'test']);
  } else if (specs.size) {
    exitCode ||= run('pnpm', ['exec', 'playwright', 'test', ...specs]);
  } else {
    console.log('\nNo e2e specs mapped to the changed files.');
  }
}

process.exit(exitCode);
