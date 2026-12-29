import type {
  BodyPart,
  CardioDetails,
  Exercise,
  ExerciseType,
  LogItem,
  PlanItem,
  SerializedCardioItem,
  SerializedSessionItem,
  Session,
  StrengthKind,
  Workout
} from './types';

export interface ExerciseRow {
  id: string;
  user_id: string;
  name: string;
  type: ExerciseType;
  strength_kind: StrengthKind | null;
  body_part: BodyPart | null;
  notes: string | null;
  updated_at: string;
  deleted: boolean;
}

export interface WorkoutRow {
  id: string;
  user_id: string;
  name: string;
  description: string | null;
  items: PlanItem[];
  updated_at: string;
  deleted: boolean;
}

export interface SessionRow {
  id: string;
  user_id: string;
  date: string;
  type: ExerciseType;
  workout_id: string | null;
  name: string;
  items: SerializedSessionItem[];
  rating: number | null;
  comment: string;
  updated_at: string;
  deleted: boolean;
}

export function exerciseToRow(ex: Exercise): ExerciseRow {
  return {
    id: ex.id,
    user_id: ex.userId,
    name: ex.name,
    type: ex.type,
    strength_kind: ex.type === 'strength' ? ex.strengthKind : null,
    body_part: ex.type === 'strength' ? ex.bodyPart : null,
    notes: ex.notes ?? null,
    updated_at: ex.updatedAt,
    deleted: ex.deleted
  };
}

export function rowToExercise(row: ExerciseRow): Exercise {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    type: row.type,
    strengthKind: row.type === 'strength' ? row.strength_kind : null,
    bodyPart: row.type === 'strength' ? row.body_part : null,
    notes: row.notes ?? undefined,
    updatedAt: row.updated_at,
    deleted: Boolean(row.deleted),
    dirty: 0
  };
}

export function workoutToRow(w: Workout): WorkoutRow {
  return {
    id: w.id,
    user_id: w.userId,
    name: w.name,
    description: w.description ?? null,
    items: w.items,
    updated_at: w.updatedAt,
    deleted: w.deleted
  };
}

export function rowToWorkout(row: WorkoutRow): Workout {
  return {
    id: row.id,
    userId: row.user_id,
    name: row.name,
    description: row.description ?? undefined,
    items: Array.isArray(row.items) ? row.items : [],
    updatedAt: row.updated_at,
    deleted: Boolean(row.deleted),
    dirty: 0
  };
}

function isCardioItem(item: SerializedSessionItem): item is SerializedCardioItem {
  return item != null && typeof item === 'object' && item.kind === 'cardio';
}

/**
 * Serialiserer `Session` til `SessionRow` uten ny SQL-kolonne:
 * session-level `cardio` kodes som `{ kind: 'cardio', ... }` inne i `items` JSONB.
 */
export function sessionToRow(s: Session): SessionRow {
  const items: SerializedSessionItem[] = [...s.items];
  if (s.type === 'cardio' && s.cardio) {
    const cardioItem: SerializedCardioItem = {
      kind: 'cardio',
      uid: 'cardio',
      activity: s.cardio.activity,
      durationMin: s.cardio.durationMin ?? null,
      intensity: s.cardio.intensity ?? null,
      distanceKm: s.cardio.distanceKm ?? null
    };
    items.unshift(cardioItem);
  }
  return {
    id: s.id,
    user_id: s.userId,
    date: s.date,
    type: s.type,
    workout_id: s.workoutId,
    name: s.name,
    items,
    rating: s.rating,
    comment: s.comment ?? '',
    updated_at: s.updatedAt,
    deleted: s.deleted
  };
}

export function rowToSession(row: SessionRow): Session {
  const rawItems = Array.isArray(row.items) ? row.items : [];
  let cardio: CardioDetails | null = null;
  const items: LogItem[] = [];
  for (const item of rawItems) {
    if (isCardioItem(item)) {
      cardio = {
        activity: item.activity ?? row.name,
        durationMin: item.durationMin ?? null,
        intensity: item.intensity ?? null,
        distanceKm: item.distanceKm ?? null
      };
    } else {
      items.push(item);
    }
  }
  return {
    id: row.id,
    userId: row.user_id,
    date: row.date,
    type: row.type,
    workoutId: row.workout_id,
    name: row.name,
    items,
    cardio,
    rating: row.rating,
    comment: row.comment ?? '',
    updatedAt: row.updated_at,
    deleted: Boolean(row.deleted),
    dirty: 0
  };
}
