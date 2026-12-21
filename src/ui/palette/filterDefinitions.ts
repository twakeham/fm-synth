import { fuzzyMatch } from '@/commands/fuzzy';
import type { NodeDefinition } from '@/nodes/types';

const LABEL_BONUS = 5;

/** Best fuzzy score across a definition's label (preferred) and keywords. */
export function scoreDefinition(query: string, definition: NodeDefinition): number | null {
  const label = fuzzyMatch(query, definition.label);
  let best = label ? label.score + LABEL_BONUS : null;
  for (const keyword of definition.keywords ?? []) {
    const match = fuzzyMatch(query, keyword);
    if (match && (best === null || match.score > best)) best = match.score;
  }
  return best;
}

export function filterDefinitions(
  query: string,
  definitions: readonly NodeDefinition[],
): NodeDefinition[] {
  return definitions
    .map((d) => ({ d, score: scoreDefinition(query, d) }))
    .filter((r): r is { d: NodeDefinition; score: number } => r.score !== null)
    .sort((a, b) => b.score - a.score || a.d.label.localeCompare(b.d.label))
    .map((r) => r.d);
}
