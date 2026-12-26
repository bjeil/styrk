import type { SyncState } from '../lib/sync';

export function SyncBadge({
  cloudEnabled,
  state,
  onClick
}: {
  cloudEnabled: boolean;
  state: SyncState;
  onClick?: () => void;
}) {
  if (!cloudEnabled) {
    return (
      <button
        type="button"
        onClick={onClick}
        className="chip border-app-border/20 bg-app-surface-2/60 text-app-muted"
        title="Supabase er ikke konfigurert – data lagres lokalt"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-app-muted" />
        Lokal
      </button>
    );
  }

  let label = 'Synket';
  let dotClass = 'bg-app-success';
  if (state.status === 'syncing') {
    label = 'Synker…';
    dotClass = 'bg-app-strength animate-pulse';
  } else if (state.status === 'offline') {
    label = state.pendingPush > 0 ? `Offline (${state.pendingPush})` : 'Offline';
    dotClass = 'bg-app-muted';
  } else if (state.status === 'error') {
    label = 'Synk-feil';
    dotClass = 'bg-app-danger';
  } else if (state.pendingPush > 0) {
    label = `Venter (${state.pendingPush})`;
    dotClass = 'bg-app-strength';
  }

  return (
    <button
      type="button"
      onClick={onClick}
      className="chip border-app-border/20 bg-app-surface-2/50 text-app-text"
      title={state.lastError ?? (state.lastSyncAt ? `Sist synket ${state.lastSyncAt}` : 'Trykk for å synke')}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
      {label}
    </button>
  );
}
