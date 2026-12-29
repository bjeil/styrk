import { useEffect, useMemo, useState } from 'react';
import { parseISO } from 'date-fns';
import { Calendar } from '../components/Calendar';
import { Badge, EmptyState, Modal } from '../components/ui';
import { formatCardioSummary, getSessionCardio } from '../lib/cardio';
import { formatLongDate, todayIso } from '../lib/dates';
import { summarizeEntrySets } from '../lib/sets';
import {
  EXERCISE_TYPE_LABELS,
  type Exercise,
  type ExerciseType,
  type LoggedExercise,
  type Session,
  type Workout
} from '../lib/types';
import { countPlanExercises, flattenEntries } from '../lib/workoutOps';

function formatEntrySummary(entry: LoggedExercise, ex: Exercise | undefined): string {
  const name = ex ? (ex.deleted ? `${ex.name} (arkivert)` : ex.name) : 'Ukjent';
  if (ex?.type === 'cardio') {
    const parts: string[] = [];
    if (entry.durationMin != null) parts.push(`${entry.durationMin} min`);
    if (entry.intensity != null) parts.push(`${entry.intensity}/10`);
    return parts.length > 0 ? `${name}: ${parts.join(' · ')}` : name;
  }
  const summary = summarizeEntrySets(entry);
  return summary.summaryText ? `${name}: ${summary.summaryText}` : name;
}

