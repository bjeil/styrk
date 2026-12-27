import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { StyrkDB, saveWorkout } from '../src/lib/db';
import { SyncManager, type SyncClient } from '../src/lib/sync';
import type { Exercise } from '../src/lib/types';

function createMockClient() {
  const store: Record<string, Map<string, any>> = {
    exercises: new Map(),
    workouts: new Map(),
    sessions: new Map()
  };

  const client: SyncClient = {
    from(table: string) {
      return {
        async upsert(rows: any[]) {
          for (const r of rows) {
            store[table].set(r.id, r);
          }
          return { error: null };
        },
        select() {
          return {
            async eq(col: string, val: string) {
              const data = Array.from(store[table].values()).filter((r) => r[col] === val);
              return { data, error: null };
            }
          };
        }
      };
    }
  };

  return { store, client };
}

describe('SyncManager', () => {
  let database: StyrkDB;

  beforeEach(async () => {
    database = new StyrkDB(`sync-db-${Math.random()}`);
    await database.open();
  });

  it('pushes dirty rows and clears dirty flag, and pulls cloud rows', async () => {
    const { store, client } = createMockClient();
    const localEx: Exercise = {
      id: 'ex-1',
      userId: 'u1',
      name: 'Knebøy',
      type: 'strength',
      strengthKind: 'base',
      bodyPart: 'legs',
      updatedAt: '2026-12-26T10:00:00.000Z',
      deleted: false,
      dirty: 1
    };
    await database.exercises.put(localEx);

    // Cloud has another exercise for u1 and one for u2
    store.exercises.set('ex-2', {
      id: 'ex-2',
      user_id: 'u1',
      name: 'Benkpress',
      type: 'strength',
      strength_kind: 'base',
      body_part: 'chest',
      notes: null,
      updated_at: '2026-12-26T10:05:00.000Z',
      deleted: false
    });
    store.exercises.set('ex-other', {
      id: 'ex-other',
      user_id: 'u2',
      name: 'Hemmelig',
      type: 'strength',
      strength_kind: 'base',
      body_part: 'arms',
      notes: null,
      updated_at: '2026-12-26T10:05:00.000Z',
      deleted: false
    });

    const mgr = new SyncManager(database, client, true);
    await mgr.start('u1');
    await mgr.syncNow();
    mgr.stop();

    expect(store.exercises.get('ex-1')?.name).toBe('Knebøy');
    expect((await database.exercises.get('ex-1'))?.dirty).toBe(0);
    expect((await database.exercises.get('ex-2'))?.name).toBe('Benkpress');
    expect(await database.exercises.get('ex-other')).toBeUndefined();
  });

  it('resolves conflicts with last-write-wins in both directions and syncs tombstones', async () => {
    const { store, client } = createMockClient();

    // Local older dirty vs cloud newer -> pushed first, wait: to test LWW on pull when push fails or skipped,
    // we test (1) cloud newer clean row overwrites local, (2) tombstone propagates.
    await database.exercises.put({
      id: 'ex-a',
      userId: 'u1',
      name: 'Gammel',
      type: 'strength',
      strengthKind: 'base',
      bodyPart: 'legs',
      updatedAt: '2026-12-26T09:00:00.000Z',
      deleted: false,
      dirty: 0
    });
    store.exercises.set('ex-a', {
      id: 'ex-a',
      user_id: 'u1',
      name: 'Ny fra sky',
      type: 'strength',
      strength_kind: 'base',
      body_part: 'legs',
      notes: null,
      updated_at: '2026-12-26T11:00:00.000Z',
      deleted: true
    });

    // Local newer dirty row overwrites cloud
    await database.exercises.put({
      id: 'ex-b',
      userId: 'u1',
      name: 'Ny lokalt',
      type: 'strength',
      strengthKind: 'isolation',
      bodyPart: 'arms',
      updatedAt: '2026-12-26T12:00:00.000Z',
      deleted: false,
      dirty: 1
    });
    store.exercises.set('ex-b', {
      id: 'ex-b',
      user_id: 'u1',
      name: 'Gammel i sky',
      type: 'strength',
      strength_kind: 'isolation',
      body_part: 'arms',
      notes: null,
      updated_at: '2026-12-26T08:00:00.000Z',
      deleted: false
    });

    const mgr = new SyncManager(database, client, true);
    await mgr.start('u1');
    await mgr.syncNow();
    mgr.stop();

    const a = await database.exercises.get('ex-a');
    expect(a?.name).toBe('Ny fra sky');
    expect(a?.deleted).toBe(true);
    expect(a?.dirty).toBe(0);

    expect(store.exercises.get('ex-b')?.name).toBe('Ny lokalt');
    expect((await database.exercises.get('ex-b'))?.dirty).toBe(0);
  });

  it('round-trips workout description through saveWorkout and SyncManager push/pull', async () => {
    const { store, client } = createMockClient();
    const saved = await saveWorkout(
      'u1',
      { name: 'Helkropp A', description: '  Fokus på teknikk  ', items: [] },
      database
    );
    expect(saved.description).toBe('Fokus på teknikk');

    const mgr = new SyncManager(database, client, true);
    await mgr.start('u1');
    await mgr.syncNow();
    mgr.stop();

    expect(store.workouts.get(saved.id)?.description).toBe('Fokus på teknikk');
    expect((await database.workouts.get(saved.id))?.dirty).toBe(0);

    // Pull into a second local database
    const db2 = new StyrkDB(`sync-db-pull-${Math.random()}`);
    await db2.open();
    const mgr2 = new SyncManager(db2, client, true);
    await mgr2.start('u1');
    await mgr2.syncNow();
    mgr2.stop();

    const pulled = await db2.workouts.get(saved.id);
    expect(pulled?.description).toBe('Fokus på teknikk');
    expect(pulled?.dirty).toBe(0);
  });
});
