import { useMemo, useState } from 'react';
import { Badge, EmptyState } from '../components/ui';
import type { BodyPart, Exercise, ExerciseType, StrengthKind, Workout } from '../lib/types';
import { countPlanExercises } from '../lib/workoutOps';
import { WorkoutEditor, type WorkoutDraft } from './WorkoutEditor';

export function WorkoutsPage({
  workouts,
  exercises,
  onSaveWorkout,
  onDeleteWorkout,
  onCreateExercise
}: {
  workouts: Workout[];
  exercises: Exercise[];
  onSaveWorkout: (draft: WorkoutDraft) => Promise<void>;
  onDeleteWorkout: (id: string) => Promise<void>;
  onCreateExercise: (input: {
    name: string;
    type: ExerciseType;
    strengthKind: StrengthKind | null;
    bodyPart: BodyPart | null;
  }) => Promise<Exercise>;
}) {
  const [editing, setEditing] = useState<WorkoutDraft | null>(null);
  const exMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);

  if (editing) {
    return (
      <WorkoutEditor
        initial={editing}
        exercises={exercises}
        onSave={async (draft) => {
          await onSaveWorkout(draft);
          setEditing(null);
        }}
        onDelete={
          editing.id
            ? async () => {
                await onDeleteWorkout(editing.id!);
                setEditing(null);
              }
            : undefined
        }
        onCancel={() => setEditing(null)}
        onCreateExercise={onCreateExercise}
      />
    );
  }

  return (
    <div className="space-y-4 pb-4">
      <div className="flex items-center justify-between gap-2 px-1">
        <div>
          <h2 className="text-lg font-bold text-app-text">Planlagte økter</h2>
          <p className="text-xs text-app-muted">Gjenbrukbare økter med øvelser og supersett</p>
        </div>
        <button
          type="button"
          onClick={() => setEditing({ name: '', description: '', items: [] })}
          className="btn-primary"
        >
          + Ny plan
        </button>
      </div>

      {workouts.length === 0 ? (
        <EmptyState
          title="Ingen planlagte økter"
          description="Lag en øktplan med øvelser og eventuelle supersett for rask logging."
          action={
            <button
              type="button"
              onClick={() => setEditing({ name: '', description: '', items: [] })}
              className="btn-primary"
            >
              Lag første øktplan
            </button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {workouts.map((w) => {
            const supersetCount = w.items.filter((i) => i.kind === 'superset').length;
            return (
              <button
                key={w.id}
                type="button"
                onClick={() =>
                  setEditing({
                    id: w.id,
                    name: w.name,
                    description: w.description ?? '',
                    items: w.items
                  })
                }
                className="card w-full p-4 text-left hover:border-app-strength/40 transition space-y-2"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-app-text truncate">{w.name}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Badge tone="neutral">{countPlanExercises(w.items)} øvelser</Badge>
                    {supersetCount > 0 && <Badge tone="cardio">{supersetCount} ss</Badge>}
                  </div>
                </div>
                {w.description && (
                  <p className="text-xs text-app-text/80 line-clamp-2">{w.description}</p>
                )}
                {w.items.length > 0 && (
                  <p className="text-xs text-app-muted line-clamp-2">
                    {w.items
                      .map((item) =>
                        item.kind === 'exercise'
                          ? exMap.get(item.entry.exerciseId)?.name ?? 'Ukjent'
                          : `[${item.entries.map((e) => exMap.get(e.exerciseId)?.name ?? '?').join(' + ')}]`
                      )
                      .join(' · ')}
                  </p>
                )}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