export function LogPage({
  selectedDate,
  onSelectDate,
  sessions,
  workouts,
  allExercisesById,
  hasActiveDraft,
  onStartCustom,
  onStartFromWorkout,
  onRepeatSession,
  onEditSession
}: {
  selectedDate: string;
  onSelectDate: (iso: string) => void;
  sessions: Session[];
  workouts: Workout[];
  allExercisesById: Map<string, Exercise>;
  hasActiveDraft: boolean;
  onStartCustom: (type: ExerciseType, date: string) => void;
  onStartFromWorkout: (workout: Workout, date: string) => void;
  onRepeatSession: (session: Session) => void;
  onEditSession: (session: Session) => void;
}) {
  const [monthDate, setMonthDate] = useState(() => parseISO(selectedDate));
  const [view, setView] = useState<'calendar' | 'history'>('calendar');
  const [historyType, setHistoryType] = useState<'all' | ExerciseType>('all');
  const [historySearch, setHistorySearch] = useState('');
  const [chooserOpen, setChooserOpen] = useState(false);

  // Hold måneden synkronisert når brukeren hopper hit fra 30-dagerstabellen
  useEffect(() => {
    setMonthDate(parseISO(selectedDate));
  }, [selectedDate]);

  // Oppdater «i dag» ved datobytte (f.eks. når appen gjenopptas neste morgen)
  useEffect(() => {
    let lastKnownToday = todayIso();
    const checkDate = () => {
      if (document.visibilityState !== 'visible') return;
      const nowToday = todayIso();
      if (nowToday !== lastKnownToday) {
        if (selectedDate === lastKnownToday) {
          onSelectDate(nowToday);
        }
        lastKnownToday = nowToday;
      }
    };
    document.addEventListener('visibilitychange', checkDate);
    return () => document.removeEventListener('visibilitychange', checkDate);
  }, [selectedDate, onSelectDate]);

  const activeSessions = useMemo(
    () =>
      sessions
        .filter((s) => !s.deleted)
        .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt)),
    [sessions]
  );

  const daySessions = useMemo(
    () =>
      sessions
        .filter((s) => !s.deleted && s.date === selectedDate)
        .sort((a, b) => a.updatedAt.localeCompare(b.updatedAt)),
    [sessions, selectedDate]
  );

  const hasHistoryFilters = historyType !== 'all' || historySearch.trim() !== '';

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return activeSessions.filter((s) => {
      if (historyType !== 'all' && s.type !== historyType) return false;
      if (q) {
        const cardio = getSessionCardio(s, allExercisesById);
        const entryNames = flattenEntries(s.items)
          .map((e) => allExercisesById.get(e.exerciseId)?.name ?? '')
          .join(' ');
        const hay = `${s.name} ${cardio?.activity ?? ''} ${s.comment} ${s.date} ${entryNames}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeSessions, historyType, historySearch, allExercisesById]);

  function renderSessionCard(session: Session, showDate: boolean) {
    const isCardio = session.type === 'cardio';
    const cardio = isCardio ? getSessionCardio(session, allExercisesById) : null;
    const entries = flattenEntries<LoggedExercise>(session.items);
    const visibleEntries = entries.slice(0, showDate ? 6 : 4);
    const extraCount = entries.length - visibleEntries.length;

    return (
      <div
        key={session.id}
        className="card p-4 space-y-2 hover:border-app-strength/40 transition"
      >
        <button
          type="button"
          onClick={() => onEditSession(session)}
          className="w-full text-left space-y-2"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              {showDate && (
                <div className="text-[11px] font-medium text-app-muted">
                  {formatLongDate(session.date)}
                </div>
              )}
              <div className="font-semibold text-app-text truncate">{session.name}</div>
              {!isCardio && (
                <div className="text-xs text-app-muted">
                  {entries.length} {entries.length === 1 ? 'øvelse' : 'øvelser'}
                </div>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <Badge tone={isCardio ? 'cardio' : 'strength'}>
                {isCardio ? 'Cardio' : 'Styrke'}
              </Badge>
              {session.rating != null && <Badge tone="neutral">{session.rating}/10</Badge>}
            </div>
          </div>

          {isCardio && cardio && (
            <p className="text-xs text-app-cardio tabular-nums">
              {formatCardioSummary(cardio) || cardio.activity}
            </p>
          )}

          {!isCardio && visibleEntries.length > 0 && (
            <ul className="space-y-0.5 text-xs text-app-muted tabular-nums">
              {visibleEntries.map((entry) => (
                <li key={entry.uid} className="truncate">
                  {formatEntrySummary(entry, allExercisesById.get(entry.exerciseId))}
                </li>
              ))}
              {extraCount > 0 && (
                <li className="text-[11px] text-app-muted/80">+ {extraCount} flere</li>
              )}
            </ul>
          )}

          {session.comment && (
            <p className="text-xs text-app-text/80 italic line-clamp-2">«{session.comment}»</p>
          )}
        </button>

        {showDate && (
          <div className="flex justify-end pt-1 border-t border-app-border/10">
            <button
              type="button"
              onClick={() => onRepeatSession(session)}
              className="btn-ghost py-1 px-2.5 text-[11px]"
            >
              Gjenta økt
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4 pb-4">
      <div className="grid grid-cols-2 gap-1.5 bg-app-surface/80 p-1 rounded-2xl border border-app-border/15">
        <button
          type="button"
          onClick={() => setView('calendar')}
          aria-pressed={view === 'calendar'}
          className={`rounded-xl py-1.5 text-xs font-semibold transition ${
            view === 'calendar'
              ? 'bg-app-strength text-app-on-strength shadow-sm'
              : 'text-app-muted hover:text-app-text'
          }`}
        >
          Kalender
        </button>
        <button
          type="button"
          onClick={() => setView('history')}
          aria-pressed={view === 'history'}
          className={`rounded-xl py-1.5 text-xs font-semibold transition ${
            view === 'history'
              ? 'bg-app-strength text-app-on-strength shadow-sm'
              : 'text-app-muted hover:text-app-text'
          }`}
        >
          Historikk{activeSessions.length > 0 ? ` (${activeSessions.length})` : ''}
        </button>
      </div>

      {view === 'calendar' ? (
        <>
          <Calendar
            monthDate={monthDate}
            selectedDate={selectedDate}
            sessions={sessions}
            onSelectDate={(iso) => {
              onSelectDate(iso);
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
              description="Start en planlagt styrkeøkt, eller logg en fri styrke- eller cardioøkt."
              action={
                <button type="button" onClick={() => setChooserOpen(true)} className="btn-primary">
                  Logg økt for denne dagen
                </button>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {daySessions.map((session) => renderSessionCard(session, false))}
            </div>
          )}
        </>
      ) : (
        <>
          <div className="flex items-center justify-between gap-2 px-1">
            <div>
              <h2 className="text-base font-bold text-app-text">Økt-historikk</h2>
              <p className="text-xs text-app-muted">
                {hasHistoryFilters
                  ? `${filteredHistory.length} av ${activeSessions.length} økter`
                  : `${activeSessions.length} ${activeSessions.length === 1 ? 'økt' : 'økter'} logget`}
              </p>
            </div>
            <button type="button" onClick={() => setChooserOpen(true)} className="btn-primary">
              + Ny økt
            </button>
          </div>

          {activeSessions.length > 0 && (
            <div className="card p-3 space-y-2.5">
              <input
                type="search"
                aria-label="Søk i økt-historikk"
                className="input-field"
                placeholder="Søk i økter, øvelser, cardio eller kommentarer…"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
              />
              <div className="flex flex-wrap gap-1.5">
                {(['all', 'strength', 'cardio'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    aria-pressed={historyType === t}
                    onClick={() => setHistoryType(t)}
                    className={`chip ${
                      historyType === t
                        ? 'border-app-strength bg-app-strength/20 text-app-text'
                        : 'border-app-border/15 text-app-muted'
                    }`}
                  >
                    {t === 'all' ? 'Alle' : EXERCISE_TYPE_LABELS[t]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {activeSessions.length === 0 ? (
            <EmptyState
              title="Ingen økter ennå"
              description="Loggede økter vises her i omvendt kronologisk rekkefølge."
              action={
                <button type="button" onClick={() => setChooserOpen(true)} className="btn-primary">
                  Logg første økt
                </button>
              }
            />
          ) : filteredHistory.length === 0 ? (
            <EmptyState
              title="Ingen treff"
              description="Ingen økter matcher søket eller valgt økttype."
              action={
                <button
                  type="button"
                  onClick={() => {
                    setHistorySearch('');
                    setHistoryType('all');
                  }}
                  className="btn-ghost"
                >
                  Nullstill filter
                </button>
              }
            />
          ) : (
            <div className="space-y-2.5">
              {filteredHistory.map((session) => renderSessionCard(session, true))}
            </div>
          )}
        </>
      )}

      <Modal
        open={chooserOpen}
        title={`Ny økt – ${formatLongDate(selectedDate)}`}
        onClose={() => setChooserOpen(false)}
      >
        <div className="space-y-4">
          {hasActiveDraft && (
            <p className="text-xs text-app-strength bg-app-strength/10 border border-app-strength/30 rounded-xl px-3 py-2">
              Du har allerede en pågående økt. Å starter en ny vil erstatte kladden.
            </p>
          )}

          <div className="space-y-2">
            <h3 className="text-xs font-semibold uppercase tracking-wide text-app-muted">
              Fra planlagt økt
            </h3>
            {workouts.length === 0 ? (
              <p className="text-sm text-app-muted">
                Ingen planlagte økter ennå. Lag en under fanen «Økter».
              </p>
            ) : (
              <div className="space-y-2 max-h-56 overflow-y-auto">
                {workouts.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      setChooserOpen(false);
                      onStartFromWorkout(w, selectedDate);
                    }}
                    className="w-full rounded-xl border border-app-border/15 bg-app-surface-deep px-3 py-2.5 text-left hover:border-app-strength/50 transition flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-app-text truncate">{w.name}</div>
                      <div className="text-xs text-app-muted">
                        {countPlanExercises(w.items)} øvelser
                      </div>
                    </div>
                    <span className="text-xs font-semibold text-app-strength shrink-0">Start →</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-app-border/10">
            <button
              type="button"
              onClick={() => {
                setChooserOpen(false);
                onStartCustom('strength', selectedDate);
              }}
              className="btn-ghost py-3"
            >
              + Fri styrkeøkt
            </button>
            <button
              type="button"
              onClick={() => {
                setChooserOpen(false);
                onStartCustom('cardio', selectedDate);
              }}
              className="btn-ghost py-3 border-app-cardio/40 text-app-cardio"
            >
              + Cardioøkt
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
