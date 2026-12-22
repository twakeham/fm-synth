import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { PatchDoc } from '@/model/types';
import { parsePatch } from './schema';

export interface PatchSummary {
  id: string;
  name: string;
  modified: string;
}

interface FmSynthDb extends DBSchema {
  patches: { key: string; value: PatchDoc };
  session: { key: string; value: unknown };
}

const DB_VERSION = 1;

export const isPersistenceAvailable = () => typeof indexedDB !== 'undefined';

/**
 * The patch library and session storage, in IndexedDB (database `fm-synth`:
 * `patches` keyed by patch id, and `session` for restoring open tabs).
 */
export class PatchLibrary {
  private readonly name: string;
  private connection: Promise<IDBPDatabase<FmSynthDb>> | null = null;

  constructor(name = 'fm-synth') {
    this.name = name;
  }

  /** Saved patches, most recently modified first. */
  async list(): Promise<PatchSummary[]> {
    const docs = await (await this.db()).getAll('patches');
    return docs
      .map(({ id, name, meta }) => ({ id, name, modified: meta.modified }))
      .sort((a, b) => b.modified.localeCompare(a.modified));
  }

  /** The saved patch (upgraded to the current format), or null if there is none. */
  async get(id: string): Promise<PatchDoc | null> {
    const doc = await (await this.db()).get('patches', id);
    return doc ? parsePatch(doc) : null;
  }

  async save(doc: PatchDoc): Promise<void> {
    await (await this.db()).put('patches', doc);
  }

  async delete(id: string): Promise<void> {
    await (await this.db()).delete('patches', id);
  }

  async getSession(key: string): Promise<unknown> {
    return (await this.db()).get('session', key);
  }

  async setSession(key: string, value: unknown): Promise<void> {
    await (await this.db()).put('session', value, key);
  }

  close(): void {
    void this.connection?.then((db) => db.close());
    this.connection = null;
  }

  private db(): Promise<IDBPDatabase<FmSynthDb>> {
    this.connection ??= openDB<FmSynthDb>(this.name, DB_VERSION, {
      upgrade(db) {
        db.createObjectStore('patches', { keyPath: 'id' });
        db.createObjectStore('session');
      },
    });
    return this.connection;
  }
}

export const patchLibrary = new PatchLibrary();
