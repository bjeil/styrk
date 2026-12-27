import { useCallback, useEffect, useState } from 'react';
import { StyrkLogo } from './components/StyrkLogo';
import { SyncBadge } from './components/SyncBadge';
import { ExercisesPage, type ExerciseDraft } from './features/ExercisesPage';
import { LogPage } from './features/LogPage';
import { Login } from './features/Login';
import type { SessionDraft } from './features/SessionEditor';
import { SettingsPage } from './features/SettingsPage';
import { StatsPage } from './features/StatsPage';
import type { WorkoutDraft } from './features/WorkoutEditor';
import { WorkoutsPage } from './features/WorkoutsPage';
import { getDisplayName, getSessionUserId, logout, onAuthChange } from './lib/auth';
import {
  deleteExercise,
  deleteSession,
  deleteWorkout,
  listExercises,
  listSessions,
  listWorkouts,
  saveExercise,
  saveSession,
  saveWorkout
} from './lib/db';
import { isCloudEnabled } from './lib/supabase';
import { syncManager, type SyncState } from './lib/sync';
import { applyTheme, getInitialTheme, type ThemeMode } from './lib/theme';
import type { BodyPart, Exercise, ExerciseType, Session, StrengthKind, Workout } from './lib/types';

type Tab = 'log' | 'workouts' | 'exercises' | 'stats' | 'settings';

const NAV_ITEMS: { id: Tab; label: string; icon: string }[] = [
  { id: 'log', label: 'Logg', icon: '📅' },
  { id: 'workouts', label: 'Økter', icon: '📋' },
  { id: 'exercises', label: 'Øvelser', icon: '🏋️' },
  { id: 'stats', label: 'Statistikk', icon: '📈' },
  { id: 'settings', label: 'Innstillinger', icon: '⚙️' }
];

export default function App() {
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());
  const [tab, setTab] = useState<Tab>('log');
  const [authReady, setAuthReady] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [displayName, setDisplayName] = useState('');
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [workouts, setWorkouts] = useState<Workout[]>([]);
  const [sessions, setSessions] = useState<Session[]>([]);
  const [syncState, setSyncState] = useState<SyncState>(() => syncManager.getState());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const reloadData = useCallback(async (uid: string) => {
    const [ex, wo, se] = await Promise.all([
      listExercises(uid),
      listWorkouts(uid),
      listSessions(uid)
    ]);
    setExercises(ex);
    setWorkouts(wo);
    setSessions(se);
  }, []);

  useEffect(() => {
    const unsubSync = syncManager.subscribe(setSyncState);
    const init = async () => {
      const uid = await getSessionUserId();
      setUserId(uid);
      if (uid) {
        setDisplayName(await getDisplayName());
        await reloadData(uid);
      }
      setAuthReady(true);
    };
    void init();

    const unsubAuth = onAuthChange(async (uid) => {
      setUserId(uid);
      if (uid) {
        setDisplayName(await getDisplayName());
        await reloadData(uid);
      } else {
        setExercises([]);
        setWorkouts([]);
        setSessions([]);
      }
    });

    return () => {
      unsubSync();
      unsubAuth();
    };
  }, [reloadData]);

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

  const handleSaveSession = useCallback(
    async (draft: SessionDraft) => {
      if (!userId) return;
      await saveSession(userId, {
        id: draft.id,
        date: draft.date,
        type: draft.type,
        workoutId: draft.workoutId,
        name: draft.name,
        items: draft.items,
        rating: draft.rating,
        comment: draft.comment
      });
      await reloadData(userId);
    },
    [userId, reloadData]
  );

  const handleDeleteSession = useCallback(
    async (id: string) => {
      if (!userId) return;
      await deleteSession(userId, id);
      await reloadData(userId);
    },
    [userId, reloadData]
  );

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
            setDisplayName(await getDisplayName());
            await reloadData(uid);
          }
        }}
      />
    );
  }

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
      <main className="flex-1 px-4 pt-4 pb-28">
        {tab === 'log' && (
          <LogPage
            sessions={sessions}
            workouts={workouts}
            exercises={exercises}
            onSaveSession={handleSaveSession}
            onDeleteSession={handleDeleteSession}
            onCreateExercise={handleCreateExercise}
          />
        )}
        {tab === 'workouts' && (
          <WorkoutsPage
            workouts={workouts}
            exercises={exercises}
            onSaveWorkout={handleSaveWorkout}
            onDeleteWorkout={handleDeleteWorkout}
            onCreateExercise={handleCreateExercise}
          />
        )}
        {tab === 'exercises' && (
          <ExercisesPage
            exercises={exercises}
            sessions={sessions}
            onSaveExercise={handleSaveExercise}
            onDeleteExercise={handleDeleteExercise}
          />
        )}
        {tab === 'stats' && <StatsPage sessions={sessions} exercises={exercises} />}
        {tab === 'settings' && (
          <SettingsPage
            theme={theme}
            onToggleTheme={() => setTheme((t) => (t === 'dark' ? 'light' : 'dark'))}
            cloudEnabled={isCloudEnabled}
            displayName={displayName}
            syncState={syncState}
            onSyncNow={() => syncManager.syncNow()}
            onLogout={async () => {
              syncManager.stop();
              await logout();
              setUserId(null);
            }}
            sessions={sessions}
            workouts={workouts}
            exercises={exercises}
          />
        )}
      </main>

      {/* Bunnmeny */}
      <nav
        aria-label="Hovednavigasjon"
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-app-border/15 bg-app-surface/95 backdrop-blur-md pb-safe"
      >
        <div className="max-w-md mx-auto grid grid-cols-5">
          {NAV_ITEMS.map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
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
