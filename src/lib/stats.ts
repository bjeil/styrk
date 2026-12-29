import { parseISO, startOfWeek, subWeeks } from 'date-fns';
import { getSessionCardio } from './cardio';
import { formatNumber, formatShortDate, lastNDays, shiftDate, toIsoDate, weekdayShort } from './dates';
import { getEffectiveSets, summarizeEntrySets } from './sets';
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
  totalCardioDistanceKm: number;
  totalVolumeKg: number;
}

export function computeSummaryStats(sessions: Session[], exercisesById: Map<string, Exercise>): SummaryStats {
  const active = sessions.filter((s) => !s.deleted);
  let strengthSessions = 0;
  let cardioSessions = 0;
  let ratingSum = 0;
  let ratingCount = 0;
  let totalCardioMin = 0;
  let totalCardioDistanceKm = 0;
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

    if (s.type === 'cardio') {
      const cardio = getSessionCardio(s, exercisesById);
      if (cardio?.durationMin != null && cardio.durationMin > 0) {
        totalCardioMin += cardio.durationMin;
      }
      if (cardio?.distanceKm != null && cardio.distanceKm > 0) {
        totalCardioDistanceKm += cardio.distanceKm;
      }
      continue;
    }

    for (const entry of flattenEntries<LoggedExercise>(s.items)) {
      const ex = exercisesById.get(entry.exerciseId);
      if (ex?.type === 'cardio') {
        if (entry.durationMin != null && entry.durationMin > 0) {
          totalCardioMin += entry.durationMin;
        }
      } else {
        totalVolumeKg += summarizeEntrySets(entry).volumeKg;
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
    totalCardioDistanceKm: Math.round(totalCardioDistanceKm * 100) / 100,
    totalVolumeKg: Math.round(totalVolumeKg * 10) / 10
  };
}

export interface LoggedBodyPartStat {
  bodyPart: BodyPart;
  loggedCount: number;
  totalSets: number;
  catalogCount: number;
}

/**
 * Teller loggede styrkeøvelsesgjennomføringer og effektive sett per kroppsdel,
 * samt antall cardioøkter i perioden.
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
    if (s.type === 'cardio' && s.items.length === 0) {
      cardioLoggedCount++;
      continue;
    }
    for (const entry of flattenEntries<LoggedExercise>(s.items)) {
      const ex = exMap.get(entry.exerciseId);
      if (!ex) continue;
      if (ex.type === 'cardio') {
        cardioLoggedCount++;
      } else if (ex.bodyPart) {
        loggedCounts.set(ex.bodyPart, (loggedCounts.get(ex.bodyPart) ?? 0) + 1);
        const effCount = getEffectiveSets(entry).length;
        if (effCount > 0) {
          setCounts.set(ex.bodyPart, (setCounts.get(ex.bodyPart) ?? 0) + effCount);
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
  bestE1rm: number | null;
}

/** Høyeste vekt og beste estimerte 1RM per dato for en styrkeøvelse (stigende på dato). */
export function computeWeightTrend(sessions: Session[], exerciseId: string): WeightTrendPoint[] {
  const byDate = new Map<string, { maxWeightKg: number; bestE1rm: number | null }>();
  for (const s of sessions) {
    if (s.deleted) continue;
    for (const entry of flattenEntries<LoggedExercise>(s.items)) {
      if (entry.exerciseId !== exerciseId) continue;
      const summary = summarizeEntrySets(entry);
      if (summary.maxWeightKg == null || Number.isNaN(summary.maxWeightKg)) continue;
      const prev = byDate.get(s.date);
      if (!prev) {
        byDate.set(s.date, {
          maxWeightKg: summary.maxWeightKg,
          bestE1rm: summary.bestE1rm
        });
      } else {
        byDate.set(s.date, {
          maxWeightKg: Math.max(prev.maxWeightKg, summary.maxWeightKg),
          bestE1rm:
            summary.bestE1rm != null && (prev.bestE1rm == null || summary.bestE1rm > prev.bestE1rm)
              ? summary.bestE1rm
              : prev.bestE1rm
        });
      }
    }
  }
  return Array.from(byDate.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, point]) => ({ date, maxWeightKg: point.maxWeightKg, bestE1rm: point.bestE1rm }));
}

