/*
 * Upgrades for saved patches, one format version at a time. They work on raw
 * JSON (before validation), so they must tolerate anything.
 */

type Json = Record<string, unknown>;

export interface Migration {
  /** The version this migration upgrades from (to `from + 1`). */
  from: number;
  migrate: (doc: Json) => Json;
}

const isRecord = (value: unknown): value is Json =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const ref = (value: unknown) => (isRecord(value) ? value : {});

/** Note processors a v1 Keyboard could have been fed through. */
const V1_NOTE_PROCESSORS = new Set(['chord', 'arp']);

/**
 * v1 → v2: the Keyboard node was both the note input and the per-voice signal
 * source. It is split into Keyboard (note source) → … → Voices. The old node
 * becomes the Voices node (keeping its id, wires and settings), and a new
 * Keyboard is wired to the start of its note chain (Chord → Arp → …).
 */
export function splitKeyboardIntoVoices(doc: Json): Json {
  const graph = doc['graph'];
  if (!isRecord(graph) || !Array.isArray(graph['nodes']) || !Array.isArray(graph['edges'])) {
    return doc;
  }
  const nodes = graph['nodes'].filter(isRecord);
  const edges = graph['edges'].filter(isRecord);
  const old = nodes.find((n) => n['type'] === 'keyboard');
  if (!old || typeof old['id'] !== 'string') return doc;

  const ids = new Set(nodes.map((n) => n['id']));
  const incoming = (node: unknown, port: string) =>
    edges.find((e) => ref(e['target'])['node'] === node && ref(e['target'])['port'] === port);

  // Walk upstream from the old Keyboard's Notes input to the first unfed processor input.
  let head = { node: old['id'], port: 'notes' };
  const seen = new Set<unknown>([old['id']]);
  for (let edge = incoming(head.node, head.port); edge; edge = incoming(head.node, head.port)) {
    const source = nodes.find((n) => n['id'] === ref(edge['source'])['node']);
    if (!source || seen.has(source['id']) || !V1_NOTE_PROCESSORS.has(String(source['type']))) {
      // Already fed by something we don't recognise; leave it alone.
      return withNodes(
        doc,
        graph,
        nodes.map((n) => (n === old ? { ...n, type: 'voices' } : n)),
        edges,
      );
    }
    seen.add(source['id']);
    head = { node: source['id'] as string, port: 'in' };
  }

  let id = `${old['id']}-keys`;
  while (ids.has(id)) id += '-1';
  const at = ref(nodes.find((n) => n['id'] === head.node)?.['position']);
  const keyboard = {
    id,
    type: 'keyboard',
    position: { x: Number(at['x'] ?? 0) - 240, y: Number(at['y'] ?? 0) },
    params: {},
  };
  const wire = {
    id: `${id}-notes`,
    source: { node: id, port: 'notes' },
    target: head,
  };
  return withNodes(
    doc,
    graph,
    [...nodes.map((n) => (n === old ? { ...n, type: 'voices' } : n)), keyboard],
    [...edges, wire],
  );
}

const withNodes = (doc: Json, graph: Json, nodes: Json[], edges: Json[]): Json => ({
  ...doc,
  graph: { ...graph, nodes, edges },
});

export const MIGRATIONS: readonly Migration[] = [{ from: 1, migrate: splitKeyboardIntoVoices }];
