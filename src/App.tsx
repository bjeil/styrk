import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PwaUpdateBanner } from './components/PwaUpdateBanner';
import { StyrkLogo } from './components/StyrkLogo';
import { SyncBadge } from './components/SyncBadge';
import { ExercisesPage, type ExerciseDraft } from './features/ExercisesPage';
import { LogPage } from './features/LogPage';
import { Login } from './features/Login';
import { SessionEditor, type SessionDraft } from './features/SessionEditor';
import { SettingsPage } from './features/SettingsPage';
import { StatsPage } from './features/StatsPage';
import type { WorkoutDraft } from './features/WorkoutEditor';
import { WorkoutsPage } from './features/WorkoutsPage';
import { getDisplayName, getSessionUserId, logout, onAuthChange } from './lib/auth';
import { getSessionCardio } from './lib/cardio';
import type { FullBackupPayload } from './lib/csv';
import { todayIso } from './lib/dates';
import {
  clearActiveDraft,
  formatElapsedMinutes,
  loadActiveDraft,
  saveActiveDraft,
  saveActiveDraftSync
} from './lib/draft';
import {
  deleteExercise,
  deleteSession,
  deleteWorkout,
  importFullBackup,
  listAllExercises,
  listSessions,
  listWorkouts,
  saveExercise,
  saveSession,
  saveWorkout
} from './lib/db';
import { buildLastPerformanceMap } from './lib/history';
import { makeId } from './lib/ids';
import { getLoggedSets } from './lib/sets';
import { isCloudEnabled } from './lib/supabase';
import { syncManager, type SyncState } from './lib/sync';
import { applyTheme, getInitialTheme, type ThemeMode } from './lib/theme';
import type {
  BodyPart,
  Exercise,
  ExerciseType,
  LoggedExercise,
  LogItem,
  Session,
  StrengthKind,
  Workout
} from './lib/types';
import { deriveSessionType, flattenEntries, logItemsToPlanItems, planToLogItems } from './lib/workoutOps';

type Tab = 'log' | 'workouts' | 'exercises' | 'stats' | 'settings';

const NAV_ITEMS: { id: Tab; label: string; icon: string }[] = [
  { id: 'log', label: 'Logg', icon: '📅' },
  { id: 'workouts', label: 'Økter', icon: '📋' },
  { id: 'exercises', label: 'Øvelser', icon: '🏋️' },
  { id: 'stats', label: 'Statistikk', icon: '📈' },
  { id: 'settings', label: 'Innstillinger', icon: '⚙️' }
];

