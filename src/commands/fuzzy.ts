export interface FuzzyMatch {
  score: number;
  /** Indices in the target text of each matched query character. */
  indices: number[];
}

const BOUNDARY_CHARS = new Set([' ', '-', '_', ':', '/', '.']);

function isWordStart(text: string, index: number): boolean {
  if (index === 0) return true;
  const prev = text.charAt(index - 1);
  const curr = text.charAt(index);
  return BOUNDARY_CHARS.has(prev) || (prev === prev.toLowerCase() && curr !== curr.toLowerCase());
}

function isSubsequence(chars: readonly string[], text: string, start: number): boolean {
  let pos = start;
  for (const char of chars) {
    const found = text.indexOf(char, pos);
    if (found === -1) return false;
    pos = found + 1;
  }
  return true;
}

/**
 * Case-insensitive subsequence match. Higher scores favour matches at word
 * starts and consecutive runs; returns null when the query isn't a subsequence.
 */
export function fuzzyMatch(query: string, text: string): FuzzyMatch | null {
  const q = query.trim().toLowerCase();
  if (q.length === 0) return { score: 0, indices: [] };

  const lower = text.toLowerCase();
  const indices: number[] = [];
  let score = 0;
  let from = 0;

  const chars = [...q].filter((c) => c !== ' ');
  for (let ci = 0; ci < chars.length; ci++) {
    const char = chars[ci]!;
    let index = lower.indexOf(char, from);
    if (index === -1) return null;
    const prevIndex = indices.at(-1);
    const isConsecutive = prevIndex !== undefined && index === prevIndex + 1;
    // Prefer a later word-start occurrence, as long as the rest still matches.
    if (!isConsecutive && !isWordStart(text, index)) {
      const rest = chars.slice(ci + 1);
      for (let i = index + 1; i < lower.length; i++) {
        if (lower.charAt(i) === char && isWordStart(text, i) && isSubsequence(rest, lower, i + 1)) {
          index = i;
          break;
        }
      }
    }

    score += 1;
    if (prevIndex !== undefined && index === prevIndex + 1) score += 5;
    if (isWordStart(text, index)) score += 8;
    if (index === 0) score += 4;
    if (prevIndex !== undefined) score -= Math.min(index - prevIndex - 1, 10) * 0.2;

    indices.push(index);
    from = index + 1;
  }

  // Slightly prefer shorter targets so exact-ish matches rank first.
  score -= text.length * 0.01;
  return { score, indices };
}

export interface FuzzyResult<T> {
  item: T;
  match: FuzzyMatch;
}

export function fuzzyFilter<T>(
  query: string,
  items: readonly T[],
  getText: (item: T) => string,
): FuzzyResult<T>[] {
  const results: FuzzyResult<T>[] = [];
  for (const item of items) {
    const match = fuzzyMatch(query, getText(item));
    if (match) results.push({ item, match });
  }
  if (query.trim().length === 0) {
    return results.sort((a, b) => getText(a.item).localeCompare(getText(b.item)));
  }
  return results.sort(
    (a, b) => b.match.score - a.match.score || getText(a.item).localeCompare(getText(b.item)),
  );
}
