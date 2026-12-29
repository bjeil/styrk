import { useMemo, useState } from 'react';
import {
  BODY_PART_LABELS,
  type BodyPart,
  type Exercise,
  type ExerciseType,
  type PlanExercise,
  type PlanItem,
  type StrengthKind
} from '../lib/types';
import {
  addEntryToSuperset,
  addSingleItem,
  addSupersetItem,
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

type PickerTarget =
  | { kind: 'single' }
  | { kind: 'new-superset' }
  | { kind: 'add-to-superset'; supersetUid: string };

export function PlanItemsEditor({
  items,
  exercises,
  allExercisesById,
  onChange,
  onCreateExercise
}: {
  items: PlanItem[];
  exercises: Exercise[];
  allExercisesById?: Map<string, Exercise>;
  onChange: (next: PlanItem[]) => void;
  onCreateExercise: (input: {
    name: string;
    type: ExerciseType;
    strengthKind: StrengthKind | null;
    bodyPart: BodyPart | null;
  }) => Promise<Exercise>;
}) {
  const [pickerTarget, setPickerTarget] = useState<PickerTarget | null>(null);
  const exMap = useMemo(
    () => allExercisesById ?? new Map(exercises.map((e) => [e.id, e])),
    [allExercisesById, exercises]
  );

  const supersetTargets = useMemo(
    () => items.filter((i): i is Extract<PlanItem, { kind: 'superset' }> => i.kind === 'superset'),
    [items]
  );

  function handlePick(exercise: Exercise) {
    if (!pickerTarget) return;
    const entry = createPlanExercise(exercise.id);
    if (pickerTarget.kind === 'single') {
      onChange(addSingleItem(items, entry));
    } else if (pickerTarget.kind === 'new-superset') {
      onChange(addSupersetItem(items, [entry]));
    } else {
      onChange(addEntryToSuperset(items, pickerTarget.supersetUid, entry));
    }
    setPickerTarget(null);
  }

  function renderEntryCard(
    entry: PlanExercise,
    parentSupersetUid: string | null,
    entryIndex: number,
    entryCount: number
  ) {
    const ex = exMap.get(entry.exerciseId);
    const isCardio = ex?.type === 'cardio';
    const label = ex ? (ex.deleted ? `${ex.name} (arkivert)` : ex.name) : 'Ukjent øvelse';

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
              <span className="text-sm font-semibold text-app-text truncate">{label}</span>
              <Badge tone={isCardio ? 'cardio' : 'strength'} className="py-0.5 text-[10px]">
                {isCardio ? 'Cardio' : ex?.bodyPart ? BODY_PART_LABELS[ex.bodyPart] : 'Styrke'}
              </Badge>
            </div>
            {ex?.notes && <p className="text-[11px] text-app-muted mt-0.5">{ex.notes}</p>}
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
          <p className="text-[11px] text-app-muted">
            Eldre cardioøvelse. Nye cardioøkter logges direkte som Cardioøkt under Logg.
          </p>
        ) : (
          <div className="grid grid-cols-2 gap-2">
            <NumberInput
              label="Sett (valgfritt)"
              placeholder="f.eks. 3"
              min={0}
              integer
              value={entry.sets}
              onChange={(v) => onChange(updateEntry(items, entry.uid, (e) => ({ ...e, sets: v })))}
            />
            <NumberInput
              label="Reps (valgfritt)"
              placeholder="f.eks. 10"
              min={0}
              integer
              value={entry.reps}
              onChange={(v) => onChange(updateEntry(items, entry.uid, (e) => ({ ...e, reps: v })))}
            />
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
