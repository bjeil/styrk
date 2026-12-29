import { formatNumber } from './dates';
import { makeId } from './ids';
import type { LoggedExercise, LoggedSet } from './types';

/**
 * Returnerer per-sett-listen for en logget øvelse.
 * Hvis `setRows` finnes brukes den direkte; ellers syntetiseres fullførte rader
 * fra legacy skalarfelter (`sets`, `reps`, `weightKg`) for full bakoverkompatibilitet.
 */
export function getLoggedSets(entry: LoggedExercise): LoggedSet[] {
  if (Array.isArray(entry.setRows)) {
    return entry.setRows;
  }
  const hasAnyLegacy = entry.sets != null || entry.reps != null || entry.weightKg != null;
  if (!hasAnyLegacy) return [];
  const count =
    entry.sets != null && entry.sets > 0 ? Math.min(Math.round(entry.sets), 50) : 1;
  return Array.from({ length: count }, (_, idx) => ({
    uid: `${entry.uid}-legacy-${idx}`,
    reps: entry.reps ?? null,
    weightKg: entry.weightKg ?? null,
    completed: true,
    kind: 'normal'
  }));
}

/**
 * Returnerer effektive sett som skal telle i statistikk og historikk:
 * - Dersom minst ett sett er krysset av som fullført, telles kun fullførte sett.
 * - Ellers falles det tilbake til sett som har registrert reps eller vekt
 *   (støtter etterregistrering uten krav om avkrysning).
 */
export function getEffectiveSets(entry: LoggedExercise): LoggedSet[] {
  const all = getLoggedSets(entry);
  const completed = all.filter((s) => s.completed);
  if (completed.length > 0) return completed;
  return all.filter((s) => s.reps != null || s.weightKg != null);
}

/** Epley-formel for estimert 1RM (avrundet til 1 desimal). */
export function estimateE1rm(
  weightKg: number | null | undefined,
  reps: number | null | undefined
): number | null {
  if (weightKg == null || reps == null || weightKg <= 0 || reps <= 0) return null;
  if (reps === 1) return Math.round(weightKg * 10) / 10;
  return Math.round(weightKg * (1 + reps / 30) * 10) / 10;
}

export interface EntrySetSummary {
  completedCount: number;
  totalCount: number;
  effectiveCount: number;
  maxWeightKg: number | null;
  volumeKg: number;
  bestE1rm: number | null;
  bestSet: LoggedSet | null;
  isUniform: boolean;
  summaryText: string;
  setsDetailText: string;
}

function formatSingleSetCompact(s: LoggedSet): string {
  const w = s.weightKg != null ? `${formatNumber(s.weightKg)}kg` : '';
  const r = s.reps != null ? `${s.reps}` : '';
  if (w && r) return `${w}×${r}`;
  if (w) return w;
  if (r) return `${r}r`;
  return '–';
}

