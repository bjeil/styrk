import { useState } from 'react';
import { shareOrDownloadCsv, shareOrDownloadFullBackup } from '../lib/csv';
import type { SyncState } from '../lib/sync';
import type { ThemeMode } from '../lib/theme';
import type { Exercise, Session, Workout } from '../lib/types';

export function SettingsPage({
  theme,
  onToggleTheme,
  cloudEnabled,
  displayName,
  syncState,
  onSyncNow,
  onLogout,
  sessions,
  workouts,
  exercises
}: {
  theme: ThemeMode;
  onToggleTheme: () => void;
  cloudEnabled: boolean;
  displayName: string;
  syncState: SyncState;
  onSyncNow: () => Promise<void>;
  onLogout: () => Promise<void>;
  sessions: Session[];
  workouts: Workout[];
  exercises: Exercise[];
}) {
  const [exportMsg, setExportMsg] = useState<string | null>(null);
  const [exporting, setExporting] = useState<'csv' | 'json' | null>(null);

  async function handleExportCsv() {
    setExporting('csv');
    setExportMsg(null);
    try {
      const outcome = await shareOrDownloadCsv(sessions, exercises);
      if (outcome === 'shared') setExportMsg('CSV-fil delt.');
      else if (outcome === 'downloaded') setExportMsg('CSV-fil lastet ned.');
    } finally {
      setExporting(null);
    }
  }

  async function handleExportBackup() {
    setExporting('json');
    setExportMsg(null);
    try {
      const outcome = await shareOrDownloadFullBackup(exercises, workouts, sessions);
      if (outcome === 'shared') setExportMsg('Sikkerhetskopi (JSON) delt.');
      else if (outcome === 'downloaded') setExportMsg('Sikkerhetskopi (JSON) lastet ned.');
    } finally {
      setExporting(null);
    }
  }

  return (
    <div className="space-y-4 pb-6">
      <h2 className="text-lg font-bold text-app-text px-1">Innstillinger</h2>

      {/* Utseende */}
      <section className="card p-4 flex items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-app-text">Utseende</h3>
          <p className="text-xs text-app-muted">
            Aktivt tema: {theme === 'light' ? 'Lyst' : 'Mørkt'}
          </p>
        </div>
        <button type="button" onClick={onToggleTheme} className="btn-ghost">
          {theme === 'light' ? 'Bytt til mørkt' : 'Bytt til lyst'}
        </button>
      </section>

      {/* Synkronisering og konto */}
      <section className="card p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-app-text">Konto og synkronisering</h3>
            <p className="text-xs text-app-muted mt-0.5">
              {cloudEnabled
                ? `Logget inn som ${displayName || 'bruker'}`
                : 'Lokal modus – data synkroniseres ikke (Supabase ikke konfigurert)'}
            </p>
          </div>
        </div>

        {cloudEnabled ? (
          <div className="space-y-2.5 text-xs">
            <div className="rounded-xl bg-app-surface-deep border border-app-border/10 p-3 space-y-1">
              <div className="flex justify-between">
                <span className="text-app-muted">Status</span>
                <span className="font-medium text-app-text">
                  {syncState.status === 'syncing'
                    ? 'Synkroniserer…'
                    : syncState.status === 'offline'
                      ? 'Offline'
                      : syncState.status === 'error'
                        ? 'Feil'
                        : 'Klar'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-app-muted">Venter på opplasting</span>
                <span className="tabular-nums font-medium">{syncState.pendingPush}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-app-muted">Sist synket</span>
                <span className="tabular-nums">
                  {syncState.lastSyncAt
                    ? new Date(syncState.lastSyncAt).toLocaleString('nb-NO')
                    : 'Aldri'}
                </span>
              </div>
              {syncState.lastError && (
                <p className="text-app-danger pt-1 break-words">{syncState.lastError}</p>
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => void onSyncNow()}
                disabled={syncState.status === 'syncing'}
                className="btn-primary flex-1"
              >
                Synk nå
              </button>
              <button type="button" onClick={() => void onLogout()} className="btn-ghost">
                Logg ut
              </button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-app-muted leading-relaxed">
            Appen lagrer øvelser, øktplaner og loggede økter i nettleseren (IndexedDB). Sett{' '}
            <code className="px-1 py-0.5 rounded bg-app-surface-deep">VITE_SUPABASE_URL</code> og{' '}
            <code className="px-1 py-0.5 rounded bg-app-surface-deep">VITE_SUPABASE_ANON_KEY</code>{' '}
            ved bygging for å aktivere innlogging og sky-synkronisering.
          </p>
        )}
      </section>

      {/* Eksport */}
      <section className="card p-4 space-y-3">
        <div>
          <h3 className="text-sm font-semibold text-app-text">Eksport av data</h3>
          <p className="text-xs text-app-muted mt-0.5">
            Eksporter loggede økter som CSV for Excel/Numbers, eller last ned en full
            sikkerhetskopi (JSON) med øvelseskatalog, øktplaner og økter. På iOS og Android åpnes
            delingsmenyen automatisk.
          </p>
        </div>
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => void handleExportCsv()}
            disabled={exporting !== null}
            className="btn-primary w-full"
          >
            {exporting === 'csv' ? 'Eksporterer…' : 'Eksporter / del CSV (loggede økter)'}
          </button>
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            disabled={exporting !== null}
            className="btn-ghost w-full"
          >
            {exporting === 'json' ? 'Eksporterer…' : 'Full sikkerhetskopi (JSON)'}
          </button>
        </div>
        {exportMsg && (
          <p role="status" className="text-xs text-app-success font-medium">
            {exportMsg}
          </p>
        )}
      </section>

      {/* Om appen */}
      <section className="card p-4 space-y-1 text-xs text-app-muted">
        <h3 className="text-sm font-semibold text-app-text">Om Styrk</h3>
        <p>Installérbar PWA for øktplaner og gjennomføringslogg (styrke og cardio).</p>
        <p className="tabular-nums pt-1">
          Bygget: {new Date(__BUILD_TIME__).toLocaleString('nb-NO')}
        </p>
      </section>
    </div>
  );
}