export interface ExercisePRs {
  maxWeightKg: number | null;
  maxWeightDate: string | null;
  bestE1rm: number | null;
  bestE1rmDate: string | null;
  bestVolumeSet: { weightKg: number; reps: number; date: string } | null;
}

export function computeExercisePRs(sessions: Session[], exerciseId: string): ExercisePRs {
  let maxWeightKg: number | null = null;
  let maxWeightDate: string | null = null;
  let bestE1rm: number | null = null;
  let bestE1rmDate: string | null = null;
  let bestVolumeSet: { weightKg: number; reps: number; date: string } | null = null;
  let bestSetVolume = 0;

  for (const s of sessions) {
    if (s.deleted) continue;
    for (const entry of flattenEntries<LoggedExercise>(s.items)) {
      if (entry.exerciseId !== exerciseId) continue;
      const summary = summarizeEntrySets(entry);
      if (summary.maxWeightKg != null && (maxWeightKg == null || summary.maxWeightKg > maxWeightKg)) {
        maxWeightKg = summary.maxWeightKg;
        maxWeightDate = s.date;
      }
      if (summary.bestE1rm != null && (bestE1rm == null || summary.bestE1rm > bestE1rm)) {
        bestE1rm = summary.bestE1rm;
        bestE1rmDate = s.date;
      }
      for (const set of getEffectiveSets(entry)) {
        if (set.weightKg != null && set.reps != null && set.weightKg > 0 && set.reps > 0) {
          const vol = set.weightKg * set.reps;
          if (vol > bestSetVolume) {
            bestSetVolume = vol;
            bestVolumeSet = { weightKg: set.weightKg, reps: set.reps, date: s.date };
          }
        }
      }
    }
  }

  return { maxWeightKg, maxWeightDate, bestE1rm, bestE1rmDate, bestVolumeSet };
}

export interface WeeklyCadencePoint {
  weekStart: string; // YYYY-MM-DD (mandag)
  label: string; // f.eks. "23.12"
  strength: number;
  cardio: number;
}

/** Returnerer antall styrke- og cardioøkter per uke de siste N ukene (eldst først). */
export function computeWeeklyCadence(
  sessions: Session[],
  weeks: number,
  today: string
): WeeklyCadencePoint[] {
  const currentWeekStart = startOfWeek(parseISO(today), { weekStartsOn: 1 });
  const buckets = new Map<string, { strength: number; cardio: number }>();
  const orderedKeys: string[] = [];

  for (let i = weeks - 1; i >= 0; i--) {
    const key = toIsoDate(subWeeks(currentWeekStart, i));
    buckets.set(key, { strength: 0, cardio: 0 });
    orderedKeys.push(key);
  }

  for (const s of sessions) {
    if (s.deleted) continue;
    const wk = toIsoDate(startOfWeek(parseISO(s.date), { weekStartsOn: 1 }));
    const bucket = buckets.get(wk);
    if (!bucket) continue;
    if (s.type === 'strength') bucket.strength++;
    else bucket.cardio++;
  }

  return orderedKeys.map((weekStart) => {
    const b = buckets.get(weekStart)!;
    return {
      weekStart,
      label: formatShortDate(weekStart).slice(0, 5),
      strength: b.strength,
      cardio: b.cardio
    };
  });
}

export interface CardioActivityStat {
  activity: string;
  sessionCount: number;
  totalMin: number;
  totalDistanceKm: number;
  avgIntensity: number | null;
}