export function summarizeEntrySets(entry: LoggedExercise): EntrySetSummary {
  const all = getLoggedSets(entry);
  const effective = getEffectiveSets(entry);
  const completedCount = all.filter((s) => s.completed).length;

  let maxWeightKg: number | null = null;
  let volumeKg = 0;
  let bestE1rm: number | null = null;
  let bestSet: LoggedSet | null = null;
  let bestSetScore = -1;

  for (const s of effective) {
    if (s.weightKg != null && s.weightKg > 0) {
      if (maxWeightKg == null || s.weightKg > maxWeightKg) maxWeightKg = s.weightKg;
    }
    const e1rm = estimateE1rm(s.weightKg, s.reps);
    if (e1rm != null && (bestE1rm == null || e1rm > bestE1rm)) {
      bestE1rm = e1rm;
    }
    if (s.weightKg != null && s.reps != null && s.weightKg > 0 && s.reps > 0) {
      volumeKg += s.weightKg * s.reps;
    }
    // Prioriter arbeidssett (ikke warmup) for bestSet
    const score =
      (s.kind === 'warmup' ? 0 : 1_000_000) +
      (e1rm ?? 0) * 100 +
      (s.weightKg ?? 0) * 10 +
      (s.reps ?? 0);
    if (score > bestSetScore) {
      bestSetScore = score;
      bestSet = s;
    }
  }

  volumeKg = Math.round(volumeKg * 10) / 10;

  const first = effective[0];
  const isUniform =
    effective.length > 0 &&
    effective.every((s) => s.reps === first.reps && s.weightKg === first.weightKg);

  let summaryText = '';
  if (effective.length === 0) {
    summaryText = all.length > 0 ? `${completedCount}/${all.length} sett` : '';
  } else if (isUniform && first) {
    const sr =
      first.reps != null ? `${effective.length} × ${first.reps}` : `${effective.length} sett`;
    const weight = first.weightKg != null ? `${formatNumber(first.weightKg)} kg` : '';
    summaryText = [sr, weight].filter(Boolean).join(' @ ');
  } else {
    const parts: string[] = [`${effective.length} sett`];
    if (maxWeightKg != null) parts.push(`topp ${formatNumber(maxWeightKg)} kg`);
    else if (bestSet?.reps != null) parts.push(`beste ${bestSet.reps} reps`);
    summaryText = parts.join(' · ');
  }

  const setsDetailText = effective
    .map((s) => `${s.kind === 'warmup' ? 'O:' : ''}${formatSingleSetCompact(s)}`)
    .join(', ');

  return {
    completedCount,
    totalCount: all.length,
    effectiveCount: effective.length,
    maxWeightKg,
    volumeKg,
    bestE1rm,
    bestSet,
    isUniform,
    summaryText,
    setsDetailText
  };
}

/**
 * Speiler oppsummerte `sets`/`reps`/`weightKg` fra `setRows` slik at eldre klienter
 * eller verktøy som leser skalarfelter fortsatt ser meningsfulle verdier.
 */
export function syncLegacyMirrorFields(entry: LoggedExercise): LoggedExercise {
  if (!Array.isArray(entry.setRows)) return entry;
  const effective = getEffectiveSets(entry);
  const summary = summarizeEntrySets(entry);
  const ref = summary.bestSet ?? effective[0] ?? null;
  return {
    ...entry,
    sets: effective.length > 0 ? effective.length : null,
    reps: ref?.reps ?? null,
    weightKg: summary.maxWeightKg ?? ref?.weightKg ?? null
  };
}

/**
 * Lager start-sett (ikke avkrysset) basert på planlagte sett/reps og/eller forrige økt.
 * Verdier settes til `null` når forrige finnes slik at de vises som ghost placeholders
 * og fylles ut med ett trykk på `✓` — med mindre planlagt reps mangler forrige verdi.
 */
export function buildInitialSetRows(
  plannedSets?: number | null,
  plannedReps?: number | null,
  lastEntry?: { setRows?: LoggedSet[]; sets?: number | null; reps?: number | null; weightKg?: number | null } | null
): LoggedSet[] {
  const lastSets = lastEntry ? getLoggedSets({ uid: 'tmp', exerciseId: 'tmp', ...lastEntry }) : [];
  const count =
    plannedSets != null && plannedSets > 0
      ? Math.min(Math.round(plannedSets), 30)
      : lastSets.length > 0
        ? Math.min(lastSets.length, 30)
        : 3;
  return Array.from({ length: count }, (_, idx) => {
    const prev = lastSets[idx] ?? lastSets[lastSets.length - 1] ?? null;
    return {
      uid: makeId(),
      reps: plannedReps ?? prev?.reps ?? null,
      weightKg: prev?.weightKg ?? null,
      completed: false,
      kind: prev?.kind === 'warmup' ? 'warmup' : 'normal'
    };
  });
}

/** Lager en ny `LoggedSet`-rad ved `+ Legg til sett`, kopiert fra forrige rad om mulig. */
export function createNextSetRow(existing: LoggedSet[], fallback?: LoggedSet | null): LoggedSet {
  const prev = existing[existing.length - 1] ?? fallback ?? null;
  return {
    uid: makeId(),
    reps: prev?.reps ?? null,
    weightKg: prev?.weightKg ?? null,
    completed: false,
    kind: 'normal'
  };
}
