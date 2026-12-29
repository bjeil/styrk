import Dexie, { type Table } from 'dexie';
import type { FullBackupPayload } from './csv';
import { makeId } from './ids';
import {
  normalizeExercise,
  type BodyPart,
  type CardioDetails,
  type Exercise,
  type ExerciseType,
  type LogItem,
  type PlanItem,
  type Session,
  type StrengthKind,
  type Workout
} from './types';

export interface KvRow {
  key: string;
  value: unknown;
}

export class StyrkDB extends Dexie {
  exercises!: Table<Exercise, string>;
  workouts!: Table<Workout, string>;
  sessions!: Table<Session, string>;
  kv!: Table<KvRow, string>;

  constructor(name = 'styrk-db') {
    super(name);
    this.version(1).stores({
      exercises: 'id, userId, [userId+dirty]',
      workouts: 'id, userId, [userId+dirty]',
      sessions: 'id, userId, [userId+dirty], [userId+date]',
      kv: 'key'
    });
  }
}

export const db = new StyrkDB();

type ChangeListener = () => void;
const changeListeners = new Set<ChangeListener>();

export function onLocalDataChange(listener: ChangeListener): () => void {
  changeListeners.add(listener);
  return () => changeListeners.delete(listener);
}

function notifyChange(): void {
  for (const listener of changeListeners) {
    listener();
  }
}

export function nowIso(): string {
  return new Date().toISOString();
}

// --- Exercises ---

export async function listAllExercises(userId: string, database: StyrkDB = db): Promise<Exercise[]> {
  const rows = await database.exercises.where('userId').equals(userId).toArray();
  return rows.sort((a, b) => a.name.localeCompare(b.name, 'nb'));
}

export async function listExercises(userId: string, database: StyrkDB = db): Promise<Exercise[]> {
  const rows = await listAllExercises(userId, database);
  return rows.filter((r) => !r.deleted);
}

export async function saveExercise(
  userId: string,
  input: {
    id?: string;
    name: string;
    type: ExerciseType;
    strengthKind: StrengthKind | null;
    bodyPart: BodyPart | null;
    notes?: string;
  },
  database: StyrkDB = db
): Promise<Exercise> {
  const normalized = normalizeExercise({
    type: input.type,
    strengthKind: input.strengthKind,
    bodyPart: input.bodyPart
  });
  const record: Exercise = {
    id: input.id ?? makeId(),
    userId,
    name: input.name.trim(),
    type: normalized.type,
    strengthKind: normalized.strengthKind,
    bodyPart: normalized.bodyPart,
    notes: input.notes?.trim() || undefined,
    updatedAt: nowIso(),
    deleted: false,
    dirty: 1
  };
  await database.exercises.put(record);
  if (database === db) notifyChange();
  return record;
}

export async function deleteExercise(userId: string, id: string, database: StyrkDB = db): Promise<void> {
  const existing = await database.exercises.get(id);
  if (!existing || existing.userId !== userId) return;
  await database.exercises.put({
    ...existing,
    deleted: true,
    dirty: 1,
    updatedAt: nowIso()
  });
  if (database === db) notifyChange();
}

// --- Workouts ---

export async function listWorkouts(userId: string, database: StyrkDB = db): Promise<Workout[]> {
  const rows = await database.workouts.where('userId').equals(userId).toArray();
  return rows
    .filter((r) => !r.deleted)
    .sort((a, b) => a.name.localeCompare(b.name, 'nb'));
}

export async function saveWorkout(
  userId: string,
  input: { id?: string; name: string; description?: string; items: PlanItem[] },
  database: StyrkDB = db
): Promise<Workout> {
  const record: Workout = {
    id: input.id ?? makeId(),
    userId,
    name: input.name.trim(),
    description: input.description?.trim() || undefined,
    items: input.items,
    updatedAt: nowIso(),
    deleted: false,
    dirty: 1
  };
  await database.workouts.put(record);
  if (database === db) notifyChange();
  return record;
}

