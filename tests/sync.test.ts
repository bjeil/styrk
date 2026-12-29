import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { StyrkDB, kvGet, saveSession, saveWorkout } from '../src/lib/db';
import { SyncManager, type SyncClient, type SyncQueryResult, type SyncSelectQuery } from '../src/lib/sync';
import type { Exercise } from '../src/lib/types';

function createMockClient() {
  const store: Record<string, Map<string, any>> = {
    exercises: new Map(),
    workouts: new Map(),
    sessions: new Map()
  };
  let pullCalls = 0;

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
          pullCalls++;
          const filters: Array<(r: any) => boolean> = [];
          let sortAsc = true;
          let sortCol: string | null = null;
          let rangeBounds: [number, number] | null = null;

          const query: SyncSelectQuery = {
            eq(col: string, val: string) {
              filters.push((r) => r[col] === val);
              return query;
            },
            gte(col: string, val: string) {
              filters.push((r) => String(r[col] ?? '') >= val);
              return query;
            },
            order(col: string, options?: { ascending?: boolean }) {
              sortCol = col;
              sortAsc = options?.ascending !== false;
              return query;
            },
            range(from: number, to: number) {
              rangeBounds = [from, to];
              return query;
            },
            then<TResult1 = SyncQueryResult, TResult2 = never>(
              onfulfilled?: ((value: SyncQueryResult) => TResult1 | PromiseLike<TResult1>) | null,
              onrejected?: ((reason: any) => TResult2 | PromiseLike<TResult2>) | null
            ): PromiseLike<TResult1 | TResult2> {
              let rows = Array.from(store[table].values()).filter((r) =>
                filters.every((f) => f(r))
              );
              if (sortCol) {
                const c = sortCol;
                rows = rows.sort((a, b) =>
                  sortAsc
                    ? String(a[c] ?? '').localeCompare(String(b[c] ?? ''))
                    : String(b[c] ?? '').localeCompare(String(a[c] ?? ''))
                );
              }
              if (rangeBounds) {
                rows = rows.slice(rangeBounds[0], rangeBounds[1] + 1);
              }
              return Promise.resolve({ data: rows, error: null }).then(onfulfilled, onrejected);
            }
          };
          return query;
        }
      };
    }
  };

  return { store, client, getPullCalls: () => pullCalls };
}

describe('SyncManager', () => {
  let database: StyrkDB;

  beforeEach(async () => {
    database = new StyrkDB(`sync-db-${Math.random()}`);
    await database.open();
  });

  it('pushes dirty rows and clears dirty flag, and pulls cloud rows scoped to user', async () => {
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
    expect(await kvGet<string>('sync:cursor:u1:exercises', database)).toBe('2026-12-26T10:05:00.000Z');
  });

  it('pulls BEFORE pushing so stale offline dirty edits never overwrite newer cloud rows', async () => {
    const { store, client } = createMockClient();

    // Device A edited offline at 10:00 (dirty=1)
    await database.exercises.put({
      id: 'ex-conflict',
      userId: 'u1',
      name: 'Gammel offline-redigering',
      type: 'strength',
      strengthKind: 'base',
      bodyPart: 'legs',
      updatedAt: '2026-12-26T10:00:00.000Z',
      deleted: false,
      dirty: 1
    });
    // Device B already saved newer version at 11:00
    store.exercises.set('ex-conflict', {
      id: 'ex-conflict',
      user_id: 'u1',
      name: 'Nyere fra sky',
      type: 'strength',
      strength_kind: 'base',
      body_part: 'legs',
      notes: null,
      updated_at: '2026-12-26T11:00:00.000Z',
      deleted: false
    });

    const mgr = new SyncManager(database, client, true);
    await mgr.start('u1');
    await mgr.syncNow();
    mgr.stop();

    // Cloud MUST keep the newer 11:00 edit and local MUST adopt it!
    expect(store.exercises.get('ex-conflict')?.name).toBe('Nyere fra sky');
    const localAfter = await database.exercises.get('ex-conflict');
    expect(localAfter?.name).toBe('Nyere fra sky');
    expect(localAfter?.dirty).toBe(0);
  });

  it('round-trips session-level cardio inside items JSONB and per-set rows cleanly', async () => {
    const { store, client } = createMockClient();
    const cardioSession = await saveSession(
      'u1',
      {
        date: '2026-12-28',
        type: 'cardio',
        workoutId: null,
        name: 'Løping',
        items: [],
        cardio: { activity: 'Løping', durationMin: 42, intensity: 8, distanceKm: 7.4 },
        rating: 9,
        comment: 'Fin økt'
      },
      database
    );
    const strengthSession = await saveSession(
      'u1',
      {
        date: '2026-12-28',
        type: 'strength',
        workoutId: null,
        name: 'Styrke',
        items: [
          {
            kind: 'exercise',
            uid: 'i1',
            entry: {
              uid: 'e1',
              exerciseId: 'pullup',
              setRows: [
                { uid: 's1', reps: 10, weightKg: null, completed: true },
                { uid: 's2', reps: 8, weightKg: 5, completed: true }
              ]
            }
          }
        ],
        rating: 8,
        comment: ''
      },
      database
    );
    const savedWo = await saveWorkout(
      'u1',
      { name: 'Helkropp A', description: 'Fokus', items: [] },
      database
    );

    const mgr = new SyncManager(database, client, true);
    await mgr.start('u1');
    await mgr.syncNow();
    mgr.stop();

    // Verify zero-downtime JSONB encoding on wire
    expect(store.sessions.get(cardioSession.id)?.items[0]?.kind).toBe('cardio');
    expect(store.workouts.get(savedWo.id)?.description).toBe('Fokus');

    const db2 = new StyrkDB(`sync-db-pull-${Math.random()}`);
    await db2.open();
    const mgr2 = new SyncManager(db2, client, true);
    await mgr2.start('u1');
    await mgr2.syncNow();
    mgr2.stop();

    const pulledCardio = await db2.sessions.get(cardioSession.id);
    expect(pulledCardio?.cardio).toEqual({
      activity: 'Løping',
      durationMin: 42,
      intensity: 8,
      distanceKm: 7.4
    });
    expect(pulledCardio?.items).toEqual([]);

    const pulledStrength = await db2.sessions.get(strengthSession.id);
    const entry =
      pulledStrength?.items[0]?.kind === 'exercise' ? pulledStrength.items[0].entry : null;
    expect(entry?.setRows).toHaveLength(2);
    expect(entry?.setRows?.[1].weightKg).toBe(5);
  });
});
