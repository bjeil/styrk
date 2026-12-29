import { useMemo, useState } from 'react';
import { formatNumber } from '../lib/dates';
import { buildLastPerformanceMap, formatLastPerformance } from '../lib/history';
import { createNextSetRow, getLoggedSets, syncLegacyMirrorFields } from '../lib/sets';
import {
  BODY_PART_LABELS,
  type BodyPart,
  type Exercise,
  type ExerciseType,
  type LoggedExercise,
  type LoggedSet,
  type LogItem,
  type Session,
  type StrengthKind
} from '../lib/types';
import {
  addEntryToSuperset,
  addSingleItem,
  addSupersetItem,
  createLoggedExercise,
  groupWithNext,
  moveEntryInSuperset,
  moveExerciseIntoSuperset,
  moveItem,
  pullEntryOutOfSuperset,
  removeEntryFromSuperset,
  removeItem,
  ungroupSuperset,
  updateEntry
} from '../lib/workoutOps';
import { ExercisePicker } from './ExercisePicker';
import { Badge, NumberInput } from './ui';

type PickerTarget =
  | { kind: 'single' }
  | { kind: 'new-superset' }
  | { kind: 'add-to-superset'; supersetUid: string };

function formatPrevSet(prev: LoggedSet | null | undefined): string {
  if (!prev) return '–';
  if (prev.weightKg != null && prev.reps != null) {
    return `${formatNumber(prev.weightKg)}×${prev.reps}`;
  }
  if (prev.weightKg != null) return `${formatNumber(prev.weightKg)} kg`;
  if (prev.reps != null) return `${prev.reps} r`;
  return '–';
}

