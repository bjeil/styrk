import { useEffect, useMemo, useState } from 'react';
import { RatingPicker } from '../components/RatingPicker';
import { RestTimer } from '../components/RestTimer';
import { StrengthLogEditor } from '../components/StrengthLogEditor';
import { NumberInput } from '../components/ui';
import {
  formatLastCardio,
  getRecentCardioActivities,
  lastCardioByActivity
} from '../lib/cardio';
import { formatElapsedMinutes, type ActiveSessionDraft } from '../lib/draft';
import { kvGet, kvSet } from '../lib/db';
import type {
  BodyPart,
  CardioDetails,
  Exercise,
  ExerciseType,
  LogItem,
  Session,
  StrengthKind,
  Workout
} from '../lib/types';
import { deriveSessionType, itemsStructureSignature } from '../lib/workoutOps';

export type SessionDraft = ActiveSessionDraft;

const REST_PREF_KEY = 'prefs:restTimer';

export function SessionEditor({
  draft,
  onChange,
  exercises,
  allExercisesById,
  workouts,
  sessions,
  draftSavedAt,
  onSave,
  onDelete,
  onDiscard,
  onMinimize,
  onCreateExercise
}: {
  draft: SessionDraft;
  onChange: (updater: (prev: SessionDraft) => SessionDraft) => void;
  exercises: Exercise[];
  allExercisesById: Map<string, Exercise>;
  workouts: Workout[];
  sessions: Session[];
  draftSavedAt: string | null;
  onSave: (draft: SessionDraft, options?: { updateWorkoutPlan?: boolean }) => Promise<void>;
  onDelete?: () => Promise<void>;
  onDiscard: () => void;
  onMinimize: () => void;
  onCreateExercise: (input: {
    name: string;
    type: ExerciseType;
    strengthKind: StrengthKind | null;
    bodyPart: BodyPart | null;
  }) => Promise<Exercise>;
}) {
  const [saving, setSaving] = useState(false);
  const [durationUnit, setDurationUnit] = useState<'min' | 'hr'>('min');
  const [updatePlan, setUpdatePlan] = useState(false);
  const [elapsed, setElapsed] = useState(() => formatElapsedMinutes(draft.startedAt));
  const [restDuration, setRestDuration] = useState(90);
  const [restAutoStart, setRestAutoStart] = useState(true);
  const [restTriggerId, setRestTriggerId] = useState(0);

  useEffect(() => {
    void kvGet<{ durationSec?: number; autoStart?: boolean }>(REST_PREF_KEY).then((prefs) => {
      if (prefs?.durationSec && prefs.durationSec > 0) setRestDuration(prefs.durationSec);
      if (typeof prefs?.autoStart === 'boolean') setRestAutoStart(prefs.autoStart);
    });
  }, []);

  useEffect(() => {
    if (draft.id) return;
    const tick = () => setElapsed(formatElapsedMinutes(draft.startedAt));
    tick();
    const id = setInterval(tick, 30_000);
    return () => clearInterval(id);
  }, [draft.startedAt, draft.id]);

  const sourceWorkout = useMemo(
    () => (draft.workoutId ? workouts.find((w) => w.id === draft.workoutId) ?? null : null),
    [draft.workoutId, workouts]
  );

  const planStructureChanged = useMemo(() => {
    if (!sourceWorkout || draft.type !== 'strength') return false;
    return itemsStructureSignature(draft.items) !== itemsStructureSignature(sourceWorkout.items);
  }, [sourceWorkout, draft.items, draft.type]);

  const recentCardioActivities = useMemo(
    () => getRecentCardioActivities(sessions, allExercisesById),
    [sessions, allExercisesById]
  );

  const cardioState: CardioDetails = draft.cardio ?? {
    activity: draft.name || '',
    durationMin: null,
    intensity: null,
    distanceKm: null
  };

  const lastCardio = useMemo(
    () =>
      draft.type === 'cardio'
        ? lastCardioByActivity(
            sessions,
            cardioState.activity,
            draft.date,
            draft.id,
            allExercisesById
          )
        : null,
    [draft.type, sessions, cardioState.activity, draft.date, draft.id, allExercisesById]
  );

  const displayDuration =
    cardioState.durationMin == null
      ? null
      : durationUnit === 'hr'
        ? Math.round((cardioState.durationMin / 60) * 100) / 100
        : cardioState.durationMin;

  const durationPlaceholder =
    lastCardio?.durationMin == null
      ? durationUnit === 'hr'
        ? '1'
        : '45'
      : durationUnit === 'hr'
        ? String(Math.round((lastCardio.durationMin / 60) * 100) / 100).replace('.', ',')
        : String(lastCardio.durationMin).replace('.', ',');

  function updateCardio(patch: Partial<CardioDetails>) {
    onChange((prev) => {
      const current: CardioDetails = prev.cardio ?? {
        activity: prev.name || '',
        durationMin: null,
        intensity: null,
        distanceKm: null
      };
      const next = { ...current, ...patch };
      return {
        ...prev,
        cardio: next,
        name: patch.activity !== undefined ? patch.activity : prev.name
      };
    });
  }

  function handleItemsChange(nextItems: LogItem[]) {
    onChange((prev) => ({
      ...prev,
      items: nextItems,
      type: prev.typeManuallySet ? prev.type : deriveSessionType(nextItems, allExercisesById)
    }));
  }

  function saveRestPrefs(durationSec: number, autoStart: boolean) {
    setRestDuration(durationSec);
    setRestAutoStart(autoStart);
    void kvSet(REST_PREF_KEY, { durationSec, autoStart });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    try {
      await onSave(draft, { updateWorkoutPlan: planStructureChanged && updatePlan });
    } finally {
      setSaving(false);
    }
  }

  const savedLabel = draftSavedAt
    ? `Kladd lagret ${new Date(draftSavedAt).toLocaleTimeString('nb-NO', {
        hour: '2-digit',
        minute: '2-digit'
      })}`
    : 'Lagres automatisk';

  return (
    <form onSubmit={handleSubmit} className="space-y-4 pb-8">
      {/* Toppbar */}
      <div className="flex items-center justify-between gap-2">
        <button type="button" onClick={onMinimize} className="btn-ghost px-3 py-1.5 text-xs">
          ← Minimer
        </button>
        <div className="text-center min-w-0">
          <h2 className="text-sm font-bold text-app-text leading-tight">
            {draft.id ? 'Rediger økt' : draft.type === 'cardio' ? 'Cardioøkt' : 'Styrkeøkt'}
          </h2>
          <p className="text-[10px] text-app-muted tabular-nums">
            {!draft.id ? `${elapsed} · ` : ''}
            {savedLabel}
          </p>
        </div>
        <button
          type="submit"
          disabled={saving}
          className="btn-primary px-3 py-1.5 text-xs"
        >
          {saving ? 'Lagrer…' : 'Fullfør'}
        </button>
      </div>

      {/* Dato, navn og type */}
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
              onChange={(e) => onChange((p) => ({ ...p, date: e.target.value }))}
              required
            />
          </div>
          <div>
            <label htmlFor="session-name" className="block text-xs font-medium text-app-muted mb-1">
              {draft.type === 'cardio' ? 'Tittel (valgfri)' : 'Navn på økt'}
            </label>
            <input
              id="session-name"
              type="text"
              className="input-field"
              value={draft.name}
              onChange={(e) => onChange((p) => ({ ...p, name: e.target.value }))}
              placeholder={draft.type === 'cardio' ? cardioState.activity || 'Cardioøkt' : 'Styrkeøkt'}
            />
          </div>
        </div>

        <div>
          <span className="block text-xs font-medium text-app-muted mb-1">Økttype</span>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onChange((p) => ({ ...p, type: 'strength', typeManuallySet: true }))}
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
              onClick={() =>
                onChange((p) => ({
                  ...p,
                  type: 'cardio',
                  typeManuallySet: true,
                  cardio: p.cardio ?? {
                    activity: p.name || '',
                    durationMin: null,
                    intensity: null,
                    distanceKm: null
                  }
                }))
              }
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

      {/* CARDIO-MODUS (direkte på økten, ingen øvelsesvelger) */}
      {draft.type === 'cardio' ? (
        <div className="card p-4 space-y-4">
          <div className="space-y-2">
            <label htmlFor="cardio-activity" className="block text-xs font-medium text-app-muted">
              Aktivitet
            </label>
            <input
              id="cardio-activity"
              type="text"
              className="input-field"
              value={cardioState.activity}
              onChange={(e) => updateCardio({ activity: e.target.value })}
              placeholder="F.eks. Løping, Sykling, Ski…"
            />
            <div className="flex flex-wrap gap-1.5">
              {recentCardioActivities.slice(0, 10).map((act) => {
                const active = cardioState.activity.trim().toLowerCase() === act.toLowerCase();
                return (
                  <button
                    key={act}
                    type="button"
                    onClick={() => updateCardio({ activity: act })}
                    className={`chip ${
                      active
                        ? 'border-app-cardio bg-app-cardio/20 text-app-text'
                        : 'border-app-border/15 text-app-muted hover:text-app-text'
                    }`}
                  >
                    {act}
                  </button>
                );
              })}
            </div>
            {cardioState.activity.trim() && (
              <div className="flex items-center flex-wrap gap-2 pt-0.5">
                <span className="text-[11px] text-app-muted">{formatLastCardio(lastCardio)}</span>
                {lastCardio && (lastCardio.durationMin != null || lastCardio.intensity != null || lastCardio.distanceKm != null) && (
                  <button
                    type="button"
                    onClick={() =>
                      updateCardio({
                        durationMin: lastCardio.durationMin ?? cardioState.durationMin,
                        intensity: lastCardio.intensity ?? cardioState.intensity,
                        distanceKm: lastCardio.distanceKm ?? cardioState.distanceKm
                      })
                    }
                    className="rounded-md border border-app-cardio/40 px-1.5 py-0.5 text-[10px] font-semibold text-app-cardio hover:bg-app-cardio/10"
                  >
                    Bruk forrige
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="grid grid-cols-12 gap-2 items-end">
            <div className="col-span-5">
              <NumberInput
                label={`Tid (${durationUnit === 'hr' ? 'timer' : 'min'})`}
                placeholder={durationPlaceholder}
                min={0}
                value={displayDuration}
                onChange={(v) => {
                  const mins =
                    v == null ? null : durationUnit === 'hr' ? Math.round(v * 60 * 10) / 10 : v;
                  updateCardio({ durationMin: mins });
                }}
              />
            </div>
            <div className="col-span-3">
              <div className="flex rounded-xl border border-app-border/20 overflow-hidden h-[38px]">
                <button
                  type="button"
                  onClick={() => setDurationUnit('min')}
                  className={`flex-1 text-xs font-medium ${
                    durationUnit === 'min'
                      ? 'bg-app-cardio text-brand-blue-deep font-semibold'
                      : 'text-app-muted'
                  }`}
                >
                  min
                </button>
                <button
                  type="button"
                  onClick={() => setDurationUnit('hr')}
                  className={`flex-1 text-xs font-medium ${
                    durationUnit === 'hr'
                      ? 'bg-app-cardio text-brand-blue-deep font-semibold'
                      : 'text-app-muted'
                  }`}
                >
                  t
                </button>
              </div>
            </div>
            <div className="col-span-4">
              <NumberInput
                label="Distanse (km)"
                placeholder={
                  lastCardio?.distanceKm != null
                    ? String(lastCardio.distanceKm).replace('.', ',')
                    : 'valgfri'
                }
                min={0}
                value={cardioState.distanceKm ?? null}
                onChange={(v) => updateCardio({ distanceKm: v })}
              />
            </div>
          </div>

          <RatingPicker
            label="Intensitet (1–10)"
            tone="cardio"
            value={cardioState.intensity}
            onChange={(intensity) => updateCardio({ intensity })}
          />
        </div>
      ) : (
        /* STYRKE-MODUS (per-sett logging + hviletimer) */
        <>
          <RestTimer
            durationSec={restDuration}
            onChangeDuration={(sec) => saveRestPrefs(sec, restAutoStart)}
            autoStart={restAutoStart}
            onToggleAutoStart={() => saveRestPrefs(restDuration, !restAutoStart)}
            triggerId={restTriggerId}
          />

          <div className="space-y-2">
            <div className="flex items-center justify-between px-1">
              <h3 className="text-sm font-semibold text-app-text">Øvelser</h3>
              {draft.workoutId && (
                <span className="text-[11px] text-app-muted">Trykk ✓ for å hake av sett</span>
              )}
            </div>
            <StrengthLogEditor
              items={draft.items}
              exercises={exercises}
              allExercisesById={allExercisesById}
              sessions={sessions}
              sessionDate={draft.date}
              excludeSessionId={draft.id}
              onChange={handleItemsChange}
              onCreateExercise={onCreateExercise}
              onSetCompleted={() => setRestTriggerId((n) => n + 1)}
            />
          </div>
        </>
      )}

      {/* Vurdering og kommentar */}
      <div className="card p-4 space-y-3">
        <RatingPicker
          value={draft.rating}
          onChange={(rating) => onChange((p) => ({ ...p, rating }))}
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
            onChange={(e) => onChange((p) => ({ ...p, comment: e.target.value }))}
            placeholder="Hvordan kjentes økten?"
          />
        </div>

        {planStructureChanged && sourceWorkout && (
          <label className="flex items-start gap-2 rounded-xl border border-app-strength/35 bg-app-strength/10 px-3 py-2 text-xs text-app-text cursor-pointer">
            <input
              type="checkbox"
              checked={updatePlan}
              onChange={(e) => setUpdatePlan(e.target.checked)}
              className="mt-0.5 accent-[rgb(var(--app-strength))]"
            />
            <span>
              Oppdater øktplanen <strong>«{sourceWorkout.name}»</strong> med endringene i øvelser/rekkefølge
            </span>
          </label>
        )}
      </div>

      {/* Handlinger */}
      <div className="flex gap-2">
        {onDelete ? (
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
        ) : (
          <button
            type="button"
            onClick={() => {
              if (window.confirm('Forkaste pågående økt og alle ulagrede endringer?')) {
                onDiscard();
              }
            }}
            className="btn-danger"
          >
            Forkast
          </button>
        )}
        <button type="submit" disabled={saving} className="btn-primary flex-1 py-3">
          {saving ? 'Lagrer…' : draft.id ? 'Lagre endringer' : 'Fullfør økt'}
        </button>
      </div>
    </form>
  );
}
