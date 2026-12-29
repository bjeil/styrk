import { useState } from 'react';
import { Badge, EmptyState } from '../components/ui';
import type { BodyPart, Exercise, ExerciseType, StrengthKind, Workout } from '../lib/types';
import { countPlanExercises } from '../lib/workoutOps';
import { WorkoutEditor, type WorkoutDraft } from './WorkoutEditor';

export function WorkoutsPage({
  workouts,
  exercises,
  allExercisesById,
  onSaveWorkout,
  onDeleteWorkout,
  onStartWorkout,
  onCreateExercise
}: {
  workouts: Workout[];
  exercises: Exercise[];
  allExercisesById: Map<string, Exercise>;
  onSaveWorkout: (draft: WorkoutDraft) => Promise<void>;
  onDeleteWorkout: (id: string) => Promise<void>;
  onStartWorkout: (workout: Workout) => void;
  onCreateExercise: (input: {
    name: string;
    type: ExerciseType;
    strengthKind: StrengthKind | null;
    bodyPart: BodyPart | null;
  }) => Promise<Exercise>;
}) {
  const [editing, setEditing] = useState<WorkoutDraft | null>(null);

  if (editing) {
    return (
      <WorkoutEditor
        initial={editing}
        exercises={exercises}
        allExercisesById={allExercisesById}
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
          <p className="text-xs text-app-muted">Gjenbrukbare styrkeøkter med øvelser og supersett</p>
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
              <div
                key={w.id}
                className="card p-4 space-y-2.5 hover:border-app-strength/40 transition"
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({
                        id: w.id,
                        name: w.name,
                        description: w.description ?? '',
                        items: w.items
                      })
                    }
                    className="min-w-0 flex-1 text-left space-y-1.5"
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
                          .map((item) => {
                            const name = (id: string) => {
                              const ex = allExercisesById.get(id);
                              return ex ? (ex.deleted ? `${ex.name} (arkivert)` : ex.name) : 'Ukjent';
                            };
                            return item.kind === 'exercise'
                              ? name(item.entry.exerciseId)
                              : `[${item.entries.map((e) => name(e.exerciseId)).join(' + ')}]`;
                          })
                          .join(' · ')}
                      </p>
                    )}
                  </button>
                </div>
                <div className="flex items-center justify-end gap-2 pt-1 border-t border-app-border/10">
                  <button
                    type="button"
                    onClick={() =>
                      setEditing({
                        id: w.id,
                        name: w.name,
                        description: w.description ?? '',
                        items: w.items
                      })
                    }
                    className="btn-ghost py-1.5 px-3 text-xs"
                  >
                    Rediger
                  </button>
                  <button
                    type="button"
                    onClick={() => onStartWorkout(w)}
                    className="btn-primary py-1.5 px-3 text-xs"
                  >
                    Start økt
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