/** Oppsummerer cardioøkter per aktivitet i valgt periode. */
export function computeCardioByActivity(
  sessions: Session[],
  exercisesById?: Map<string, Exercise>
): CardioActivityStat[] {
  const map = new Map<
    string,
    {
      activity: string;
      sessionCount: number;
      totalMin: number;
      totalDistanceKm: number;
      intensitySum: number;
      intensityCount: number;
    }
  >();

  for (const s of sessions) {
    if (s.deleted || s.type !== 'cardio') continue;
    const cardio = getSessionCardio(s, exercisesById);
    const label = cardio?.activity?.trim() || s.name || 'Cardioøkt';
    const key = label.toLowerCase();
    const prev = map.get(key) ?? {
      activity: label,
      sessionCount: 0,
      totalMin: 0,
      totalDistanceKm: 0,
      intensitySum: 0,
      intensityCount: 0
    };
    prev.sessionCount++;
    if (cardio?.durationMin != null && cardio.durationMin > 0) {
      prev.totalMin += cardio.durationMin;
    }
    if (cardio?.distanceKm != null && cardio.distanceKm > 0) {
      prev.totalDistanceKm += cardio.distanceKm;
    }
    if (cardio?.intensity != null && cardio.intensity >= 1 && cardio.intensity <= 10) {
      prev.intensitySum += cardio.intensity;
      prev.intensityCount++;
    }
    map.set(key, prev);
  }

  return Array.from(map.values())
    .map((v) => ({
      activity: v.activity,
      sessionCount: v.sessionCount,
      totalMin: Math.round(v.totalMin * 10) / 10,
      totalDistanceKm: Math.round(v.totalDistanceKm * 100) / 100,
      avgIntensity:
        v.intensityCount > 0 ? Math.round((v.intensitySum / v.intensityCount) * 10) / 10 : null
    }))
    .sort((a, b) => b.totalMin - a.totalMin || b.sessionCount - a.sessionCount);
}

export interface DailyTableRow {
  date: string;
  weekday: string;
  hasStrength: boolean;
  hasCardio: boolean;
  rating: number | null; // gjennomsnitt av ratinger denne dagen, avrundet til 1 desimal
  hasFilterMatch: boolean;
  /** @deprecated alias for hasFilterMatch */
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
 * `filterKey` kan være enten:
 * - en `exerciseId` (styrkeøvelse eller eldre cardioøvelse), eller
 * - `"cardio:<aktivitet>"` for session-level cardio-filter.
 */
export function buildLast30DaysTable(
  sessions: Session[],
  today: string,
  filterKey: string | null = null,
  exercisesById?: Map<string, Exercise>
): DailyTableRow[] {
  const dates = lastNDays(30, today);
  const byDate = new Map<string, Session[]>();
  for (const s of sessions) {
    if (s.deleted) continue;
    const list = byDate.get(s.date) ?? [];
    list.push(s);
    byDate.set(s.date, list);
  }

  const isCardioActivityFilter = Boolean(filterKey && filterKey.startsWith('cardio:'));
  const targetActivity = isCardioActivityFilter ? filterKey!.slice('cardio:'.length).toLowerCase() : '';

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

    let hasFilterMatch = false;
    const setsVals: (string | null)[] = [];
    const repsVals: (string | null)[] = [];
    const weightVals: (string | null)[] = [];
    const durationVals: (string | null)[] = [];
    const intensityVals: (string | null)[] = [];

    if (isCardioActivityFilter) {
      for (const s of daySessions) {
        if (s.type !== 'cardio') continue;
        const cardio = getSessionCardio(s, exercisesById);
        if (!cardio || cardio.activity.trim().toLowerCase() !== targetActivity) continue;
        hasFilterMatch = true;
        durationVals.push(cardio.durationMin != null ? `${formatNumber(cardio.durationMin)} min` : null);
        intensityVals.push(cardio.intensity != null ? `${cardio.intensity}/10` : null);
      }
    } else if (filterKey) {
      for (const s of daySessions) {
        for (const entry of flattenEntries<LoggedExercise>(s.items)) {
          if (entry.exerciseId !== filterKey) continue;
          hasFilterMatch = true;
          const summary = summarizeEntrySets(entry);
          const ref = summary.bestSet;
          if (summary.effectiveCount > 0) {
            setsVals.push(String(summary.effectiveCount));
            repsVals.push(
              summary.isUniform && ref?.reps != null
                ? String(ref.reps)
                : summary.setsDetailText || (ref?.reps != null ? String(ref.reps) : null)
            );
            weightVals.push(
              summary.maxWeightKg != null ? `${formatNumber(summary.maxWeightKg)} kg` : null
            );
          } else {
            setsVals.push(entry.sets != null ? String(entry.sets) : null);
            repsVals.push(entry.reps != null ? String(entry.reps) : null);
            weightVals.push(entry.weightKg != null ? `${formatNumber(entry.weightKg)} kg` : null);
          }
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
      hasFilterMatch,
      hasExercise: hasFilterMatch,
      setsText: joinValues(setsVals),
      repsText: joinValues(repsVals),
      weightText: joinValues(weightVals),
      durationText: joinValues(durationVals),
      intensityText: joinValues(intensityVals)
    };
  });
}
