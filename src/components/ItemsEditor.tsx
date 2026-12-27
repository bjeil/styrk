import { useState } from 'react';
import { formatLastPerformance, lastPerformance } from '../lib/history';
import {
  BODY_PART_LABELS,
  type BodyPart,
  type Exercise,
  type ExerciseType,
  type LoggedExercise,
  type LogItem,
  type PlanExercise,
  type PlanItem,
  type Session,
  type StrengthKind
} from '../lib/types';
import {
  addEntryToSuperset,
  addSingleItem,
  addSupersetItem,
  createLoggedExercise,
  createPlanExercise,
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

type AnyEntry = PlanExercise & Partial<LoggedExercise>;
type AnyItem =
  | { kind: 'exercise'; uid: string; entry: AnyEntry }
  | { kind: 'superset'; uid: string; entries: AnyEntry[] };

type PickerTarget =
  | { kind: 'single' }
  | { kind: 'new-superset' }
  | { kind: 'add-to-superset'; supersetUid: string };

export function ItemsEditor({
  mode,
  items,
  exercises,
  sessions = [],
  sessionDate = '',
  excludeSessionId,
  onChange,
  onCreateExercise
}: {
  mode: 'plan' | 'log';
  items: PlanItem[] | LogItem[];
  exercises: Exercise[];
  sessions?: Session[];
  sessionDate?: string;
  excludeSessionId?: string;
  onChange: (next: any[]) => void;
  onCreateExercise: (input: {
    name: string;
    type: ExerciseType;
    strengthKind: StrengthKind | null;
    bodyPart: BodyPart | null;
  }) => Promise<Exercise>;
}) {
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const [durationUnits, setDurationUnits] = useState<Record<string, 'min' | 'hr'>>({});
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const list = items as AnyItem[];

  const supersetTargets = list.filter((i) => i.kind === 'superset');

  function makeEntry(exerciseId: string): AnyEntry {
    return mode === 'log' ? createLoggedExercise(exerciseId) : createPlanExercise(exerciseId);
  }

  function handlePick(exercise: Exercise) {
    if (!pickerTarget) return;
    const entry = makeEntry(exercise.id);
    if (pickerTarget.kind === 'single') {
      onChange(addSingleItem(list, entry));
    } else if (pickerTarget.kind === 'new-superset') {
      onChange(addSupersetItem(list, [entry]));
    } else {
      onChange(addEntryToSuperset(list, pickerTarget.supersetUid, entry));
    }
    setPickerTarget(null);
  }

  function renderEntryCard(
    entry: AnyEntry,
    parentSupersetUid: string | null,
    entryIndex: number,
    entryCount: number
  ) {
    const ex = exMap.get(entry.exerciseId);
    const isCardio = ex?.type === 'cardio';
    const lastPerf =
      mode === 'log' && sessionDate
        ? lastPerformance(sessions, entry.exerciseId, sessionDate, excludeSessionId)
        : null;
    const hasLastValues =
      lastPerf != null &&
      (isCardio
        ? lastPerf.durationMin != null || lastPerf.intensity != null
        : lastPerf.sets != null || lastPerf.reps != null || lastPerf.weightKg != null);
    const unit = durationUnits[entry.uid] ?? 'min';

    const displayDuration =
      entry.durationMin == null
        ? null
        : unit === 'hr'
          ? Math.round((entry.durationMin / 60) * 100) / 100
          : entry.durationMin;

    const lastDurationPlaceholder =
      lastPerf?.durationMin == null
        ? unit === 'hr'
          ? '1'
          : '45'
        : unit === 'hr'
          ? String(Math.round((lastPerf.durationMin / 60) * 100) / 100)
          : String(lastPerf.durationMin);

    function applyLastPerformance() {
      if (!lastPerf) return;
      if (isCardio) {
        onChange(
          updateEntry(list, entry.uid, (e) => ({
            ...e,
            durationMin: lastPerf.durationMin ?? e.durationMin,
            intensity: lastPerf.intensity ?? e.intensity
          }))
        );
      } else {
        onChange(
          updateEntry(list, entry.uid, (e) => ({
            ...e,
            sets: lastPerf.sets ?? e.sets,
            reps: lastPerf.reps ?? e.reps,
            weightKg: lastPerf.weightKg ?? e.weightKg
          }))
        );
      }
    }

    return (
      <div
        key={entry.uid}
        className={`rounded-xl border border-app-border/15 p-3 space-y-2 ${
          parentSupersetUid ? 'bg-app-surface-deep/70' : 'bg-app-surface'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-sm font-semibold text-app-text truncate">
                {ex?.name ?? 'Ukjent øvelse'}
              </span>
              <Badge tone={isCardio ? 'cardio' : 'strength'} className="py-0.5 text-[10px]">
                {isCardio ? 'Cardio' : ex?.bodyPart ? BODY_PART_LABELS[ex.bodyPart] : 'Styrke'}
              </Badge>
            </div>
            {mode === 'log' && (
              <div className="flex items-center flex-wrap gap-1.5 mt-0.5">
                <p className="text-[11px] text-app-muted">
                  {formatLastPerformance(lastPerf, Boolean(isCardio))}
                </p>
                {hasLastValues && (
                  <button
                    type="button"
                    onClick={applyLastPerformance}
                    aria-label="Bruk forrige verdier"
                    className={`rounded-md border px-1.5 py-0.5 text-[10px] font-semibold transition ${
                      isCardio
                        ? 'border-app-cardio/40 text-app-cardio hover:bg-app-cardio/10'
                        : 'border-app-strength/40 text-app-strength hover:bg-app-strength/10'
                    }`}
                  >
                    Bruk forrige
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 shrink-0">
            {parentSupersetUid && (
              <>
                <button
                  type="button"
                  disabled={entryIndex === 0}
                  onClick={() => onChange(moveEntryInSuperset(list, parentSupersetUid, entry.uid, -1))}
                  aria-label="Flytt øvelse opp i supersett"
                  className="rounded-lg px-1.5 py-1 text-xs text-app-muted hover:bg-app-hover/10 disabled:opacity-30"
                >
                  ▲
                </button>
                <button
                  type="button"
                  disabled={entryIndex === entryCount - 1}
                  onClick={() => onChange(moveEntryInSuperset(list, parentSupersetUid, entry.uid, 1))}
                  aria-label="Flytt øvelse ned i supersett"
                  className="rounded-lg px-1.5 py-1 text-xs text-app-muted hover:bg-app-hover/10 disabled:opacity-30"
                >
                  ▼
                </button>
                <button
                  type="button"
                  onClick={() => onChange(pullEntryOutOfSuperset(list, parentSupersetUid, entry.uid))}
                  title="Ta ut av supersett"
                  aria-label="Ta øvelse ut av supersett"
                  className="rounded-lg px-1.5 py-1 text-xs text-app-muted hover:bg-app-hover/10"
                >
                  ↗
                </button>
                <button
                  type="button"
                  onClick={() => onChange(removeEntryFromSuperset(list, parentSupersetUid, entry.uid))}
                  aria-label="Fjern øvelse fra supersett"
                  className="rounded-lg px-1.5 py-1 text-xs text-app-danger hover:bg-app-danger/10"
                >
                  ✕
                </button>
              </>
            )}
          </div>
        </div>

        {/* Inputfelter */}
        {mode === 'plan' ? (
          isCardio ? (
            <p className="text-[11px] text-app-muted">Sett og reps gjelder ikke for cardioøvelser.</p>
          ) : (
            <div className="grid grid-cols-2 gap-2">
              <NumberInput
                label="Sett (valgfritt)"
                placeholder="f.eks. 3"
                min={0}
                step={1}
                value={entry.sets}
                onChange={(v) =>
                  onChange(updateEntry(list, entry.uid, (e) => ({ ...e, sets: v })))
                }
              />
              <NumberInput
                label="Reps (valgfritt)"
                placeholder="f.eks. 10"
                min={0}
                step={1}
                value={entry.reps}
                onChange={(v) =>
                  onChange(updateEntry(list, entry.uid, (e) => ({ ...e, reps: v })))
                }
              />
            </div>
          )
        ) : isCardio ? (
          <div className="grid grid-cols-12 gap-2 items-end">
            <div className="col-span-5">
              <NumberInput
                label={`Tid (${unit === 'hr' ? 'timer' : 'min'})`}
                placeholder={lastDurationPlaceholder}
                min={0}
                step={unit === 'hr' ? '0.25' : '1'}
                value={displayDuration}
                onChange={(v) => {
                  const mins =
                    v == null ? null : unit === 'hr' ? Math.round(v * 60 * 10) / 10 : v;
                  onChange(updateEntry(list, entry.uid, (e) => ({ ...e, durationMin: mins })));
                }}
              />
            </div>
            <div className="col-span-3">
              <div className="flex rounded-xl border border-app-border/20 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setDurationUnits((prev) => ({ ...prev, [entry.uid]: 'min' }))}
                  className={`flex-1 py-1.5 text-[11px] font-medium ${
                    unit === 'min' ? 'bg-app-cardio text-brand-blue-deep font-semibold' : 'text-app-muted'
                  }`}
                >
                  min
                </button>
                <button
                  type="button"
                  onClick={() => setDurationUnits((prev) => ({ ...prev, [entry.uid]: 'hr' }))}
                  className={`flex-1 py-1.5 text-[11px] font-medium ${
                    unit === 'hr' ? 'bg-app-cardio text-brand-blue-deep font-semibold' : 'text-app-muted'
                  }`}
                >
                  t
                </button>
              </div>
            </div>
            <div className="col-span-4">
              <NumberInput
                label="Intensitet (1–10)"
                placeholder={lastPerf?.intensity != null ? String(lastPerf.intensity) : '7'}
                min={1}
                step={1}
                value={entry.intensity}
                onChange={(v) => {
                  const clamped = v == null ? null : Math.max(1, Math.min(10, Math.round(v)));
                  onChange(updateEntry(list, entry.uid, (e) => ({ ...e, intensity: clamped })));
                }}
              />
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-3 gap-2">
            <NumberInput
              label="Sett"
              placeholder={lastPerf?.sets != null ? String(lastPerf.sets) : '3'}
              min={0}
              step={1}
              value={entry.sets}
              onChange={(v) =>
                onChange(updateEntry(list, entry.uid, (e) => ({ ...e, sets: v })))
              }
            />
            <NumberInput
              label="Reps"
              placeholder={lastPerf?.reps != null ? String(lastPerf.reps) : '8'}
              min={0}
              step={1}
              value={entry.reps}
              onChange={(v) =>
                onChange(updateEntry(list, entry.uid, (e) => ({ ...e, reps: v })))
              }
            />
            <NumberInput
              label="Vekt (kg)"
              placeholder={lastPerf?.weightKg != null ? String(lastPerf.weightKg) : '60'}
              min={0}
              step="0.5"
              value={entry.weightKg}
              onChange={(v) =>
                onChange(updateEntry(list, entry.uid, (e) => ({ ...e, weightKg: v })))
              }
            />
          </div>
        )}
      </div>
    );
  }

  let ssNumber = 0;

  return (
    <div className="space-y-2.5">
      {list.map((item, idx) => {
        if (item.kind === 'exercise') {
          return (
            <div key={item.uid} className="space-y-1">
              <div className="flex items-center justify-between gap-2 px-1">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-[11px] font-medium text-app-muted shrink-0">#{idx + 1}</span>
                  {idx < list.length - 1 && (
                    <button
                      type="button"
                      onClick={() => onChange(groupWithNext(list, item.uid))}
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
                          onChange(moveExerciseIntoSuperset(list, item.uid, e.target.value));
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
                    onClick={() => onChange(moveItem(list, item.uid, -1))}
                    aria-label="Flytt opp"
                    className="rounded-md px-1.5 py-0.5 text-xs text-app-muted hover:bg-app-hover/10 disabled:opacity-30"
                  >
                    ▲
                  </button>
                  <button
                    type="button"
                    disabled={idx === list.length - 1}
                    onClick={() => onChange(moveItem(list, item.uid, 1))}
                    aria-label="Flytt ned"
                    className="rounded-md px-1.5 py-0.5 text-xs text-app-muted hover:bg-app-hover/10 disabled:opacity-30"
                  >
                    ▼
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange(removeItem(list, item.uid))}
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
                  onClick={() => onChange(ungroupSuperset(list, item.uid))}
                  className="text-[11px] px-1.5 py-0.5 rounded-md text-app-muted hover:bg-app-hover/10"
                >
                  Løs opp
                </button>
                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => onChange(moveItem(list, item.uid, -1))}
                  aria-label="Flytt supersett opp"
                  className="rounded-md px-1.5 py-0.5 text-xs text-app-muted hover:bg-app-hover/10 disabled:opacity-30"
                >
                  ▲
                </button>
                <button
                  type="button"
                  disabled={idx === list.length - 1}
                  onClick={() => onChange(moveItem(list, item.uid, 1))}
                  aria-label="Flytt supersett ned"
                  className="rounded-md px-1.5 py-0.5 text-xs text-app-muted hover:bg-app-hover/10 disabled:opacity-30"
                >
                  ▼
                </button>
                <button
                  type="button"
                  onClick={() => onChange(removeItem(list, item.uid))}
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
              onClick={() =>
                setPickerTarget({ kind: 'add-to-superset', supersetUid: item.uid })
              }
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
              : 'Legg til øvelse'
        }
        exercises={exercises}
        onClose={() => setPickerTarget(null)}
        onPick={handlePick}
        onCreateExercise={onCreateExercise}
      />
    </div>
  );
}
