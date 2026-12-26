import type { Table } from 'dexie';
import { db as defaultDb, kvGet, kvSet, onLocalDataChange, type StyrkDB } from './db';
import { isCloudEnabled, supabase as defaultSupabase } from './supabase';
import {
  exerciseToRow,
  rowToExercise,
  rowToSession,
  rowToWorkout,
  sessionToRow,
  workoutToRow,
  type ExerciseRow,
  type SessionRow,
  type WorkoutRow
} from './supabaseTypes';
import type { SyncFields } from './types';

export type SyncStatus = 'idle' | 'syncing' | 'error' | 'offline';

export interface SyncState {
  status: SyncStatus;
  lastSyncAt: string | null;
  lastError: string | null;
  pendingPush: number;
}

type Listener = (state: SyncState) => void;

const LAST_SYNC_KEY = 'sync:lastSyncAt';

/** Minimal interface for Supabase client so unit tests can mock it cleanly. */
export interface SyncClient {
  from: (table: string) => {
    upsert: (rows: any[], options?: { onConflict?: string }) => Promise<{ error: { message: string } | null }>;
    select: (columns: string) => {
      eq: (col: string, val: string) => Promise<{ data: any[] | null; error: { message: string } | null }>;
    };
  };
}

/**
 * Last-write-wins merge for én tabell:
 * - Skyrad vinner hvis lokal rad mangler, ikke er dirty, eller cloud.updatedAt > local.updatedAt.
 * - Ellers beholdes lokal rad (som fortsatt er dirty til neste push).
 */
export async function syncTable<T extends SyncFields, R>(
  table: Table<T, string>,
  tableName: string,
  userId: string,
  client: SyncClient,
  toRow: (item: T) => R,
  fromRow: (row: R) => T
): Promise<{ pushed: number; pulled: number }> {
  const dirtyRows = await table.where('[userId+dirty]').equals([userId, 1]).toArray();
  let pushed = 0;

  if (dirtyRows.length > 0) {
    const { error } = await client.from(tableName).upsert(dirtyRows.map(toRow), { onConflict: 'id' });
    if (error) {
      throw new Error(`${tableName} push: ${error.message}`);
    }
    // Merk lokale rader som synket kun dersom updatedAt ikke har endret seg mens push pågikk
    await table.db.transaction('rw', table, async () => {
      for (const row of dirtyRows) {
        const current = await table.get(row.id);
        if (current && current.updatedAt === row.updatedAt) {
          await table.put({ ...current, dirty: 0 });
        }
      }
    });
    pushed = dirtyRows.length;
  }

  const { data, error: pullError } = await client.from(tableName).select('*').eq('user_id', userId);
  if (pullError) {
    throw new Error(`${tableName} pull: ${pullError.message}`);
  }

  const cloudRows = (data ?? []) as R[];
  let pulled = 0;

  if (cloudRows.length > 0) {
    await table.db.transaction('rw', table, async () => {
      for (const raw of cloudRows) {
        const incoming = fromRow(raw);
        const local = await table.get(incoming.id);
        const incomingTs = Date.parse(incoming.updatedAt);
        const localTs = local ? Date.parse(local.updatedAt) : -Infinity;
        if (!local || local.dirty === 0 || incomingTs > localTs) {
          // Ikke overskriv hvis identisk og allerede synket
          if (local && local.dirty === 0 && incoming.updatedAt === local.updatedAt && incoming.deleted === local.deleted) {
            continue;
          }
          await table.put({ ...incoming, dirty: 0 });
          pulled++;
        }
      }
    });
  }

  return { pushed, pulled };
}

export class SyncManager {
  private userId: string | null = null;
  private activePromise: Promise<void> | null = null;
  private queued = false;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private intervalTimer: ReturnType<typeof setInterval> | null = null;
  private unsubscribeLocal: (() => void) | null = null;
  private listeners = new Set<Listener>();
  private state: SyncState = {
    status: 'idle',
    lastSyncAt: null,
    lastError: null,
    pendingPush: 0
  };

  constructor(
    private database: StyrkDB = defaultDb,
    private client: SyncClient | null = defaultSupabase as unknown as SyncClient | null,
    private enabled: boolean = isCloudEnabled,
    private onDataUpdated?: () => void
  ) {}

