import { formatNumber, formatShortDate } from './dates';
import type { LoggedExercise, Session } from './types';
import { flattenEntries } from './workoutOps';

export interface ExerciseHistoryEntry {
  sessionId: string;
  sessionName: string;
  date: string;
  updatedAt: string;
  sets: number | null;
  reps: number | null;
  weightKg: number | null;
  durationMin: number | null;
  intensity: number | null;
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
      result.push({
        sessionId: session.id,
        sessionName: session.name,
        date: session.date,
        updatedAt: session.updatedAt,
        sets: entry.sets ?? null,
        reps: entry.reps ?? null,
        weightKg: entry.weightKg ?? null,
        durationMin: entry.durationMin ?? null,
        intensity: entry.intensity ?? null
      });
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
  // Prioriter rader på eller før beforeDate som faktisk har måleverdier
  const candidates = all.filter((h) => h.date <= beforeDate);
  const withValue = candidates.find(
    (h) =>
      h.weightKg != null ||
      h.durationMin != null ||
      h.sets != null ||
      h.reps != null ||
      h.intensity != null
  );
  return withValue ?? candidates[0] ?? null;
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
  const sr =
    entry.sets != null && entry.reps != null
      ? `${entry.sets} × ${entry.reps}`
      : entry.sets != null
        ? `${entry.sets} sett`
        : entry.reps != null
          ? `${entry.reps} reps`
          : '';
  const weight = entry.weightKg != null ? `${formatNumber(entry.weightKg)} kg` : '';
  const combined = [sr, weight].filter(Boolean).join(' @ ');
  return combined ? `Sist: ${combined} (${datePart})` : `Sist logget ${datePart}`;
}
