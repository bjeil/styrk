export function RatingPicker({
  value,
  onChange,
  label = 'Vurdering (1–10)',
  tone = 'strength'
}: {
  value: number | null;
  onChange: (val: number | null) => void;
  label?: string;
  tone?: 'strength' | 'cardio';
}) {
  const activeClass =
    tone === 'cardio'
      ? 'bg-app-cardio border-app-cardio text-brand-blue-deep'
      : 'bg-app-strength border-app-strength text-app-on-strength';

  return (
    <div>
      <div className="flex items-center justify-between mb-1.5">
        <span className="text-xs font-medium text-app-muted">{label}</span>
        {value != null && (
          <button
            type="button"
            onClick={() => onChange(null)}
            className="text-[11px] text-app-muted hover:text-app-text"
          >
            Fjern ({value}/10)
          </button>
        )}
      </div>
      <div className="grid grid-cols-10 gap-1">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => {
          const active = value === n;
          return (
            <button
              key={n}
              type="button"
              onClick={() => onChange(active ? null : n)}
              aria-label={`${label}: ${n}`}
              aria-pressed={active}
              className={[
                'rounded-lg py-2 text-xs font-semibold tabular-nums transition border',
                active
                  ? activeClass
                  : 'border-app-border/15 bg-app-surface-deep text-app-text hover:bg-app-hover/10'
              ].join(' ')}
            >
              {n}
            </button>
          );
        })}
      </div>
    </div>
  );
}
