import { describe, expect, it } from 'vitest';
import { fuzzyFilter, fuzzyMatch } from './fuzzy';

describe('fuzzyMatch', () => {
  it('matches subsequences case-insensitively and reports indices', () => {
    expect(fuzzyMatch('tls', 'Toggle left sidebar')?.indices).toEqual([0, 7, 12]);
    expect(fuzzyMatch('TOGGLE', 'toggle')).not.toBeNull();
  });

  it('returns null when the query is not a subsequence', () => {
    expect(fuzzyMatch('xyz', 'Toggle left sidebar')).toBeNull();
    expect(fuzzyMatch('rl', 'Toggle left')).toBeNull();
  });

  it('treats an empty or whitespace query as matching everything', () => {
    expect(fuzzyMatch('', 'anything')).toEqual({ score: 0, indices: [] });
    expect(fuzzyMatch('   ', 'anything')).toEqual({ score: 0, indices: [] });
  });

  it('ignores spaces inside the query', () => {
    expect(fuzzyMatch('toggle right', 'Toggle right sidebar')).not.toBeNull();
  });

  it('prefers word starts but falls back when that would break the match', () => {
    // "ab" exists only as the contiguous "ab"; jumping to the word-start "a" would fail.
    expect(fuzzyMatch('ab', 'xab-a')?.indices).toEqual([1, 2]);
    // The word-start "s" of "sidebar" is preferred over the "s" in "close".
    expect(fuzzyMatch('cs', 'close sidebar')?.indices).toEqual([0, 6]);
  });

  it('scores word-start and consecutive matches above scattered ones', () => {
    const wordStart = fuzzyMatch('rs', 'Toggle right sidebar')!;
    const scattered = fuzzyMatch('rs', 'Reset layout presets')!;
    expect(wordStart.score).toBeGreaterThan(scattered.score);
  });
});

describe('fuzzyFilter', () => {
  const names = ['Toggle right sidebar', 'Toggle left sidebar', 'Reset layout', 'New tab'];

  it('returns all items alphabetically for an empty query', () => {
    expect(fuzzyFilter('', names, (n) => n).map((r) => r.item)).toEqual([
      'New tab',
      'Reset layout',
      'Toggle left sidebar',
      'Toggle right sidebar',
    ]);
  });

  it('filters out non-matches and ranks the best match first', () => {
    const results = fuzzyFilter('left', names, (n) => n).map((r) => r.item);
    expect(results[0]).toBe('Toggle left sidebar');
    expect(results).not.toContain('New tab');
  });
});
