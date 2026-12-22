import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import { createPatchDoc } from '@/model/patch';
import { PatchLibrary } from './library';

let library: PatchLibrary;
let n = 0;
const fresh = () => (library = new PatchLibrary(`library-test-${n++}`));

afterEach(() => library.close());

const doc = (name: string, modified: string) => {
  const d = createPatchDoc({ name });
  return { ...d, meta: { ...d.meta, modified } };
};

describe('PatchLibrary', () => {
  it('saves, lists (newest first), loads and deletes patches', async () => {
    fresh();
    const bell = doc('Bell', '2026-01-01T00:00:00.000Z');
    const bass = doc('Bass', '2026-02-01T00:00:00.000Z');
    await library.save(bell);
    await library.save(bass);

    expect(await library.list()).toEqual([
      { id: bass.id, name: 'Bass', modified: bass.meta.modified },
      { id: bell.id, name: 'Bell', modified: bell.meta.modified },
    ]);
    expect(await library.get(bell.id)).toEqual(bell);

    await library.delete(bell.id);
    expect(await library.get(bell.id)).toBeNull();
    expect((await library.list()).map((p) => p.name)).toEqual(['Bass']);
  });

  it('overwrites a patch saved again under the same id', async () => {
    fresh();
    const bell = doc('Bell', '2026-01-01T00:00:00.000Z');
    await library.save(bell);
    await library.save({ ...bell, name: 'Bell 2' });
    expect((await library.list()).map((p) => p.name)).toEqual(['Bell 2']);
  });

  it('keeps session data separately', async () => {
    fresh();
    await library.setSession('workspace', { tabs: [] });
    expect(await library.getSession('workspace')).toEqual({ tabs: [] });
    expect(await library.list()).toEqual([]);
  });
});