  getState(): SyncState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => this.listeners.delete(listener);
  }

  private setState(partial: Partial<SyncState>): void {
    this.state = { ...this.state, ...partial };
    for (const listener of this.listeners) listener(this.state);
  }

  async countPending(userId: string): Promise<number> {
    const [e, w, s] = await Promise.all([
      this.database.exercises.where('[userId+dirty]').equals([userId, 1]).count(),
      this.database.workouts.where('[userId+dirty]').equals([userId, 1]).count(),
      this.database.sessions.where('[userId+dirty]').equals([userId, 1]).count()
    ]);
    return e + w + s;
  }

  async start(userId: string, onDataUpdated?: () => void): Promise<void> {
    this.stop();
    this.userId = userId;
    if (onDataUpdated) this.onDataUpdated = onDataUpdated;

    if (!this.enabled || !this.client) {
      this.setState({ status: 'idle', lastError: null, pendingPush: 0 });
      return;
    }

    const last = await kvGet<string>(`${LAST_SYNC_KEY}:${userId}`, this.database);
    const pendingPush = await this.countPending(userId);
    this.setState({ lastSyncAt: last ?? null, pendingPush });

    this.unsubscribeLocal = onLocalDataChange(() => {
      if (this.userId) {
        void this.countPending(this.userId).then((n) => this.setState({ pendingPush: n }));
      }
      this.scheduleSync(1500);
    });

    if (typeof window !== 'undefined') {
      window.addEventListener('online', this.handleOnline);
      window.addEventListener('offline', this.handleOffline);
    }

    this.intervalTimer = setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void this.syncNow();
      }
    }, 60_000);

    void this.syncNow();
  }

  stop(): void {
    this.userId = null;
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    if (this.intervalTimer) {
      clearInterval(this.intervalTimer);
      this.intervalTimer = null;
    }
    if (this.unsubscribeLocal) {
      this.unsubscribeLocal();
      this.unsubscribeLocal = null;
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('online', this.handleOnline);
      window.removeEventListener('offline', this.handleOffline);
    }
  }

  private handleOnline = (): void => {
    void this.syncNow();
  };

  private handleOffline = (): void => {
    this.setState({ status: 'offline' });
  };

  scheduleSync(delayMs = 1500): void {
    if (!this.enabled || !this.client || !this.userId) return;
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.debounceTimer = null;
      void this.syncNow();
    }, delayMs);
  }

  syncNow(): Promise<void> {
    if (!this.enabled || !this.client || !this.userId) return Promise.resolve();
    if (this.activePromise) {
      this.queued = true;
      return this.activePromise;
    }
    const userId = this.userId;
    const run = async (): Promise<void> => {
      do {
        this.queued = false;
        if (this.userId !== userId) break;
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
          const pending = await this.countPending(userId);
          this.setState({ status: 'offline', pendingPush: pending });
          break;
        }
        this.setState({ status: 'syncing', lastError: null });
        try {
          const exRes = await syncTable(
            this.database.exercises,
            'exercises',
            userId,
            this.client!,
            exerciseToRow,
            (r: ExerciseRow) => rowToExercise(r)
          );
          const woRes = await syncTable(
            this.database.workouts,
            'workouts',
            userId,
            this.client!,
            workoutToRow,
            (r: WorkoutRow) => rowToWorkout(r)
          );
          const seRes = await syncTable(
            this.database.sessions,
            'sessions',
            userId,
            this.client!,
            sessionToRow,
            (r: SessionRow) => rowToSession(r)
          );

          const now = new Date().toISOString();
          await kvSet(`${LAST_SYNC_KEY}:${userId}`, now, this.database);
          const pending = await this.countPending(userId);
          this.setState({ status: 'idle', lastSyncAt: now, lastError: null, pendingPush: pending });

          if (exRes.pulled > 0 || woRes.pulled > 0 || seRes.pulled > 0) {
            this.onDataUpdated?.();
          }
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          const pending = await this.countPending(userId);
          this.setState({ status: 'error', lastError: msg, pendingPush: pending });
        }
      } while (this.queued && this.userId === userId);
    };

    this.activePromise = run().finally(() => {
      this.activePromise = null;
    });
    return this.activePromise;
  }
}

export const syncManager = new SyncManager();