function summarizeDraftProgress(draft: SessionDraft): string {
  if (draft.type === 'cardio') {
    const act = draft.cardio?.activity?.trim() || draft.name || 'Cardioøkt';
    const dur = draft.cardio?.durationMin ? ` · ${draft.cardio.durationMin} min` : '';
    return `${act}${dur}`;
  }
  const entries = flattenEntries<LoggedExercise>(draft.items);
  let total = 0;
  let done = 0;
  for (const e of entries) {
    const rows = getLoggedSets(e);
    total += rows.length;
    done += rows.filter((r) => r.completed).length;
  }
  if (total === 0) return `${entries.length} ${entries.length === 1 ? 'øvelse' : 'øvelser'}`;
  return `${done}/${total} sett`;
}

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());
  const [tab, setTab] = useState<Tab>('log');
  const [selectedDate, setSelectedDate] = useState<string>(() => todayIso());
  const [authReady, setAuthReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const [allExercises, setAllExercises] = useState<Exercise[]>([]);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [syncState, setSyncState] = useState<SyncState>(() => syncManager.getState());

  // Løftet aktiv økt-state slik at fanebytte/bakgrunn aldri mister det du logger
  const [activeDraft, setActiveDraft] = useState<SessionDraft | null>(null);
  const [sessionOpen, setSessionOpen] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<string | null>(null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  const loadedUidRef = useRef<string | null>(null);
  const draftSaveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeDraftRef = useRef<SessionDraft | null>(null);
  activeDraftRef.current = activeDraft;

  const exercises = useMemo(
    () => allExercises.filter((e) => !e.deleted),
    [allExercises]
  );

  const allExercisesById = useMemo(
    () => new Map(allExercises.map((e) => [e.id, e])),
    [allExercises]
  );

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (!activeDraft || sessionOpen) return;
    const id = setInterval(() => setNowTick(Date.now()), 30_000);
    return () => clearInterval(id);
  }, [activeDraft, sessionOpen]);

  const reloadData = useCallback(async (uid: string) => {
    const [exAll, wo, se] = await Promise.all([
      listAllExercises(uid),
      listWorkouts(uid),
      listSessions(uid)
    ]);
    setAllExercises(exAll);
    setWorkouts(wo);
    setSessions(se);
  }, []);

  const hydrateUser = useCallback(
    async (uid: string) => {
      if (loadedUidRef.current === uid) return;
      loadedUidRef.current = uid;
      setDisplayName(await getDisplayName());
      const [, savedDraft] = await Promise.all([reloadData(uid), loadActiveDraft(uid)]);
      if (savedDraft) {
        setActiveDraft(savedDraft);
        setDraftSavedAt(savedDraft.savedAt ?? null);
      }
    },
    [reloadData]
  );

  useEffect(() => {
    const unsubSync = syncManager.subscribe(setSyncState);
    const init = async () => {
      const uid = await getSessionUserId();
      setUserId(uid);
      if (uid) {
        await hydrateUser(uid);
      }
      setAuthReady(true);
    };
    void init();

    const unsubAuth = onAuthChange(async (uid) => {
      setUserId(uid);
      if (uid) {
        await hydrateUser(uid);
      } else {
        loadedUidRef.current = null;
        setAllExercises([]);
        setWorkouts([]);
        setSessions([]);
        setActiveDraft(null);
        setSessionOpen(false);
        setDraftSavedAt(null);
      }
    });

    return () => {
      unsubSync();
      unsubAuth();
    };
  }, [hydrateUser]);

  useEffect(() => {
    if (!userId) {
      syncManager.stop();
      return;
    }
    void syncManager.start(userId, () => {
      void reloadData(userId);
    });
    return () => {
      syncManager.stop();
    };
  }, [userId, reloadData]);

  // Kontinuerlig debounced auto-lagring til IndexedDB + synkron localStorage-speiling
  useEffect(() => {
    if (!userId || !activeDraft) return;
    if (draftSaveTimerRef.current) clearTimeout(draftSaveTimerRef.current);
    const draftToSave = activeDraft;
    draftSaveTimerRef.current = setTimeout(() => {
      draftSaveTimerRef.current = null;
      const stamped: SessionDraft = { ...draftToSave, savedAt: new Date().toISOString() };
      void saveActiveDraft(userId, stamped).then((saved) => {
        setDraftSavedAt(saved.savedAt);
      });
    }, 300);
    return () => {
      if (draftSaveTimerRef.current) {
        clearTimeout(draftSaveTimerRef.current);
        draftSaveTimerRef.current = null;
      }
    };
  }, [userId, activeDraft]);

  // Umiddelbar synkron flush når fanen skjules / lukkes (viktig på iOS Safari/PWA)
  useEffect(() => {
    if (!userId) return;
    const flushSync = () => {
      const current = activeDraftRef.current;
      if (!current) return;
      const stamped: SessionDraft = { ...current, savedAt: new Date().toISOString() };
      saveActiveDraftSync(userId, stamped);
      void saveActiveDraft(userId, stamped);
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flushSync();
    };
    window.addEventListener('pagehide', flushSync);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.removeEventListener('pagehide', flushSync);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [userId]);

  const confirmReplaceDraft = useCallback((): boolean => {
    if (!activeDraftRef.current) return true;
    return window.confirm('Du har en pågående økt. Erstatte kladden med en ny økt?');
  }, []);

  const beginDraft = useCallback(
    (next: SessionDraft) => {
      if (!confirmReplaceDraft()) return;
      setActiveDraft(next);
      setDraftSavedAt(next.savedAt);
      setSessionOpen(true);
      setSelectedDate(next.date);
      setTab('log');
    },
    [confirmReplaceDraft]
  );

  const handleStartCustomSession = useCallback(
    (type: ExerciseType, date: string) => {
      const now = new Date().toISOString();
      beginDraft({
        date,
        name: '',
        type,
        typeManuallySet: true,
        workoutId: null,
        items: [],
        cardio:
          type === 'cardio'
            ? { activity: '', durationMin: null, intensity: null, distanceKm: null }
            : null,
        rating: null,
        comment: '',
        startedAt: now,
        savedAt: now
      });
    },
    [beginDraft]
  );

  const handleStartFromWorkout = useCallback(
    (workout: Workout, date: string) => {
      const now = new Date().toISOString();
      const lastPerfMap = buildLastPerformanceMap(sessions, date);
      const items = planToLogItems(workout, lastPerfMap);
      beginDraft({
        date,
        name: workout.name,
        type: deriveSessionType(items, allExercisesById),
        typeManuallySet: false,
        workoutId: workout.id,
        items,
        cardio: null,
        rating: null,
        comment: '',
        startedAt: now,
        savedAt: now
      });
    },
    [sessions, allExercisesById, beginDraft]
  );

  const handleRepeatSession = useCallback(
    (session: Session) => {
      const now = new Date().toISOString();
      const today = todayIso();
      if (session.type === 'cardio') {
        const cardio = getSessionCardio(session, allExercisesById);
        beginDraft({
          date: today,
          name: session.name,
          type: 'cardio',
          typeManuallySet: true,
          workoutId: null,
          items: [],
          cardio: cardio
            ? { ...cardio }
            : { activity: session.name, durationMin: null, intensity: null, distanceKm: null },
          rating: null,
          comment: '',
          startedAt: now,
          savedAt: now
        });
        return;
      }

      const cloneEntry = (e: LoggedExercise): LoggedExercise => ({
        uid: makeId(),
        exerciseId: e.exerciseId,
        setRows: getLoggedSets(e).map((s) => ({
          uid: makeId(),
          reps: s.reps,
          weightKg: s.weightKg,
          completed: false,
          kind: s.kind
        })),
        sets: null,
        reps: null,
        weightKg: null,
        durationMin: null,
        intensity: null
      });
      const items: LogItem[] = session.items.map((item): LogItem =>
        item.kind === 'exercise'
          ? { kind: 'exercise', uid: makeId(), entry: cloneEntry(item.entry) }
          : { kind: 'superset', uid: makeId(), entries: item.entries.map(cloneEntry) }
      );
      beginDraft({
        date: today,
        name: session.name,
        type: 'strength',
        typeManuallySet: true,
        workoutId: session.workoutId,
        items,
        cardio: null,
        rating: null,
        comment: '',
        startedAt: now,
        savedAt: now
      });
    },
    [allExercisesById, beginDraft]
  );

  const handleEditSession = useCallback(
    (session: Session) => {
      const now = new Date().toISOString();
      if (activeDraftRef.current && activeDraftRef.current.id !== session.id) {
        if (!window.confirm('Du har en pågående økt. Åpne denne økten i stedet (erstatter kladden)?')) {
          return;
        }
      }
      setActiveDraft({
        id: session.id,
        date: session.date,
        name: session.name,
        type: session.type,
        typeManuallySet: true,
        workoutId: session.workoutId,
        items: session.items,
        cardio: session.type === 'cardio' ? getSessionCardio(session, allExercisesById) : null,
        rating: session.rating,
        comment: session.comment,
        startedAt: session.updatedAt || now,
        savedAt: now
      });
      setDraftSavedAt(now);
      setSessionOpen(true);
      setSelectedDate(session.date);
      setTab('log');
    },
    [allExercisesById]
  );

  const handleCreateExercise = useCallback(
    async (input: {
      name: string;
      type: ExerciseType;
      strengthKind: StrengthKind | null;
      bodyPart: BodyPart | null;
      notes?: string;
    }) => {
      if (!userId) throw new Error('Ikke logget inn');
      const created = await saveExercise(userId, input);
      await reloadData(userId);
      return created;
    },
    [userId, reloadData]
  );

  const handleSaveExercise = useCallback(
    async (draft: ExerciseDraft) => {
      if (!userId) return;
      await saveExercise(userId, draft);
      await reloadData(userId);
    },
    [userId, reloadData]
  );

  const handleDeleteExercise = useCallback(
    async (id: string) => {
      if (!userId) return;
      await deleteExercise(userId, id);
      await reloadData(userId);
    },
    [userId, reloadData]
  );

  const handleSaveWorkout = useCallback(
    async (draft: WorkoutDraft) => {
      if (!userId) return;
      await saveWorkout(userId, draft);
      await reloadData(userId);
    },
    [userId, reloadData]
  );

  const handleDeleteWorkout = useCallback(
    async (id: string) => {
      if (!userId) return;
      await deleteWorkout(userId, id);
      await reloadData(userId);
    },
    [userId, reloadData]
  );

  const handleSaveActiveSession = useCallback(
    async (draft: SessionDraft, options?: { updateWorkoutPlan?: boolean }) => {
      if (!userId) return;
      await saveSession(userId, {
        id: draft.id,
        date: draft.date,
        type: draft.type,
        workoutId: draft.workoutId,
        name: draft.name,
        items: draft.items,
        cardio: draft.type === 'cardio' ? draft.cardio : null,
        rating: draft.rating,
        comment: draft.comment
      });

      if (options?.updateWorkoutPlan && draft.workoutId) {
        const source = workouts.find((w) => w.id === draft.workoutId);
        if (source) {
          await saveWorkout(userId, {
            id: source.id,
            name: source.name,
            description: source.description,
            items: logItemsToPlanItems(draft.items)
          });
        }
      }

      if (draftSaveTimerRef.current) {
        clearTimeout(draftSaveTimerRef.current);
        draftSaveTimerRef.current = null;
      }
      await clearActiveDraft(userId);
      setActiveDraft(null);
      setDraftSavedAt(null);
      setSessionOpen(false);
      setSelectedDate(draft.date);
      await reloadData(userId);
    },
    [userId, workouts, reloadData]
  );

  const handleDiscardActiveDraft = useCallback(async () => {
    if (!userId) return;
    if (draftSaveTimerRef.current) {
      clearTimeout(draftSaveTimerRef.current);
      draftSaveTimerRef.current = null;
    }
    await clearActiveDraft(userId);
    setActiveDraft(null);
    setDraftSavedAt(null);
    setSessionOpen(false);
  }, [userId]);

  const handleDeleteActiveSession = useCallback(async () => {
    if (!userId || !activeDraft?.id) return;
    await deleteSession(userId, activeDraft.id);
    await handleDiscardActiveDraft();
    await reloadData(userId);
  }, [userId, activeDraft, handleDiscardActiveDraft, reloadData]);

  const handleImportBackup = useCallback(
    async (payload: FullBackupPayload) => {
      if (!userId) throw new Error('Ikke logget inn');
      const counts = await importFullBackup(userId, payload);
      await reloadData(userId);
      return counts;
    },
    [userId, reloadData]
  );

  const handleLogout = useCallback(async () => {
    if (syncState.pendingPush > 0) {
      await syncManager.syncNow();
      const stillPending = userId ? await syncManager.countPending(userId) : 0;
      if (stillPending > 0) {
        const proceed = window.confirm(
          `Du har fortsatt ${stillPending} usynkroniserte endring(er). Logge ut likevel?`
        );
        if (!proceed) return;
      }
    }
    syncManager.stop();
    await logout();
    loadedUidRef.current = null;
    setUserId(null);
  }, [syncState.pendingPush, userId]);

  if (!authReady) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center text-app-muted text-sm">
        Laster Styrk…
      </div>
    );
  }

  if (isCloudEnabled && !userId) {
    return (
      <Login
        onSuccess={async () => {
          const uid = await getSessionUserId();
          setUserId(uid);
          if (uid) {
            await hydrateUser(uid);
          }
        }}
      />
    );
  }

  const showSessionEditor = Boolean(activeDraft && sessionOpen);
  const showActiveBar = Boolean(activeDraft && !sessionOpen);

  return (
    <div className="min-h-[100dvh] flex flex-col max-w-md mx-auto">
      {/* Toppbar */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 px-4 py-3 bg-app-bg/90 backdrop-blur-md border-b border-app-border/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <StyrkLogo size={28} />
          <div className="min-w-0">
            <h1 className="font-display text-base leading-none tracking-tight text-app-text">
              Styrk
            </h1>
            {isCloudEnabled && displayName && (
              <p className="text-[11px] text-app-muted truncate">{displayName}</p>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2">
          <SyncBadge
            cloudEnabled={isCloudEnabled}
            state={syncState}
            onClick={() => (isCloudEnabled ? void syncManager.syncNow() : setTab('settings'))}
          />
          <button
            type="button"
            onClick={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            aria-label={theme === 'dark' ? 'Bytt til lyst tema' : 'Bytt til mørkt tema'}
            className="rounded-xl border border-app-border/20 bg-app-surface px-2.5 py-1 text-sm hover:bg-app-hover/10"
          >
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
        </div>
      </header>

      <PwaUpdateBanner />

      {/* Lokal modus banner */}
      {!isCloudEnabled && !bannerDismissed && (
        <div
          role="status"
          className="mx-4 mt-3 flex items-center justify-between gap-2 rounded-xl border border-app-strength/35 bg-app-strength/10 px-3 py-2 text-xs text-app-text"
        >
          <span>Lokal modus – data synkroniseres ikke (Supabase ikke konfigurert).</span>
          <button
            type="button"
            onClick={() => setBannerDismissed(true)}
            aria-label="Lukk varsel"
            className="text-app-muted hover:text-app-text shrink-0 px-1"
          >
            ✕
          </button>
        </div>
      )}

      {/* Hovedinnhold */}
      <main className={`flex-1 px-4 pt-4 ${showActiveBar ? 'pb-40' : 'pb-28'}`}>
        {showSessionEditor && activeDraft ? (
          <SessionEditor
            draft={activeDraft}
            onChange={(updater) => setActiveDraft((prev) => (prev ? updater(prev) : prev))}
            exercises={exercises}
            allExercisesById={allExercisesById}
            workouts={workouts}
            sessions={sessions}
            draftSavedAt={draftSavedAt}
            onSave={handleSaveActiveSession}
            onDelete={activeDraft.id ? handleDeleteActiveSession : undefined}
            onDiscard={() => void handleDiscardActiveDraft()}
            onMinimize={() => setSessionOpen(false)}
            onCreateExercise={handleCreateExercise}
          />
        ) : (
          <>
            {tab === 'log' && (
              <LogPage
                selectedDate={selectedDate}
                onSelectDate={setSelectedDate}
                sessions={sessions}
                workouts={workouts}
                allExercisesById={allExercisesById}
                hasActiveDraft={Boolean(activeDraft)}
                onStartCustom={handleStartCustomSession}
                onStartFromWorkout={handleStartFromWorkout}
                onRepeatSession={handleRepeatSession}
                onEditSession={handleEditSession}
              />
            )}
            {tab === 'workouts' && (
              <WorkoutsPage
                workouts={workouts}
                exercises={exercises}
                allExercisesById={allExercisesById}
                onSaveWorkout={handleSaveWorkout}
                onDeleteWorkout={handleDeleteWorkout}
                onStartWorkout={(w) => handleStartFromWorkout(w, todayIso())}
                onCreateExercise={handleCreateExercise}
              />
            )}
            {tab === 'exercises' && (
              <ExercisesPage
                theme={theme}
                exercises={exercises}
                workouts={workouts}
                sessions={sessions}
                onSaveExercise={handleSaveExercise}
                onDeleteExercise={handleDeleteExercise}
              />
            )}
            {tab === 'stats' && (
              <StatsPage
                theme={theme}
                sessions={sessions}
                exercises={exercises}
                allExercisesById={allExercisesById}
                onOpenDate={(iso) => {
                  setSelectedDate(iso);
                  setTab('log');
                }}
              />
            )}
            {tab === 'settings' && (
              <SettingsPage
                theme={theme}
                onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
                cloudEnabled={isCloudEnabled}
                displayName={displayName}
                syncState={syncState}
                onSyncNow={() => syncManager.syncNow()}
                onLogout={handleLogout}
                onImportBackup={handleImportBackup}
                sessions={sessions}
                workouts={workouts}
                exercises={exercises}
                allExercises={allExercises}
              />
            )}
          </>
        )}
      </main>

      {/* Flytende «Pågående økt»-linje over bunnmenyen */}
      {showActiveBar && activeDraft && (
        <div className="fixed bottom-[62px] left-0 right-0 z-30 px-3 pointer-events-none">
          <div className="max-w-md mx-auto pointer-events-auto rounded-2xl border border-app-strength/50 bg-app-surface shadow-lg px-3.5 py-2.5 flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setSessionOpen(true)}
              className="min-w-0 flex-1 text-left"
            >
              <div className="text-[11px] font-semibold uppercase tracking-wide text-app-strength">
                {activeDraft.id ? 'Redigerer økt' : 'Pågående økt'}
              </div>
              <div className="text-xs font-semibold text-app-text truncate">
                {activeDraft.name || (activeDraft.type === 'cardio' ? 'Cardioøkt' : 'Styrkeøkt')} ·{' '}
                <span className="text-app-muted font-normal tabular-nums">
                  {summarizeDraftProgress(activeDraft)}
                  {!activeDraft.id ? ` · ${formatElapsedMinutes(activeDraft.startedAt, nowTick)}` : ''}
                </span>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setSessionOpen(true)}
              className="btn-primary py-1.5 px-3 text-xs shrink-0"
            >
              Åpne
            </button>
          </div>
        </div>
      )}

      {/* Bunnmeny */}
      <nav
        aria-label="Hovednavigasjon"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-app-border/15 bg-app-surface/95 backdrop-blur-md pb-safe"
      >
        <div className="max-w-md mx-auto grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const active = tab === item.id && !showSessionEditor;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setSessionOpen(false);
                  setTab(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 py-2.5 text-[10px] font-medium transition ${
                  active ? 'text-app-strength' : 'text-app-muted hover:text-app-text'
                }`}
              >
                <span className="text-base leading-none" aria-hidden="true">
                  {item.icon}
                </span>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
