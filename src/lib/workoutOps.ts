import { makeId } from './ids';
import { buildInitialSetRows, getEffectiveSets } from './sets';
import type {
  Exercise,
  ExerciseType,
  LoggedExercise,
  LoggedSet,
  LogItem,
  PlanExercise,
  PlanItem,
  Workout
} from './types';

export type GenericEntry = { uid: string; exerciseId: string };
export type GenericItem<E extends GenericEntry> =
  | { kind: 'exercise'; uid: string; entry: E }
  | { kind: 'superset'; uid: string; entries: E[] };

/** Flytt element ved index `idx` opp (-1) eller ned (+1) i en array. */
export function moveAt<T>(arr: T[], idx: number, delta: -1 | 1): T[] {
  const target = idx + delta;
  if (idx < 0 || idx >= arr.length || target < 0 || target >= arr.length) return arr;
  const next = arr.slice();
  const [moved] = next.splice(idx, 1);
  next.splice(target, 0, moved);
  return next;
}

export function addSingleItem<E extends GenericEntry>(items: GenericItem<E>[], entry: E): GenericItem<E>[] {
  return [...items, { kind: 'exercise', uid: makeId(), entry }];
}

export function addSupersetItem<E extends GenericEntry>(
  items: GenericItem<E>[],
  entries: E[]
): GenericItem<E>[] {
  return [...items, { kind: 'superset', uid: makeId(), entries }];
}

export function addEntryToSuperset<E extends GenericEntry>(
  items: GenericItem<E>[],
  supersetUid: string,
  entry: E
): GenericItem<E>[] {
  return items.map((item) => {
    if (item.kind === 'superset' && item.uid === supersetUid) {
      return { ...item, entries: [...item.entries, entry] };
    }
    return item;
  });
}

export function moveItem<E extends GenericEntry>(
  items: GenericItem<E>[],
  itemUid: string,
  delta: -1 | 1
): GenericItem<E>[] {
  const idx = items.findIndex((i) => i.uid === itemUid);
  if (idx === -1) return items;
  return moveAt(items, idx, delta);
}

export function moveEntryInSuperset<E extends GenericEntry>(
  items: GenericItem<E>[],
  supersetUid: string,
  entryUid: string,
  delta: -1 | 1
): GenericItem<E>[] {
  return items.map((item) => {
    if (item.kind !== 'superset' || item.uid !== supersetUid) return item;
    const idx = item.entries.findIndex((e) => e.uid === entryUid);
    if (idx === -1) return item;
    return { ...item, entries: moveAt(item.entries, idx, delta) };
  });
}

export function removeItem<E extends GenericEntry>(
  items: GenericItem<E>[],
  itemUid: string
): GenericItem<E>[] {
  return items.filter((i) => i.uid !== itemUid);
}

export function removeEntryFromSuperset<E extends GenericEntry>(
  items: GenericItem<E>[],
  supersetUid: string,
  entryUid: string
): GenericItem<E>[] {
  const next: GenericItem<E>[] = [];
  for (const item of items) {
    if (item.kind !== 'superset' || item.uid !== supersetUid) {
      next.push(item);
      continue;
    }
    const remaining = item.entries.filter((e) => e.uid !== entryUid);
    if (remaining.length === 0) continue;
    next.push({ ...item, entries: remaining });
  }
  return next;
}

/** Løs opp et supersett slik at alle øvelsene blir enkeltstående i samme rekkefølge. */
export function ungroupSuperset<E extends GenericEntry>(
  items: GenericItem<E>[],
  supersetUid: string
): GenericItem<E>[] {
  const next: GenericItem<E>[] = [];
  for (const item of items) {
    if (item.kind === 'superset' && item.uid === supersetUid) {
      for (const entry of item.entries) {
        next.push({ kind: 'exercise', uid: makeId(), entry });
      }
    } else {
      next.push(item);
    }
  }
  return next;
}

/** Trekk én øvelse ut av et supersett og plasser den rett etter supersettet. */
export function pullEntryOutOfSuperset<E extends GenericEntry>(
  items: GenericItem<E>[],
  supersetUid: string,
  entryUid: string
): GenericItem<E>[] {
  const next: GenericItem<E>[] = [];
  for (const item of items) {
    if (item.kind !== 'superset' || item.uid !== supersetUid) {
      next.push(item);
      continue;
    }
    const target = item.entries.find((e) => e.uid === entryUid);
    if (!target) {
      next.push(item);
      continue;
    }
    const remaining = item.entries.filter((e) => e.uid !== entryUid);
    if (remaining.length > 0) {
      next.push({ ...item, entries: remaining });
    }
    next.push({ kind: 'exercise', uid: makeId(), entry: target });
  }
  return next;
}

/** Flytt en enkeltøvelse inn i et eksisterende supersett. Ingen nøsting er mulig. */
export function moveExerciseIntoSuperset<E extends GenericEntry>(
  items: GenericItem<E>[],
  exerciseItemUid: string,
  targetSupersetUid: string
): GenericItem<E>[] {
  const source = items.find((i) => i.uid === exerciseItemUid);
  if (!source || source.kind !== 'exercise') return items;
  if (!items.some((i) => i.uid === targetSupersetUid && i.kind === 'superset')) return items;
  return items
    .filter((i) => i.uid !== exerciseItemUid)
    .map((item) => {
      if (item.kind === 'superset' && item.uid === targetSupersetUid) {
        return { ...item, entries: [...item.entries, source.entry] };
      }
      return item;
    });
}

