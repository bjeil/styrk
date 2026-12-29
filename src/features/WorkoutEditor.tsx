import { useState } from 'react';
import { PlanItemsEditor } from '../components/PlanItemsEditor';
import type { BodyPart, Exercise, ExerciseType, PlanItem, StrengthKind } from '../lib/types';

export interface WorkoutDraft {
  id?: string;
  name: string;
  description?: string;
  items: PlanItem[];
}

export function WorkoutEditor({
  initial,
  exercises,
  allExercisesById,
  onSave,
  onDelete,
  onCancel,
  onCreateExercise
}: {
  initial: WorkoutDraft;
  exercises: Exercise[];
  allExercisesById?: Map<string, Exercise>;
  onSave: (draft: WorkoutDraft) => Promise<void>;
  onDelete?: () => Promise<void>;
  onCancel: () => void;
  onCreateExercise: (input: {
    name: string;
    type: ExerciseType;
    strengthKind: StrengthKind | null;
    bodyPart: BodyPart | null;
  }) => Promise<Exercise>;
}) {
  const [draft, setDraft] = useState<WorkoutDraft>(initial);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!draft.name.trim() || saving) return;
    setSaving(true);
    try {
      await onSave(draft);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 pb-6">
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onCancel} className="btn-ghost px-3 py-1.5 text-xs">
          ← Tilbake
        </button>
        <h2 className="text-base font-bold text-app-text">
          {draft.id ? 'Rediger øktplan' : 'Ny øktplan'}
        </h2>
        <div className="w-16" />
      </div>

      <div className="card p-4 space-y-3">
        <div>
          <label htmlFor="workout-name" className="block text-xs font-medium text-app-muted mb-1">
            Navn på øktplan
          </label>
          <input
            id="workout-name"
            type="text"
            className="input-field"
            value={draft.name}
            onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
            placeholder="F.eks. Helkropp A"
            required
          />
        </div>
        <div>
          <label htmlFor="workout-description" className="block text-xs font-medium text-app-muted mb-1">
            Beskrivelse (valgfritt)
          </label>
          <textarea
            id="workout-description"
            rows={2}
            className="input-field resize-none"
            value={draft.description ?? ''}
            onChange={(e) => setDraft((p) => ({ ...p, description: e.target.value }))}
            placeholder="F.eks. fokus, oppvarming eller pausetider"
          />
        </div>
      </div>

      <div className="space-y-2">
        <h3 className="text-sm font-semibold text-app-text px-1">Øvelser og supersett</h3>
        <PlanItemsEditor
          items={draft.items}
          exercises={exercises}
          allExercisesById={allExercisesById}
          onChange={(items) => setDraft((p) => ({ ...p, items }))}
          onCreateExercise={onCreateExercise}
        />
      </div>

      <div className="flex gap-2">
        {onDelete && (
          <button
            type="button"
            onClick={async () => {
              if (window.confirm('Slette denne øktplanen?')) {
                await onDelete();
              }
            }}
            className="btn-danger"
          >
            Slett
          </button>
        )}
        <button type="submit" disabled={!draft.name.trim() || saving} className="btn-primary flex-1 py-3">
          {saving ? 'Lagrer…' : 'Lagre øktplan'}
        </button>
      </div>
    </form>
  );
}