export async function deleteWorkout(userId: string, id: string, database: StyrkDB = db): Promise<void> {
  const existing = await database.workouts.get(id);
  if (!existing || existing.userId !== userId) return;
  await database.workouts.put({
    ...existing,
    deleted: true,
    dirty: 1,
    updatedAt: nowIso()
  });
  if (database === db) notifyChange();
}

// --- Sessions ---

export async function listSessions(userId: string, database: StyrkDB = db): Promise<Session[]> {
  const rows = await database.sessions.where('userId').equals(userId).toArray();
  return rows
    .filter((r) => !r.deleted)
    .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt));
}

export async function listSessionsByDate(userId: string, date: string, database: StyrkDB = db): Promise<Session[]> {
  const rows = await database.sessions.where('[userId+date]').equals([userId, date]).toArray();
  return rows
    .filter((r) => !r.deleted)
    .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt));
}

export async function saveSession(
  userId: string,
  input: {
    id?: string;
    date: string;
    type: ExerciseType;
    workoutId: string | null;
    name: string;
    items: LogItem[];
    cardio?: CardioDetails | null;
    rating: number | null;
    comment: string;
  },
  database: StyrkDB = db
): Promise<Session> {
  const fallbackName =
    input.type === 'cardio' ? input.cardio?.activity?.trim() || 'Cardioøkt' : 'Styrkeøkt';
  const cardio: CardioDetails | null =
    input.type === 'cardio'
      ? {
          activity: input.cardio?.activity?.trim() || input.name.trim() || 'Cardioøkt',
          durationMin: input.cardio?.durationMin ?? null,
          intensity: input.cardio?.intensity ?? null,
          distanceKm: input.cardio?.distanceKm ?? null
        }
      : null;

  const record: Session = {
    id: input.id ?? makeId(),
    userId,
    date: input.date,
    type: input.type,
    workoutId: input.workoutId,
    name: input.name.trim() || fallbackName,
    items: input.type === 'cardio' ? [] : input.items,
    cardio,
    rating: input.rating,
    comment: input.comment.trim(),
    updatedAt: nowIso(),
    deleted: false,
    dirty: 1
  };
  await database.sessions.put(record);
  if (database === db) notifyChange();
  return record;
}

export async function deleteSession(userId: string, id: string, database: StyrkDB = db): Promise<void> {
  const existing = await database.sessions.get(id);
  if (!existing || existing.userId !== userId) return;
  await database.sessions.put({
    ...existing,
    deleted: true,
    dirty: 1,
    updatedAt: nowIso()
  });
  if (database === db) notifyChange();
}

// --- Import ---

export async function importFullBackup(
  userId: string,
  payload: FullBackupPayload,
  database: StyrkDB = db
): Promise<{ exercises: number; workouts: number; sessions: number }> {
  const stamp = nowIso();
  await database.transaction(
    'rw',
    database.exercises,
    database.workouts,
    database.sessions,
    async () => {
      for (const ex of payload.exercises) {
        const normalized = normalizeExercise({
          type: ex.type,
          strengthKind: ex.strengthKind ?? null,
          bodyPart: ex.bodyPart ?? null
        });
        await database.exercises.put({
          ...ex,
          ...normalized,
          userId,
          updatedAt: stamp,
          deleted: false,
          dirty: 1
        });
      }
      for (const w of payload.workouts) {
        await database.workouts.put({
          ...w,
          userId,
          updatedAt: stamp,
          deleted: false,
          dirty: 1
        });
      }
      for (const s of payload.sessions) {
        await database.sessions.put({
          ...s,
          userId,
          updatedAt: stamp,
          deleted: false,
          dirty: 1
        });
      }
    }
  );
  if (database === db) notifyChange();
  return {
    exercises: payload.exercises.length,
    workouts: payload.workouts.length,
    sessions: payload.sessions.length
  };
}

// --- KV helpers ---

export async function kvGet<T>(key: string, database: StyrkDB = db): Promise<T | undefined> {
  const row = await database.kv.get(key);
  return row?.value as T | undefined;
}

export async function kvSet<T>(key: string, value: T, database: StyrkDB = db): Promise<void> {
  await database.kv.put({ key, value });
}
