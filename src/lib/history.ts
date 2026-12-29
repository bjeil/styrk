import { formatNumber, formatShortDate } from './dates';
import { getEffectiveSets, getLoggedSets, summarizeEntrySets } from './sets';
import type { LoggedExercise, LoggedSet, Session } from './types';
import { flattenEntries } from './workoutOps';

export interface ExerciseHistoryEntry {
  sessionId: string;
  sessionName: string;
  date: string;
  updatedAt: string;
  setRows: LoggedSet[];
  sets: number | null;
  reps: number | null;
  weightKg: number | null;
  maxWeightKg: number | null;
  bestE1rm: number | null;
  volumeKg: number;
  durationMin: number | null;
  intensity: number | null;
  summaryText: string;
  setsDetailText: string;
}

function toHistoryEntry(session: Session, entry: LoggedExercise): ExerciseHistoryEntry {
  const effective = getEffectiveSets(entry);
  const setRows = effective.length > 0 ? effective : getLoggedSets(entry);
  const summary = summarizeEntrySets(entry);
  const ref = summary.bestSet ?? effective[0] ?? null;

  return {
    sessionId: session.id,
    sessionName: session.name,
    date: session.date,
    updatedAt: session.updatedAt,
    setRows,
    sets: effective.length > 0 ? effective.length : (entry.sets ?? null),
    reps: ref?.reps ?? entry.reps ?? null,
    weightKg: summary.maxWeightKg ?? ref?.weightKg ?? entry.weightKg ?? null,
    maxWeightKg: summary.maxWeightKg,
    bestE1rm: summary.bestE1rm,
    volumeKg: summary.volumeKg,
    durationMin: entry.durationMin ?? null,
    intensity: entry.intensity ?? null,
    summaryText: summary.summaryText,
    setsDetailText: summary.setsDetailText
  };
}

function hasAnyValue(h: ExerciseHistoryEntry): boolean {
  return (
    h.weightKg != null ||
    h.durationMin != null ||
    h.sets != null ||
    h.reps != null ||
    h.intensity != null ||
    h.setRows.some((s) => s.reps != null || s.weightKg != null || s.completed)
  );
}

/** Returnerer all historikk for én øvelse, nyeste først. */
export function exerciseHistory(
  sessions: Session[],
  exerciseId: string,
  excludeSessionId?: string
): ExerciseHistoryEntry[] {
  const result: ExerciseHistoryEntry[] = [];
  for (const session of sessions) {
    if (session.deleted) continue;
    if (excludeSessionId && session.id === excludeSessionId) continue;
    const entries = flattenEntries<LoggedExercise>(session.items);
    for (const entry of entries) {
      if (entry.exerciseId !== exerciseId) continue;
      result.push(toHistoryEntry(session, entry));
    }
  }
  return result.sort(
    (a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt)
  );
}

/** Returnerer siste registrerte gjennomføring av øvelsen på eller før `beforeDate`. */
export function lastPerformance(
  sessions: Session[],
  exerciseId: string,
  beforeDate: string,
  excludeSessionId?: string
): ExerciseHistoryEntry | null {
  const all = exerciseHistory(sessions, exerciseId, excludeSessionId);
  const candidates = all.filter((h) => h.date <= beforeDate);
  return candidates.find(hasAnyValue) ?? candidates[0] ?? null;
}

/**
 * Bygger en O(1) oppslagstabell for siste gjennomføring av alle øvelser på én pass.
 * Brukes av `StrengthLogEditor` for å unngå gjentatt O(N log N) sortering per tastetrykk.
 */
export function buildLastPerformanceMap(
  sessions: Session[],
  beforeDate: string,
  excludeSessionId?: string
): Map<string, ExerciseHistoryEntry> {
  const sorted = sessions
    .filter(
      (s) => !s.deleted && s.date <= beforeDate && (!excludeSessionId || s.id !== excludeSessionId)
    )
    .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt));

  const map = new Map<string, ExerciseHistoryEntry>();
  const fallbackMap = new Map<string, ExerciseHistoryEntry>();

  for (const session of sorted) {
    for (const entry of flattenEntries<LoggedExercise>(session.items)) {
      if (map.has(entry.exerciseId)) continue;
      const hist = toHistoryEntry(session, entry);
      if (hasAnyValue(hist)) {
        map.set(entry.exerciseId, hist);
      } else if (!fallbackMap.has(entry.exerciseId)) {
        fallbackMap.set(entry.exerciseId, hist);
      }
    }
  }

  for (const [id, fallback] of fallbackMap.entries()) {
    if (!map.has(id)) map.set(id, fallback);
  }
  return map;
}

/** Formaterer forrige styrke/cardio-ytelse til kompakt norsk tekst. */
export function formatLastPerformance(
  entry: ExerciseHistoryEntry | null,
  isCardio: boolean
): string {
  if (!entry) return 'Ingen tidligere logg';
  const datePart = formatShortDate(entry.date);
  if (isCardio) {
    const parts: string[] = [];
    if (entry.durationMin != null) parts.push(`${formatNumber(entry.durationMin)} min`);
    if (entry.intensity != null) parts.push(`intensitet ${entry.intensity}/10`);
    return parts.length > 0 ? `Sist: ${parts.join(' · ')} (${datePart})` : `Sist logget ${datePart}`;
  }
  const combined = entry.summaryText;
  return combined ? `Sist: ${combined} (${datePart})` : `Sist logget ${datePart}`;
}
