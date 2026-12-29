import { formatDuration, formatNumber, formatShortDate } from './dates';
import type { CardioDetails, Exercise, LoggedExercise, Session } from './types';
import { flattenEntries } from './workoutOps';

export const CARDIO_ACTIVITY_PRESETS = [
  'Løping',
  'Sykling',
  'Roing',
  'Ski',
  'Gåtur',
  'Svømming',
  'Ellipse',
  'Intervall'
] as const;

export interface CardioHistoryEntry {
  sessionId: string;
  date: string;
  updatedAt: string;
  activity: string;
  durationMin: number | null;
  intensity: number | null;
  distanceKm: number | null;
}

/**
 * Henter cardiodetaljer for en økt:
 * - Bruker `session.cardio` når satt (ny modell).
 * - Faller transparent tilbake til første cardio-element i `session.items` for eldre økter.
 */
export function getSessionCardio(
  session: Session,
  exercisesById?: Map<string, Exercise>
): CardioDetails | null {
  if (session.cardio) {
    return {
      activity: session.cardio.activity || session.name || 'Cardioøkt',
      durationMin: session.cardio.durationMin ?? null,
      intensity: session.cardio.intensity ?? null,
      distanceKm: session.cardio.distanceKm ?? null
    };
  }
  if (session.type !== 'cardio') return null;

  const entries = flattenEntries<LoggedExercise>(session.items);
  if (entries.length === 0) {
    return {
      activity: session.name || 'Cardioøkt',
      durationMin: null,
      intensity: null,
      distanceKm: null
    };
  }

  let totalDuration = 0;
  let hasDuration = false;
  let intensitySum = 0;
  let intensityCount = 0;
  for (const e of entries) {
    if (e.durationMin != null && e.durationMin > 0) {
      totalDuration += e.durationMin;
      hasDuration = true;
    }
    if (e.intensity != null && e.intensity >= 1 && e.intensity <= 10) {
      intensitySum += e.intensity;
      intensityCount++;
    }
  }
  const firstEx = exercisesById?.get(entries[0].exerciseId);
  const activity = firstEx?.name || session.name || 'Cardioøkt';
  return {
    activity,
    durationMin: hasDuration ? Math.round(totalDuration * 10) / 10 : null,
    intensity: intensityCount > 0 ? Math.round(intensitySum / intensityCount) : null,
    distanceKm: null
  };
}

/** Returnerer nylig brukte cardioaktiviteter fulgt av standardforslag (deduplisert). */
export function getRecentCardioActivities(
  sessions: Session[],
  exercisesById?: Map<string, Exercise>
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];

  const sorted = sessions
    .filter((s) => !s.deleted && s.type === 'cardio')
    .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt));

  for (const s of sorted) {
    const cardio = getSessionCardio(s, exercisesById);
    const name = cardio?.activity?.trim();
    if (!name) continue;
    const key = name.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(name);
    }
  }

  for (const preset of CARDIO_ACTIVITY_PRESETS) {
    const key = preset.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(preset);
    }
  }
  return out;
}

/** Returnerer siste loggede cardioøkt med samme aktivitet på eller før `beforeDate`. */
export function lastCardioByActivity(
  sessions: Session[],
  activity: string,
  beforeDate: string,
  excludeSessionId?: string,
  exercisesById?: Map<string, Exercise>
): CardioHistoryEntry | null {
  const target = activity.trim().toLowerCase();
  if (!target) return null;

  const candidates: CardioHistoryEntry[] = [];
  for (const s of sessions) {
    if (s.deleted || s.type !== 'cardio') continue;
    if (excludeSessionId && s.id === excludeSessionId) continue;
    if (s.date > beforeDate) continue;
    const cardio = getSessionCardio(s, exercisesById);
    if (!cardio || cardio.activity.trim().toLowerCase() !== target) continue;
    candidates.push({
      sessionId: s.id,
      date: s.date,
      updatedAt: s.updatedAt,
      activity: cardio.activity,
      durationMin: cardio.durationMin ?? null,
      intensity: cardio.intensity ?? null,
      distanceKm: cardio.distanceKm ?? null
    });
  }

  candidates.sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt));
  return (
    candidates.find(
      (c) => c.durationMin != null || c.intensity != null || c.distanceKm != null
    ) ??
    candidates[0] ??
    null
  );
}

export function formatCardioSummary(cardio: CardioDetails | null): string {
  if (!cardio) return '';
  const parts: string[] = [];
  if (cardio.durationMin != null && cardio.durationMin > 0) {
    parts.push(formatDuration(cardio.durationMin));
  }
  if (cardio.distanceKm != null && cardio.distanceKm > 0) {
    parts.push(`${formatNumber(cardio.distanceKm, 2)} km`);
  }
  if (cardio.intensity != null) {
    parts.push(`intensitet ${cardio.intensity}/10`);
  }
  return parts.join(' · ');
}

export function formatLastCardio(entry: CardioHistoryEntry | null): string {
  if (!entry) return 'Ingen tidligere økt med denne aktiviteten';
  const summary = formatCardioSummary(entry);
  const datePart = formatShortDate(entry.date);
  return summary ? `Sist: ${summary} (${datePart})` : `Sist logget ${datePart}`;
}
