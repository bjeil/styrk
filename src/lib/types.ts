export type ExerciseType = 'strength' | 'cardio';
export type StrengthKind = 'base' | 'isolation';
export type BodyPart = 'legs' | 'core' | 'chest' | 'back' | 'shoulders' | 'arms';
export type SetKind = 'normal' | 'warmup' | 'dropset';

export const BODY_PARTS: readonly BodyPart[] = [
  'legs',
  'core',
  'chest',
  'back',
  'shoulders',
  'arms'
];

export const BODY_PART_LABELS: Record<BodyPart, string> = {
  legs: 'Bein',
  core: 'Core',
  chest: 'Bryst',
  back: 'Rygg',
  shoulders: 'Skuldre',
  arms: 'Armer'
};

export const EXERCISE_TYPE_LABELS: Record<ExerciseType, string> = {
  strength: 'Styrke',
  cardio: 'Cardio'
};

export const STRENGTH_KIND_LABELS: Record<StrengthKind, string> = {
  base: 'Baseøvelse',
  isolation: 'Isolasjonsøvelse'
};

export interface SyncFields {
  id: string;
  userId: string;
  updatedAt: string; // ISO-8601
  deleted: boolean;
  dirty: 0 | 1; // 0/1 for Dexie indexing
}

export interface Exercise extends SyncFields {
  name: string;
  type: ExerciseType;
  strengthKind: StrengthKind | null;
  bodyPart: BodyPart | null;
  notes?: string;
}

export interface PlanExercise {
  uid: string;
  exerciseId: string;
  sets?: number | null;
  reps?: number | null;
}

export type PlanItem =
  | { kind: 'exercise'; uid: string; entry: PlanExercise }
  | { kind: 'superset'; uid: string; entries: PlanExercise[] };

export interface Workout extends SyncFields {
  name: string;
  description?: string;
  items: PlanItem[];
}

export interface LoggedSet {
  uid: string;
  reps: number | null;
  weightKg: number | null;
  completed: boolean;
  kind?: SetKind;
}

export interface LoggedExercise {
  uid: string;
  exerciseId: string;
  /** Per-sett logging. Har prioritet over legacy skalarfelter når satt. */
  setRows?: LoggedSet[];
  /** Legacy / speilede sammendragsfelter for bakoverkompatibilitet. */
  sets?: number | null;
  reps?: number | null;
  weightKg?: number | null;
  /** Legacy cardio-felter (eldre økter lagret før cardio ble økt-nivå). */
  durationMin?: number | null;
  intensity?: number | null;
}

export interface CardioDetails {
  activity: string;
  durationMin: number | null;
  intensity: number | null; // 1–10
  distanceKm?: number | null;
}

export type LogItem =
  | { kind: 'exercise'; uid: string; entry: LoggedExercise }
  | { kind: 'superset'; uid: string; entries: LoggedExercise[] };

/**
 * Serialiseringsnivå-element brukt i Supabase `sessions.items` JSONB slik at
 * cardio-detaljer synkes uten behov for ny SQL-kolonne.
 */
export interface SerializedCardioItem {
  kind: 'cardio';
  uid: string;
  activity: string;
  durationMin: number | null;
  intensity: number | null;
  distanceKm?: number | null;
}

export type SerializedSessionItem = LogItem | SerializedCardioItem;

export interface Session extends SyncFields {
  date: string; // YYYY-MM-DD (local)
  type: ExerciseType;
  workoutId: string | null;
  name: string;
  items: LogItem[];
  cardio?: CardioDetails | null;
  rating: number | null; // 1–10
  comment: string;
}

/** Normaliserer øvelse: cardio skal alltid ha strengthKind og bodyPart satt til null. */
export function normalizeExercise<
  T extends { type: ExerciseType; strengthKind: StrengthKind | null; bodyPart: BodyPart | null }
>(ex: T): T {
  if (ex.type === 'cardio') {
    return { ...ex, strengthKind: null, bodyPart: null };
  }
  return {
    ...ex,
    strengthKind: ex.strengthKind ?? 'base',
    bodyPart: ex.bodyPart ?? 'legs'
  };
}
