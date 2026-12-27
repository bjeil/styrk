import { formatNumber, lastNDays, shiftDate, weekdayShort } from './dates';
import { BODY_PARTS, type BodyPart, type Exercise, type LoggedExercise, type Session } from './types';
import { flattenEntries } from './workoutOps';

export type StatsPeriod = '7d' | '30d' | '90d' | 'all';

export const PERIOD_LABELS: Record<StatsPeriod, string> = {
  '7d': '7 dager',
  '30d': '30 dager',
  '90d': '90 dager',
  all: 'Alt'
};

export function filterSessionsByPeriod(sessions: Session[], period: StatsPeriod, today: string): Session[] {
  const active = sessions.filter((s) => !s.deleted);
  if (period === 'all') return active;
  const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
  const startDate = shiftDate(today, -(days - 1));
  return active.filter((s) => s.date >= startDate && s.date <= today);
}

export interface SummaryStats {
  totalSessions: number;
  strengthSessions: number;
  cardioSessions: number;
  activeDays: number;
  avgRating: number | null;
  totalCardioMin: number;
  totalVolumeKg: number;
}

export function computeSummaryStats(sessions: Session[], exercisesById: Map<string, Exercise>): SummaryStats {
  const active = sessions.filter((s) => !s.deleted);
  let strengthSessions = 0;
  let cardioSessions = 0;
  let ratingSum = 0;
  let ratingCount = 0;
  let totalCardioMin = 0;
  let totalVolumeKg = 0;
  const days = new Set<string>();

  for (const s of active) {
    days.add(s.date);
    if (s.type === 'strength') strengthSessions++;
    else cardioSessions++;

    if (s.rating != null && s.rating >= 1 && s.rating <= 10) {
      ratingSum += s.rating;
      ratingCount++;
    }

    for (const entry of flattenEntries<LoggedExercise>(s.items)) {
      const ex = exercisesById.get(entry.exerciseId);
      if (ex?.type === 'cardio') {
        if (entry.durationMin != null && entry.durationMin > 0) {
          totalCardioMin += entry.durationMin;
        }
      } else if (
        entry.sets != null &&
        entry.reps != null &&
        entry.weightKg != null &&
        entry.sets > 0 &&
        entry.reps > 0 &&
        entry.weightKg > 0
      ) {
        totalVolumeKg += entry.sets * entry.reps * entry.weightKg;
      }
    }
  }

  return {
    totalSessions: active.length,
    strengthSessions,
    cardioSessions,
    activeDays: days.size,
    avgRating: ratingCount > 0 ? Math.round((ratingSum / ratingCount) * 10) / 10 : null,
    totalCardioMin: Math.round(totalCardioMin * 10) / 10,
    totalVolumeKg: Math.round(totalVolumeKg * 10) / 10
  };
}

export interface BodyPartCount {
  bodyPart: BodyPart;
  count: number;
}

export function countExercisesByBodyPart(exercises: Exercise[]): {
  byBodyPart: BodyPartCount[];
  cardioCount: number;
} {
  const active = exercises.filter((e) => !e.deleted);
  const counts = new Map<BodyPart, number>();
  for (const bp of BODY_PARTS) counts.set(bp, 0);
  let cardioCount = 0;

  for (const ex of active) {
    if (ex.type === 'cardio') {
      cardioCount++;
    } else if (ex.bodyPart) {
      counts.set(ex.bodyPart, (counts.get(ex.bodyPart) ?? 0) + 1);
    }
  }

  return {
    byBodyPart: BODY_PARTS.map((bp) => ({ bodyPart: bp, count: counts.get(bp) ?? 0 })),
    cardioCount
  };
}

export interface LoggedBodyPartStat {
  bodyPart: BodyPart;
  loggedCount: number;
  totalSets: number;
  catalogCount: number;
}

/**
 * Teller loggede øvelsesgjennomføringer og totalt antall sett per kroppsdel i angitte økter,
 * samt antall øvelser i katalogen som sekundær kontekst.
 */
export function countLoggedByBodyPart(
  sessions: Session[],
  exercises: Exercise[]
): {
  byBodyPart: LoggedBodyPartStat[];
  cardioLoggedCount: number;
  cardioCatalogCount: number;
} {
  const activeExercises = exercises.filter((e) => !e.deleted);
  const exMap = new Map(activeExercises.map((e) => [e.id, e]));
  const catalogCounts = new Map<BodyPart, number>();
  const loggedCounts = new Map<BodyPart, number>();
  const setCounts = new Map<BodyPart, number>();
  for (const bp of BODY_PARTS) {
    catalogCounts.set(bp, 0);
    loggedCounts.set(bp, 0);
    setCounts.set(bp, 0);
  }

  let cardioCatalogCount = 0;
  for (const ex of activeExercises) {
    if (ex.type === 'cardio') {
      cardioCatalogCount++;
    } else if (ex.bodyPart) {
      catalogCounts.set(ex.bodyPart, (catalogCounts.get(ex.bodyPart) ?? 0) + 1);
    }
  }

  let cardioLoggedCount = 0;
  for (const s of sessions) {
    if (s.deleted) continue;
    for (const entry of flattenEntries<LoggedExercise>(s.items)) {
      const ex = exMap.get(entry.exerciseId);
      if (!ex) continue;
      if (ex.type === 'cardio') {
        cardioLoggedCount++;
      } else if (ex.bodyPart) {
        loggedCounts.set(ex.bodyPart, (loggedCounts.get(ex.bodyPart) ?? 0) + 1);
        if (entry.sets != null && entry.sets > 0) {
          setCounts.set(ex.bodyPart, (setCounts.get(ex.bodyPart) ?? 0) + entry.sets);
        }
      }
    }
  }

  return {
    byBodyPart: BODY_PARTS.map((bp) => ({
      bodyPart: bp,
      loggedCount: loggedCounts.get(bp) ?? 0,
      totalSets: setCounts.get(bp) ?? 0,
      catalogCount: catalogCounts.get(bp) ?? 0
    })),
    cardioLoggedCount,
    cardioCatalogCount
  };
}