/** Slå sammen to enkeltstående øvelser (eller slå inn i nabosupersett) til et supersett. */
export function groupWithNext<E extends GenericEntry>(
  items: GenericItem<E>[],
  itemUid: string
): GenericItem<E>[] {
  const idx = items.findIndex((i) => i.uid === itemUid);
  if (idx === -1 || idx >= items.length - 1) return items;
  const current = items[idx];
  const next = items[idx + 1];
  const entries = [
    ...(current.kind === 'exercise' ? [current.entry] : current.entries),
    ...(next.kind === 'exercise' ? [next.entry] : next.entries)
  ];
  const merged: GenericItem<E> = {
    kind: 'superset',
    uid: current.kind === 'superset' ? current.uid : next.kind === 'superset' ? next.uid : makeId(),
    entries
  };
  return [...items.slice(0, idx), merged, ...items.slice(idx + 2)];
}

export function updateEntry<E extends GenericEntry>(
  items: GenericItem<E>[],
  entryUid: string,
  updater: (entry: E) => E
): GenericItem<E>[] {
  return items.map((item) => {
    if (item.kind === 'exercise') {
      return item.entry.uid === entryUid ? { ...item, entry: updater(item.entry) } : item;
    }
    return {
      ...item,
      entries: item.entries.map((e) => (e.uid === entryUid ? updater(e) : e))
    };
  });
}

export function flattenEntries<E extends GenericEntry>(items: GenericItem<E>[]): E[] {
  const out: E[] = [];
  for (const item of items) {
    if (item.kind === 'exercise') out.push(item.entry);
    else out.push(...item.entries);
  }
  return out;
}

export function createPlanExercise(exerciseId: string): PlanExercise {
  return { uid: makeId(), exerciseId, sets: null, reps: null };
}

export function createLoggedExercise(
  exerciseId: string,
  lastEntry?: { setRows?: LoggedSet[]; sets?: number | null; reps?: number | null; weightKg?: number | null } | null
): LoggedExercise {
  const setRows = buildInitialSetRows(null, null, lastEntry);
  return {
    uid: makeId(),
    exerciseId,
    setRows,
    sets: null,
    reps: null,
    weightKg: null,
    durationMin: null,
    intensity: null
  };
}

/** Konverterer en planlagt økt til redigerbare loggelementer (nye uid-er så planen aldri endres). */
export function planToLogItems(
  workout: Workout,
  lastPerfMap?: Map<string, { setRows?: LoggedSet[]; sets?: number | null; reps?: number | null; weightKg?: number | null }>
): LogItem[] {
  const convert = (p: PlanExercise): LoggedExercise => {
    const prev = lastPerfMap?.get(p.exerciseId) ?? null;
    const setRows = buildInitialSetRows(p.sets, p.reps, prev);
    return {
      uid: makeId(),
      exerciseId: p.exerciseId,
      setRows,
      sets: p.sets ?? null,
      reps: p.reps ?? null,
      weightKg: null,
      durationMin: null,
      intensity: null
    };
  };
  return workout.items.map((item: PlanItem): LogItem => {
    if (item.kind === 'exercise') {
      return { kind: 'exercise', uid: makeId(), entry: convert(item.entry) };
    }
    return { kind: 'superset', uid: makeId(), entries: item.entries.map(convert) };
  });
}

/** Konverterer loggede elementer tilbake til en øktplan (for «Oppdater øktplan?»). */
export function logItemsToPlanItems(items: LogItem[]): PlanItem[] {
  const convert = (e: LoggedExercise): PlanExercise => {
    const effective = getEffectiveSets(e);
    const working = effective.filter((s) => s.kind !== 'warmup');
    const source = working.length > 0 ? working : effective;
    const reps = source[0]?.reps ?? e.reps ?? null;
    const sets =
      source.length > 0
        ? source.length
        : Array.isArray(e.setRows) && e.setRows.length > 0
          ? e.setRows.length
          : (e.sets ?? null);
    return {
      uid: makeId(),
      exerciseId: e.exerciseId,
      sets,
      reps
    };
  };
  return items.map((item): PlanItem => {
    if (item.kind === 'exercise') {
      return { kind: 'exercise', uid: makeId(), entry: convert(item.entry) };
    }
    return { kind: 'superset', uid: makeId(), entries: item.entries.map(convert) };
  });
}

/** Lager en stabil struktur-signatur for å oppdage om en økts øvelser/rekkefølge er endret vs. plan. */
export function itemsStructureSignature(items: GenericItem<GenericEntry>[]): string {
  return items
    .map((item) =>
      item.kind === 'exercise'
        ? item.entry.exerciseId
        : `[${item.entries.map((e) => e.exerciseId).join('+')}]`
    )
    .join('|');
}

/** Utleder standard økttype: cardio kun dersom alle øvelser er cardio, ellers styrke. */
export function deriveSessionType(
  items: GenericItem<GenericEntry>[],
  exercisesById: Map<string, Exercise>
): ExerciseType {
  const entries = flattenEntries(items);
  if (entries.length === 0) return 'strength';
  const allCardio = entries.every((e) => exercisesById.get(e.exerciseId)?.type === 'cardio');
  return allCardio ? 'cardio' : 'strength';
}

export function countPlanExercises(items: GenericItem<GenericEntry>[]): number {
  return flattenEntries(items).length;
}
