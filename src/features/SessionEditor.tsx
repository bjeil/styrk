import { useMemo, useState } from 'react';
import { ItemsEditor } from '../components/ItemsEditor';
import { RatingPicker } from '../components/RatingPicker';
import type {
  BodyPart,
  Exercise,
  ExerciseType,
  LogItem,
  Session,
  StrengthKind
} from '../lib/types';
import { deriveSessionType } from '../lib/workoutOps';

export interface SessionDraft {
  id?: string;
  date: string;
  name: string;
  type: ExerciseType;
  typeManuallySet: boolean;
  workoutId: string | null;
  items: LogItem[];
  rating: number | null;
  comment: string;
}

export function SessionEditor({
  initial,
  exercises,
  sessions,
  onSave,
  onDelete,
  onCancel,
  onCreateExercise
}: {
  initial: SessionDraft;
  exercises: Exercise[];
  sessions: Session[];
  onSave: (draft: SessionDraft) => Promise<void>;
  onDelete?: () => Promise<void>;
  onCancel: () => void;
  onCreateExercise: (input: {
    name: string;
    type: ExerciseType;
    strengthKind: StrengthKind | null;
    bodyPart: BodyPart | null;
  }) => Promise<Exercise>;
}) {
  const [draft, setDraft] = useState<SessionDraft>(initial);
  const [saving, setSaving] = useState(false);

  const exMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);

  function handleItemsChange(nextItems: LogItem[]) {
    setDraft((prev) => ({
      ...prev,
      items: nextItems,
      type: prev.typeManuallySet ? prev.type : deriveSessionType(nextItems, exMap)
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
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
          {draft.id ? 'Rediger økt' : 'Logg økt'}
        </h2>
        <div className="w-16" />
      </div>

      <div className="card p-4 space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label htmlFor="session-date" className="block text-xs font-medium text-app-muted mb-1">
              Dato
            </label>
            <input
              id="session-date"
              type="date"
              className="input-field"
              value={draft.date}
              onChange={(e) => setDraft((p) => ({ ...p, date: e.target.value }))}
              required
            />
          </div>
          <div>
            <label htmlFor="session-name" className="block text-xs font-medium text-app-muted mb-1">
              Navn på økt
            </label>
            <input
              id="session-name"
              type="text"
              className="input-field"
              value={draft.name}
              onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
              placeholder={draft.type === 'cardio' ? 'Cardioøkt' : 'Styrkeøkt'}
            />
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-app-muted mb-1">Økttype</span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setDraft((p) => ({ ...p, type: 'strength', typeManuallySet: true }))}
              className={`rounded-xl py-2 text-sm font-semibold border transition ${
                draft.type === 'strength'
                  ? 'border-app-strength bg-app-strength/20 text-app-strength'
                  : 'border-app-border/20 text-app-muted'
              }`}
            >
              Styrke
            </button>
            <button
              type="button"
              onClick={() => setDraft((p) => ({ ...p, type: 'cardio', typeManuallySet: true }))}
              className={`rounded-xl py-2 text-sm font-semibold border transition ${
                draft.type === 'cardio'
                  ? 'border-app-cardio bg-app-cardio/20 text-app-cardio'
                  : 'border-app-border/20 text-app-muted'
              }`}
            >
              Cardio
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h3 className="text-sm font-semibold text-app-text">Øvelser</h3>
          {draft.workoutId && (
            <span className="text-[11px] text-app-muted">Tilpass fritt uten å endre planen</span>
          )}
        </div>
        <ItemsEditor
          mode="log"
          items={draft.items}
          exercises={exercises}
          sessions={sessions}
          sessionDate={draft.date}
          excludeSessionId={draft.id}
          onChange={handleItemsChange}
          onCreateExercise={onCreateExercise}
        />
      </div>

      <div className="card p-4 space-y-3">
        <RatingPicker
          value={draft.rating}
          onChange={(rating) => setDraft((p) => ({ ...p, rating }))}
          label="Vurdering av økten (1–10)"
        />

        <div>
          <label htmlFor="session-comment" className="block text-xs font-medium text-app-muted mb-1">
            Kommentar
          </label>
          <textarea
            id="session-comment"
            rows={3}
            className="input-field resize-none"
            value={draft.comment}
            onChange={(e) => setDraft((p) => ({ ...p, comment: e.target.value }))}
            placeholder="Hvordan kjentes økten?"
          />
        </div>
      </div>

      <div className="flex gap-2">
        {onDelete && (
          <button
            type="button"
            onClick={async () => {
              if (window.confirm('Slette denne økten?')) {
                await onDelete();
              }
            }}
            className="btn-danger"
          >
            Slett
          </button>
        )}
        <button type="submit" disabled={saving} className="btn-primary flex-1 py-3">
          {saving ? 'Lagrer…' : 'Lagre økt'}
        </button>
      </div>
    </form>
  );
}