export interface ExerciseSessionCount {
  exercise: Exercise;
  sessionCount: number;
}

/** Antall unike økter i utvalget som inneholder hver øvelse, sortert synkende. */
export function countSessionsPerExercise(
  sessions: Session[],
  exercises: Exercise[]
): ExerciseSessionCount[] {
  const activeExercises = exercises.filter((e) => !e.deleted);
  const exMap = new Map(activeExercises.map((e) => [e.id, e]));
  const counts = new Map<string, number>();

  for (const s of sessions) {
    if (s.deleted) continue;
    const seen = new Set<string>();
    for (const entry of flattenEntries<LoggedExercise>(s.items)) {
      if (exMap.has(entry.exerciseId)) seen.add(entry.exerciseId);
    }
    for (const id of seen) {
      counts.set(id, (counts.get(id) ?? 0) + 1);
    }
  }

  return activeExercises
    .map((exercise) => ({ exercise, sessionCount: counts.get(exercise.id) ?? 0 }))
    .sort(
      (a, b) =>
        b.sessionCount - a.sessionCount || a.exercise.name.localeCompare(b.exercise.name, 'nb')
    );
}

export interface WeightTrendPoint {
  date: string;
  maxWeightKg: number;
}

/** Høyeste registrerte vekt per dato for en styrkeøvelse (sortert stigende på dato). */
export function computeWeightTrend(sessions: Session[], exerciseId: string): WeightTrendPoint[] {
  const byDate = new Map<string, number>();
  for (const s of sessions) {
    if (s.deleted) continue;
    for (const entry of flattenEntries<LoggedExercise>(s.items)) {
      if (entry.exerciseId !== exerciseId) continue;
      if (entry.weightKg == null || Number.isNaN(entry.weightKg)) continue;
      const prev = byDate.get(s.date);
      if (prev == null || entry.weightKg > prev) {
        byDate.set(s.date, entry.weightKg);
      }
    }
  }
  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, maxWeightKg]) => ({ date, maxWeightKg }));
}

export interface DailyTableRow {
  date: string;
  weekday: string;
  hasStrength: boolean;
  hasCardio: boolean;
  rating: number | null; // gjennomsnitt av ratinger denne dagen, avrundet til 1 desimal
  hasExercise: boolean;
  setsText: string;
  repsText: string;
  weightText: string;
  durationText: string;
  intensityText: string;
}

function joinValues(values: (string | null)[]): string {
  const clean = values.filter((v): v is string => Boolean(v));
  return clean.length > 0 ? clean.join(' / ') : '';
}

/**
 * Bygger 30-dagerstabell (nyeste dato først).
 * Rating er gjennomsnittet av ratingene på alle ratede økter samme dag.
 */
export function buildLast30DaysTable(
  sessions: Session[],
  today: string,
  filterExerciseId: string | null = null
): DailyTableRow[] {
  const dates = lastNDays(30, today);
  const byDate = new Map<string, Session[]>();
  for (const s of sessions) {
    if (s.deleted) continue;
    const list = byDate.get(s.date) ?? [];
    list.push(s);
    byDate.set(s.date, list);
  }

  return dates.map((date) => {
    const daySessions = byDate.get(date) ?? [];
    const hasStrength = daySessions.some((s) => s.type === 'strength');
    const hasCardio = daySessions.some((s) => s.type === 'cardio');

    const ratings = daySessions
      .map((s) => s.rating)
      .filter((r): r is number => r != null && r >= 1 && r <= 10);
    const rating =
      ratings.length > 0
        ? Math.round((ratings.reduce((a, b) => a + b, 0) / ratings.length) * 10) / 10
        : null;

    let hasExercise = false;
    const setsVals: (string | null)[] = [];
    const repsVals: (string | null)[] = [];
    const weightVals: (string | null)[] = [];
    const durationVals: (string | null)[] = [];
    const intensityVals: (string | null)[] = [];

    if (filterExerciseId) {
      for (const s of daySessions) {
        for (const entry of flattenEntries<LoggedExercise>(s.items)) {
          if (entry.exerciseId !== filterExerciseId) continue;
          hasExercise = true;
          setsVals.push(entry.sets != null ? String(entry.sets) : null);
          repsVals.push(entry.reps != null ? String(entry.reps) : null);
          weightVals.push(entry.weightKg != null ? `${formatNumber(entry.weightKg)} kg` : null);
          durationVals.push(entry.durationMin != null ? `${formatNumber(entry.durationMin)} min` : null);
          intensityVals.push(entry.intensity != null ? `${entry.intensity}/10` : null);
        }
      }
    }

    return {
      date,
      weekday: weekdayShort(date),
      hasStrength,
      hasCardio,
      rating,
      hasExercise,
      setsText: joinValues(setsVals),
      repsText: joinValues(repsVals),
      weightText: joinValues(weightVals),
      durationText: joinValues(durationVals),
      intensityText: joinValues(intensityVals)
    };
  });
}
