import Dexie, { type Table } from 'dexie';
import { makeId } from './ids';
import { normalizeExercise, type BodyPart, type Exercise, type ExerciseType, type LogItem, type PlanItem, type Session, type StrengthKind, type Workout } from './types';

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

export async function listExercises(userId: string): Promise<Exercise[]> {
  const rows = await db.exercises.where('userId').equals(userId).toArray();
  return rows
    .filter((r) => !r.deleted)
    .sort((a, b) => a.name.localeCompare(b.name, 'nb'));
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

export async function listWorkouts(userId: string): Promise<Workout[]> {
  const rows = await db.workouts.where('userId').equals(userId).toArray();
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

export async function listSessions(userId: string): Promise<Session[]> {
  const rows = await db.sessions.where('userId').equals(userId).toArray();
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
    rating: number | null;
    comment: string;
  },
  database: StyrkDB = db
): Promise<Session> {
  const record: Session = {
    id: input.id ?? makeId(),
    userId,
    date: input.date,
    type: input.type,
    workoutId: input.workoutId,
    name: input.name.trim() || (input.type === 'cardio' ? 'Cardioøkt' : 'Styrkeøkt'),
    items: input.items,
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

// --- KV helpers ---

export async function kvGet<T>(key: string, database: StyrkDB = db): Promise<T | undefined> {
  const row = await database.kv.get(key);
  return row?.value as T | undefined;
}

export async function kvSet<T>(key: string, value: T, database: StyrkDB = db): Promise<void> {
  await database.kv.put({ key, value });
}

export async function clearUserData(userId: string, database: StyrkDB = db): Promise<void> {
  await database.transaction('rw', database.exercises, database.workouts, database.sessions, async () => {
    await database.exercises.where('userId').equals(userId).delete();
    await database.workouts.where('userId').equals(userId).delete();
    await database.sessions.where('userId').equals(userId).delete();
  });
  if (database === db) notifyChange();
}
