import { useEffect, useState } from 'react';

const PRESETS = [60, 90, 120, 180] as const;

function formatClock(sec: number): string {
  const clamped = Math.max(0, sec);
  const m = Math.floor(clamped / 60);
  const s = clamped % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function RestTimer({
  durationSec,
  onChangeDuration,
  autoStart,
  onToggleAutoStart,
  triggerId
}: {
  durationSec: number;
  onChangeDuration: (sec: number) => void;
  autoStart: boolean;
  onToggleAutoStart: () => void;
  /** Økes hver gang et sett krysses av for å auto-starte nedtelling. */
  triggerId: number;
}) {
  const [remaining, setRemaining] = useState<number | null>(null);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (triggerId === 0 || !autoStart) return;
    setRemaining(durationSec);
  }, [triggerId, autoStart, durationSec]);

  useEffect(() => {
    if (remaining == null || remaining <= 0) return;
    const id = setInterval(() => {
      setRemaining((prev) => {
        if (prev == null) return null;
        if (prev <= 1) return 0;
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [remaining != null && remaining > 0]);

  const running = remaining != null && remaining > 0;
  const done = remaining === 0;

  return (
    <div className="card p-2.5 space-y-2">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-2 text-xs font-semibold text-app-text"
        >
          <span aria-hidden="true">⏱</span>
          <span>
            Hviletimer:{' '}
            <span
              className={`tabular-nums ${
                running ? 'text-app-cardio' : done ? 'text-app-success' : 'text-app-muted'
              }`}
            >
              {remaining != null ? (done ? 'Ferdig!' : formatClock(remaining)) : formatClock(durationSec)}
            </span>
          </span>
        </button>

        <div className="flex items-center gap-1">
          {remaining != null ? (
            <>
              <button
                type="button"
                onClick={() => setRemaining((r) => Math.max(0, (r ?? 0) - 15))}
                className="rounded-lg border border-app-border/15 px-2 py-1 text-[11px] font-medium text-app-muted hover:text-app-text"
                aria-label="Trekk fra 15 sekunder"
              >
                -15s
              </button>
              <button
                type="button"
                onClick={() => setRemaining((r) => (r ?? 0) + 15)}
                className="rounded-lg border border-app-border/15 px-2 py-1 text-[11px] font-medium text-app-muted hover:text-app-text"
                aria-label="Legg til 15 sekunder"
              >
                +15s
              </button>
              <button
                type="button"
                onClick={() => setRemaining(null)}
                className="rounded-lg border border-app-border/15 px-2 py-1 text-[11px] font-medium text-app-cardio hover:bg-app-cardio/10"
              >
                {done ? 'Lukk' : 'Hopp over'}
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setRemaining(durationSec)}
              className="rounded-lg border border-app-cardio/40 bg-app-cardio/10 px-2.5 py-1 text-[11px] font-semibold text-app-cardio hover:bg-app-cardio/20"
            >
              Start
            </button>
          )}
        </div>
      </div>

      {running && (
        <div className="h-1.5 w-full rounded-full bg-app-surface-deep overflow-hidden">
          <div
            className="h-full bg-app-cardio transition-all duration-1000 linear"
            style={{ width: `${Math.min(100, (remaining / Math.max(1, durationSec)) * 100)}%` }}
          />
        </div>
      )}

      {open && (
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-app-border/10">
          <div className="flex gap-1">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => {
                  onChangeDuration(p);
                  if (remaining != null) setRemaining(p);
                }}
                className={`chip py-0.5 text-[11px] ${
                  durationSec === p
                    ? 'border-app-cardio bg-app-cardio/20 text-app-text'
                    : 'border-app-border/15 text-app-muted'
                }`}
              >
                {p}s
              </button>
            ))}
          </div>
          <label className="flex items-center gap-1.5 text-[11px] text-app-muted cursor-pointer">
            <input
              type="checkbox"
              checked={autoStart}
              onChange={onToggleAutoStart}
              className="accent-[rgb(var(--app-cardio))]"
            />
            Auto-start ved ✓
          </label>
        </div>
      )}
    </div>
  );
}
