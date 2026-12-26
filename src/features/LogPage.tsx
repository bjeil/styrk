import { useMemo, useState } from 'react';
import { parseISO } from 'date-fns';
import { Calendar } from '../components/Calendar';
import { Badge, EmptyState, Modal } from '../components/ui';
import { formatLongDate, todayIso } from '../lib/dates';
import type {
  BodyPart,
  Exercise,
  ExerciseType,
  Session,
  StrengthKind,
  Workout
} from '../lib/types';
import { countPlanExercises, deriveSessionType, flattenEntries, planToLogItems } from '../lib/workoutOps';
import { SessionEditor, type SessionDraft } from './SessionEditor';

export function LogPage({
  sessions,
  workouts,
  exercises,
  onSaveSession,
  onDeleteSession,
  onCreateExercise
}: {
  sessions: Session[];
  workouts: Workout[];
  exercises: Exercise[];
  onSaveSession: (draft: SessionDraft) => Promise<void>;
  onDeleteSession: (id: string) => Promise<void>;
  onCreateExercise: (input: {
    name: string;
    type: ExerciseType;
    strengthKind: StrengthKind | null;
    bodyPart: BodyPart | null;
  }) => Promise<Exercise>;
}) {
  const [selectedDate, setSelectedDate] = useState(todayIso());
  const [monthDate, setMonthDate] = useState(() => parseISO(todayIso()));
  const [chooserOpen, setChooserOpen] = useState(false);
  const [editing, setEditing] = useState<SessionDraft | null>(null);

  const exMap = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);

  const daySessions = useMemo(
    () =>
      sessions
        .filter((s) => !s.deleted && s.date === selectedDate)
        .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt)),
    [sessions, selectedDate]
  );

  function startCustom(type: ExerciseType = 'strength') {
    setChooserOpen(false);
    setEditing({
      date: selectedDate,
      name: '',
      type,
      typeManuallySet: true,
      workoutId: null,
      items: [],
      rating: null,
      comment: ''
    });
  }

  function startFromWorkout(workout: Workout) {
    setChooserOpen(false);
    const items = planToLogItems(workout);
    setEditing({
      date: selectedDate,
      name: workout.name,
      type: deriveSessionType(items, exMap),
      typeManuallySet: false,
      workoutId: workout.id,
      items,
      rating: null,
      comment: ''
    });
  }

  function startEdit(session: Session) {
    setEditing({
      id: session.id,
      date: session.date,
      name: session.name,
      type: session.type,
      typeManuallySet: true,
      workoutId: session.workoutId,
      items: session.items,
      rating: session.rating,
      comment: session.comment
    });
  }

  if (editing) {
    return (
      <SessionEditor
        initial={editing}
        exercises={exercises}
        sessions={sessions}
        onSave={async (draft) => {
          await onSaveSession(draft);
          setSelectedDate(draft.date);
          setMonthDate(parseISO(draft.date));
          setEditing(null);
        }}
        onDelete={
          editing.id
            ? async () => {
                await onDeleteSession(editing.id!);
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
      <Calendar
        monthDate={monthDate}
        selectedDate={selectedDate}
        sessions={sessions}
        onSelectDate={(iso) => {
          setSelectedDate(iso);
          setMonthDate(parseISO(iso));
        }}
        onChangeMonth={setMonthDate}
      />

      <div className="flex items-center justify-between gap-2 px-1">
        <div>
          <h2 className="text-base font-bold text-app-text">{formatLongDate(selectedDate)}</h2>
          <p className="text-xs text-app-muted">
            {daySessions.length === 0
              ? 'Ingen økter logget denne dagen'
              : `${daySessions.length} ${daySessions.length === 1 ? 'økt' : 'økter'} logget`}
          </p>
        </div>
        <button type="button" onClick={() => setChooserOpen(true)} className="btn-primary">
          + Ny økt
        </button>
      </div>

      {daySessions.length === 0 ? (
        <EmptyState
          title="Ingen økt ennå"
          description="Velg en planlagt økt eller logg en egendefinert styrke- eller cardioøkt."
          action={
            <button type="button" onClick={() => setChooserOpen(true)} className="btn-primary">
              Logg økt for denne dagen
            </button>
          }
        />
      ) : (
        <div className="space-y-2.5">
          {daySessions.map((session) => {
            const entries = flattenEntries(session.items);
            return (
              <button
                key={session.id}
                type="button"
                onClick={() => startEdit(session)}
                className="card w-full p-4 text-left hover:border-app-strength/40 transition space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-app-text truncate">{session.name}</div>
                    <div className="text-xs text-app-muted">
                      {entries.length} {entries.length === 1 ? 'øvelse' : 'øvelser'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Badge tone={session.type === 'cardio' ? 'cardio' : 'strength'}>
                      {session.type === 'cardio' ? 'Cardio' : 'Styrke'}
                    </Badge>
                    {session.rating != null && <Badge tone="neutral">{session.rating}/10</Badge>}
                  </div>
                </div>
                {entries.length > 0 && (
                  <p className="text-xs text-app-muted line-clamp-2">
                    {entries.map((e) => exMap.get(e.exerciseId)?.name ?? 'Ukjent').join(' · ')}
                  </p>
                )}
                {session.comment && (
                  <p className="text-xs text-app-text/80 italic line-clamp-1">«{session.comment}»</p>
                )}
              </button>
            );
          })}
        </div>
      )}

      <Modal
        open={chooserOpen}
        title={`Ny økt – ${formatLongDate(selectedDate)}`}
        onClose={() => setChooserOpen(false)}
      >
        <div className="space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => startCustom('strength')} className="btn-ghost py-3">
              + Egendefinert styrke
            </button>
            <button
              type="button"
              onClick={() => startCustom('cardio')}
              className="btn-ghost py-3 border-app-cardio/40 text-app-cardio"
            >
              + Egendefinert cardio
            </button>
          </div>

          <div className="pt-1">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-app-muted mb-2">
              Fra planlagt økt
            </h3>
            {workouts.length === 0 ? (
              <p className="text-sm text-app-muted">
                Ingen planlagte økter ennå. Lag en under fanen «Økter».
              </p>
            ) : (
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {workouts.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => startFromWorkout(w)}
                    className="w-full rounded-xl border border-app-border/15 bg-app-surface-deep px-3 py-2.5 text-left hover:border-app-strength/50 transition"
                  >
                    <div className="text-sm font-semibold text-app-text">{w.name}</div>
                    <div className="text-xs text-app-muted">
                      {countPlanExercises(w.items)} øvelser
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
}