export function StrengthLogEditor({
  items,
  exercises,
  allExercisesById,
  sessions,
  sessionDate,
  excludeSessionId,
  onChange,
  onCreateExercise,
  onSetCompleted
}: {
  items: LogItem[];
  exercises: Exercise[];
  allExercisesById?: Map<string, Exercise>;
  sessions: Session[];
  sessionDate: string;
  excludeSessionId?: string;
  onChange: (next: LogItem[]) => void;
  onCreateExercise: (input: {
    name: string;
    type: ExerciseType;
    strengthKind: StrengthKind | null;
    bodyPart: BodyPart | null;
  }) => Promise<Exercise>;
  onSetCompleted?: () => void;
}) {
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);

  const exMap = useMemo(
    () => allExercisesById ?? new Map(exercises.map((e) => [e.id, e])),
    [allExercisesById, exercises]
  );

  // O(1) oppslagstabell memoized per dato/økt — unngår O(N log N) skanning per tastetrykk
  const lastPerfMap = useMemo(
    () => buildLastPerformanceMap(sessions, sessionDate, excludeSessionId),
    [sessions, sessionDate, excludeSessionId]
  );

  const supersetTargets = useMemo(
    () => items.filter((i): i is Extract<LogItem, { kind: 'superset' }> => i.kind === 'superset'),
    [items]
  );

  function handlePick(exercise: Exercise) {
    if (!pickerTarget) return;
    const prev = lastPerfMap.get(exercise.id) ?? null;
    const entry = createLoggedExercise(exercise.id, prev);
    if (pickerTarget.kind === 'single') {
      onChange(addSingleItem(items, entry));
    } else if (pickerTarget.kind === 'new-superset') {
      onChange(addSupersetItem(items, [entry]));
    } else {
      onChange(addEntryToSuperset(items, pickerTarget.supersetUid, entry));
    }
    setPickerTarget(null);
  }

  function mutateSetRows(entryUid: string, updater: (rows: LoggedSet[]) => LoggedSet[]) {
    onChange(
      updateEntry(items, entryUid, (entry) => {
        const currentRows = getLoggedSets(entry);
        const nextRows = updater(currentRows);
        return syncLegacyMirrorFields({ ...entry, setRows: nextRows });
      })
    );
  }

  function renderEntryCard(
    entry: LoggedExercise,
    parentSupersetUid: string | null,
    entryIndex: number,
    entryCount: number
  ) {
    const ex = exMap.get(entry.exerciseId);
    const isCardio = ex?.type === 'cardio';
    const lastPerf = lastPerfMap.get(entry.exerciseId) ?? null;
    const lastSets = lastPerf?.setRows ?? [];
    const setRows = getLoggedSets(entry);
    const completedCount = setRows.filter((s) => s.completed).length;
    const label = ex ? (ex.deleted ? `${ex.name} (arkivert)` : ex.name) : 'Ukjent øvelse';

    return (
      <div
        key={entry.uid}
        className={`rounded-xl border border-app-border/15 p-3 space-y-2.5 ${
          parentSupersetUid ? 'bg-app-surface-deep/70' : 'bg-app-surface'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-sm font-semibold text-app-text truncate">{label}</span>
              <Badge tone={isCardio ? 'cardio' : 'strength'} className="py-0.5 text-[10px]">
                {isCardio ? 'Cardio' : ex?.bodyPart ? BODY_PART_LABELS[ex.bodyPart] : 'Styrke'}
              </Badge>
              {!isCardio && setRows.length > 0 && (
                <Badge
                  tone={completedCount === setRows.length ? 'success' : 'neutral'}
                  className="py-0.5 text-[10px] tabular-nums"
                >
                  {completedCount}/{setRows.length} sett
                </Badge>
              )}
            </div>
            {ex?.notes && (
              <p className="text-[11px] text-app-strength/90 mt-0.5 leading-snug">
                {ex.notes}
              </p>
            )}
            <p className="text-[11px] text-app-muted mt-0.5">
              {formatLastPerformance(lastPerf, Boolean(isCardio))}
            </p>
          </div>

          {parentSupersetUid && (
            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                disabled={entryIndex === 0}
                onClick={() => onChange(moveEntryInSuperset(items, parentSupersetUid, entry.uid, -1))}
                aria-label="Flytt øvelse opp i supersett"
                className="rounded-lg px-1.5 py-1 text-xs text-app-muted hover:bg-app-hover/10 disabled:opacity-30"
              >
                ▲
              </button>
              <button
                type="button"
                disabled={entryIndex === entryCount - 1}
                onClick={() => onChange(moveEntryInSuperset(items, parentSupersetUid, entry.uid, 1))}
                aria-label="Flytt øvelse ned i supersett"
                className="rounded-lg px-1.5 py-1 text-xs text-app-muted hover:bg-app-hover/10 disabled:opacity-30"
              >
                ▼
              </button>
              <button
                type="button"
                onClick={() => onChange(pullEntryOutOfSuperset(items, parentSupersetUid, entry.uid))}
                title="Ta ut av supersett"
                aria-label="Ta øvelse ut av supersett"
                className="rounded-lg px-1.5 py-1 text-xs text-app-muted hover:bg-app-hover/10"
              >
                ↗
              </button>
              <button
                type="button"
                onClick={() => onChange(removeEntryFromSuperset(items, parentSupersetUid, entry.uid))}
                aria-label="Fjern øvelse fra supersett"
                className="rounded-lg px-1.5 py-1 text-xs text-app-danger hover:bg-app-danger/10"
              >
                ✕
              </button>
            </div>
          )}
        </div>

        {isCardio ? (
          <div className="grid grid-cols-2 gap-2">
            <NumberInput
              label="Tid (min)"
              placeholder={lastPerf?.durationMin != null ? String(lastPerf.durationMin) : '45'}
              min={0}
              value={entry.durationMin}
              onChange={(v) =>
                onChange(updateEntry(items, entry.uid, (e) => ({ ...e, durationMin: v })))
              }
            />
            <NumberInput
              label="Intensitet (1–10)"
              placeholder={lastPerf?.intensity != null ? String(lastPerf.intensity) : '7'}
              min={1}
              max={10}
              integer
              value={entry.intensity}
              onChange={(v) =>
                onChange(updateEntry(items, entry.uid, (e) => ({ ...e, intensity: v })))
              }
            />
          </div>
        ) : (
          <div className="space-y-1.5">
            {/* Tabellhode */}
            <div className="grid grid-cols-[2.2rem_4.2rem_1fr_1fr_2.4rem_1.8rem] gap-1.5 items-center text-[10px] font-medium uppercase tracking-wide text-app-muted px-0.5">
              <span className="text-center">Sett</span>
              <span className="text-center">Forrige</span>
              <span className="text-center">kg</span>
              <span className="text-center">Reps</span>
              <span className="text-center">✓</span>
              <span />
            </div>

            {setRows.map((set, sIdx) => {
              const prevSet = lastSets[sIdx] ?? lastSets[lastSets.length - 1] ?? null;
              const isWarmup = set.kind === 'warmup';
              return (
                <div
                  key={set.uid}
                  className={`grid grid-cols-[2.2rem_4.2rem_1fr_1fr_2.4rem_1.8rem] gap-1.5 items-center rounded-lg p-0.5 transition ${
                    set.completed ? 'bg-app-success/10' : ''
                  }`}
                >
                  <button
                    type="button"
                    onClick={() =>
                      mutateSetRows(entry.uid, (rows) =>
                        rows.map((r) =>
                          r.uid === set.uid
                            ? { ...r, kind: r.kind === 'warmup' ? 'normal' : 'warmup' }
                            : r
                        )
                      )
                    }
                    title={isWarmup ? 'Oppvarmingssett (trykk for vanlig sett)' : 'Trykk for oppvarmingssett'}
                    aria-label={isWarmup ? `Sett ${sIdx + 1} (oppvarming)` : `Sett ${sIdx + 1}`}
                    className={`h-9 rounded-lg text-xs font-bold tabular-nums border transition ${
                      isWarmup
                        ? 'border-app-strength/50 bg-app-strength/15 text-app-strength'
                        : 'border-app-border/15 bg-app-surface-deep text-app-muted hover:text-app-text'
                    }`}
                  >
                    {isWarmup ? 'O' : sIdx + 1}
                  </button>

                  <span className="text-[11px] text-center text-app-muted tabular-nums truncate">
                    {formatPrevSet(prevSet)}
                  </span>

                  <NumberInput
                    ariaLabel={`Sett ${sIdx + 1} vekt i kg`}
                    placeholder={prevSet?.weightKg != null ? String(prevSet.weightKg).replace('.', ',') : '–'}
                    min={0}
                    value={set.weightKg}
                    onChange={(v) =>
                      mutateSetRows(entry.uid, (rows) =>
                        rows.map((r) => (r.uid === set.uid ? { ...r, weightKg: v } : r))
                      )
                    }
                    inputClassName="h-9 text-sm"
                  />

                  <NumberInput
                    ariaLabel={`Sett ${sIdx + 1} reps`}
                    placeholder={prevSet?.reps != null ? String(prevSet.reps) : '–'}
                    min={0}
                    integer
                    value={set.reps}
                    onChange={(v) =>
                      mutateSetRows(entry.uid, (rows) =>
                        rows.map((r) => (r.uid === set.uid ? { ...r, reps: v } : r))
                      )
                    }
                    inputClassName="h-9 text-sm"
                  />

                  <button
                    type="button"
                    aria-pressed={set.completed}
                    aria-label={set.completed ? `Fjern hake for sett ${sIdx + 1}` : `Merk sett ${sIdx + 1} som fullført`}
                    onClick={() => {
                      const nextDone = !set.completed;
                      mutateSetRows(entry.uid, (rows) =>
                        rows.map((r) => {
                          if (r.uid !== set.uid) return r;
                          if (!nextDone) return { ...r, completed: false };
                          return {
                            ...r,
                            weightKg: r.weightKg ?? prevSet?.weightKg ?? null,
                            reps: r.reps ?? prevSet?.reps ?? null,
                            completed: true
                          };
                        })
                      );
                      if (nextDone) onSetCompleted?.();
                    }}
                    className={`h-9 rounded-lg border text-sm font-bold transition active:scale-95 ${
                      set.completed
                        ? 'border-app-success bg-app-success text-brand-blue-deep'
                        : 'border-app-border/25 bg-app-surface-deep text-app-muted hover:border-app-success/60 hover:text-app-success'
                    }`}
                  >
                    ✓
                  </button>

                  <button
                    type="button"
                    aria-label={`Fjern sett ${sIdx + 1}`}
                    disabled={setRows.length <= 1}
                    onClick={() =>
                      mutateSetRows(entry.uid, (rows) => rows.filter((r) => r.uid !== set.uid))
                    }
                    className="h-9 rounded-lg text-xs text-app-muted hover:text-app-danger hover:bg-app-danger/10 disabled:opacity-20"
                  >
                    ✕
                  </button>
                </div>
              );
            })}

            <button
              type="button"
              onClick={() =>
                mutateSetRows(entry.uid, (rows) => [
                  ...rows,
                  createNextSetRow(rows, lastSets[rows.length] ?? lastSets[lastSets.length - 1] ?? null)
                ])
              }
              className="w-full rounded-lg border border-dashed border-app-border/25 py-1.5 text-xs font-medium text-app-muted hover:text-app-text hover:border-app-strength/50 transition"
            >
              + Legg til sett
            </button>
          </div>
        )}
      </div>
    );
  }

  let ssNumber = 0;

  return (
    <div className="space-y-2.5">
      {items.map((item, idx) => {
        if (item.kind === 'exercise') {
          return (
            <div key={item.uid} className="space-y-1">
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-medium text-app-muted shrink-0">#{idx + 1}</span>
                  {idx < items.length - 1 && (
                    <button
                      type="button"
                      onClick={() => onChange(groupWithNext(items, item.uid))}
                      className="text-[11px] px-1.5 py-0.5 rounded-md text-app-cardio hover:bg-app-cardio/10 whitespace-nowrap"
                      title="Slå sammen med neste til supersett"
                    >
                      + Supersett
                    </button>
                  )}
                  {supersetTargets.length > 0 && (
                    <select
                      aria-label="Legg i supersett"
                      defaultValue=""
                      onChange={(e) => {
                        if (e.target.value) {
                          onChange(moveExerciseIntoSuperset(items, item.uid, e.target.value));
                        }
                        e.target.value = '';
                      }}
                      className="text-[11px] rounded-md border border-app-border/15 bg-app-surface-deep text-app-muted px-1 py-0.5 max-w-[120px]"
                    >
                      <option value="">Inn i SS…</option>
                      {supersetTargets.map((ss, sIdx) => (
                        <option key={ss.uid} value={ss.uid}>
                          Supersett {sIdx + 1}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="flex items-center gap-0.5 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onChange(moveItem(items, item.uid, -1))}
                    aria-label="Flytt opp"
                    className="rounded-md px-1.5 py-0.5 text-xs text-app-muted hover:bg-app-hover/10 disabled:opacity-30"
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => onChange(moveItem(items, item.uid, 1))}
                    aria-label="Flytt ned"
                    className="rounded-md px-1.5 py-0.5 text-xs text-app-muted hover:bg-app-hover/10 disabled:opacity-30"
                  >
                    ▼
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange(removeItem(items, item.uid))}
                    aria-label="Fjern øvelse"
                    className="rounded-md px-1.5 py-0.5 text-xs text-app-danger hover:bg-app-danger/10"
                  >
                    ✕
                  </button>
                </div>
              </div>
              {renderEntryCard(item.entry, null, 0, 1)}
            </div>
          );
        }

        ssNumber++;
        return (
          <div
            key={item.uid}
            className="rounded-2xl border-2 border-app-cardio/40 bg-app-cardio/5 p-2.5 space-y-2"
          >
            <div className="flex items-center justify-between gap-2 px-1">
              <div className="flex items-center gap-1.5">
                <span className="text-[11px] font-bold uppercase tracking-wide text-app-cardio">
                  Supersett {ssNumber}
                </span>
                <span className="text-[11px] text-app-muted">({item.entries.length})</span>
              </div>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => onChange(ungroupSuperset(items, item.uid))}
                  className="text-[11px] px-1.5 py-0.5 rounded-md text-app-muted hover:bg-app-hover/10"
                >
                  Løs opp
                </button>
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => onChange(moveItem(items, item.uid, -1))}
                  aria-label="Flytt supersett opp"
                  className="rounded-md px-1.5 py-0.5 text-xs text-app-muted hover:bg-app-hover/10 disabled:opacity-30"
                >
                  ▲
                </button>
                <button
                  type="button"
                  disabled={idx === items.length - 1}
                  onClick={() => onChange(moveItem(items, item.uid, 1))}
                  aria-label="Flytt supersett ned"
                  className="rounded-md px-1.5 py-0.5 text-xs text-app-muted hover:bg-app-hover/10 disabled:opacity-30"
                >
                  ▼
                </button>
                <button
                  type="button"
                  onClick={() => onChange(removeItem(items, item.uid))}
                  aria-label="Fjern supersett"
                  className="rounded-md px-1.5 py-0.5 text-xs text-app-danger hover:bg-app-danger/10"
                >
                  ✕
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {item.entries.map((entry, eIdx) =>
                renderEntryCard(entry, item.uid, eIdx, item.entries.length)
              )}
            </div>

            <button
              type="button"
              onClick={() => setPickerTarget({ kind: 'add-to-superset', supersetUid: item.uid })}
              className="w-full rounded-xl border border-dashed border-app-cardio/50 py-1.5 text-xs font-medium text-app-cardio hover:bg-app-cardio/10"
            >
              + Legg til øvelse i supersett
            </button>
          </div>
        );
      })}

      <div className="grid grid-cols-2 gap-2 pt-1">
        <button
          type="button"
          onClick={() => setPickerTarget({ kind: 'single' })}
          className="btn-ghost w-full"
        >
          + Legg til øvelse
        </button>
        <button
          type="button"
          onClick={() => setPickerTarget({ kind: 'new-superset' })}
          className="btn-ghost w-full border-app-cardio/40 text-app-cardio"
        >
          + Nytt supersett
        </button>
      </div>

      <ExercisePicker
        open={pickerTarget !== null}
        title={
          pickerTarget?.kind === 'add-to-superset'
            ? 'Legg øvelse i supersett'
            : pickerTarget?.kind === 'new-superset'
              ? 'Velg første øvelse i supersett'
              : 'Legg til styrkeøvelse'
        }
        exercises={exercises}
        onClose={() => setPickerTarget(null)}
        onPick={handlePick}
        onCreateExercise={onCreateExercise}
      />
    </div>
  );
}
