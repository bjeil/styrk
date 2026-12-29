import { db as defaultDb, kvGet, kvSet, type StyrkDB } from './db';
import type { CardioDetails, ExerciseType, LogItem } from './types';

export interface ActiveSessionDraft {
  id?: string;
  date: string;
  name: string;
  type: ExerciseType;
  typeManuallySet: boolean;
  workoutId: string | null;
  /** Kopi av planlagte elementer når økten ble startet fra mal, for å oppdage endringer. */
  sourceWorkoutItemIds?: string[];
  items: LogItem[];
  cardio: CardioDetails | null;
  rating: number | null;
  comment: string;
  startedAt: string;
  savedAt: string;
}

const kvKey = (userId: string) => `draft:session:${userId}`;
const lsKey = (userId: string) => `styrk:draft:${userId}`;

function canUseLocalStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function saveActiveDraftSync(userId: string, draft: ActiveSessionDraft): void {
  if (!canUseLocalStorage()) return;
  try {
    window.localStorage.setItem(lsKey(userId), JSON.stringify(draft));
  } catch {
    // Ignorer kvote-/tilgangsfeil i nettleser
  }
}

export async function saveActiveDraft(
  userId: string,
  draft: ActiveSessionDraft,
  database: StyrkDB = defaultDb
): Promise<ActiveSessionDraft> {
  const stamped: ActiveSessionDraft = {
    ...draft,
    savedAt: draft.savedAt || new Date().toISOString()
  };
  saveActiveDraftSync(userId, stamped);
  await kvSet(kvKey(userId), stamped, database);
  return stamped;
}

export async function loadActiveDraft(
  userId: string,
  database: StyrkDB = defaultDb
): Promise<ActiveSessionDraft | null> {
  let kvDraft: ActiveSessionDraft | null = null;
  try {
    kvDraft = (await kvGet<ActiveSessionDraft>(kvKey(userId), database)) ?? null;
  } catch {
    kvDraft = null;
  }

  let lsDraft: ActiveSessionDraft | null = null;
  if (canUseLocalStorage()) {
    try {
      const raw = window.localStorage.getItem(lsKey(userId));
      if (raw) {
        const parsed = JSON.parse(raw) as ActiveSessionDraft;
        if (parsed && typeof parsed === 'object' && typeof parsed.date === 'string') {
          lsDraft = parsed;
        }
      }
    } catch {
      lsDraft = null;
    }
  }

  if (kvDraft && lsDraft) {
    const kvTs = Date.parse(kvDraft.savedAt || '');
    const lsTs = Date.parse(lsDraft.savedAt || '');
    return lsTs > kvTs ? lsDraft : kvDraft;
  }
  return kvDraft ?? lsDraft ?? null;
}

export async function clearActiveDraft(
  userId: string,
  database: StyrkDB = defaultDb
): Promise<void> {
  if (canUseLocalStorage()) {
    try {
      window.localStorage.removeItem(lsKey(userId));
    } catch {
      // ignorer
    }
  }
  await database.kv.delete(kvKey(userId));
}

export function formatElapsedMinutes(startedAt: string, nowMs = Date.now()): string {
  const startMs = Date.parse(startedAt);
  if (!Number.isFinite(startMs)) return '0 min';
  const totalMin = Math.max(0, Math.floor((nowMs - startMs) / 60_000));
  if (totalMin >= 60) {
    const hrs = Math.floor(totalMin / 60);
    const rem = totalMin % 60;
    return `${hrs} t ${rem} min`;
  }
  return `${totalMin} min`;
}
