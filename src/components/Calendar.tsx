import { addMonths, format, isSameMonth, parseISO } from 'date-fns';
import { formatMonthYear, monthGridDates, todayIso } from '../lib/dates';
import type { Session } from '../lib/types';

const WEEKDAYS = ['Ma', 'Ti', 'On', 'To', 'Fr', 'Lø', 'Sø'];

export function Calendar({
  monthDate,
  selectedDate,
  sessions,
  onSelectDate,
  onChangeMonth
}: {
  monthDate: Date;
  selectedDate: string;
  sessions: Session[];
  onSelectDate: (iso: string) => void;
  onChangeMonth: (next: Date) => void;
}) {
  const today = todayIso();
  const grid = monthGridDates(monthDate);

  const markers = new Map<string, { strength: boolean; cardio: boolean }>();
  for (const s of sessions) {
    if (s.deleted) continue;
    const prev = markers.get(s.date) ?? { strength: false, cardio: false };
    if (s.type === 'strength') prev.strength = true;
    else prev.cardio = true;
    markers.set(s.date, prev);
  }

  return (
    <div className="card p-3">
      <div className="flex items-center justify-between mb-2">
        <button
          type="button"
          onClick={() => onChangeMonth(addMonths(monthDate, -1))}
          aria-label="Forrige måned"
          className="rounded-lg px-2.5 py-1 text-app-muted hover:bg-app-hover/10 hover:text-app-text"
        >
          ‹
        </button>
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold">{formatMonthYear(monthDate)}</span>
          {!isSameMonth(monthDate, parseISO(today)) && (
            <button
              type="button"
              onClick={() => {
                onChangeMonth(parseISO(today));
                onSelectDate(today);
              }}
              className="text-[11px] font-medium text-app-strength hover:underline"
            >
              I dag
            </button>
          )}
        </div>
        <button
          type="button"
          onClick={() => onChangeMonth(addMonths(monthDate, 1))}
          aria-label="Neste måned"
          className="rounded-lg px-2.5 py-1 text-app-muted hover:bg-app-hover/10 hover:text-app-text"
        >
          ›
        </button>
      </div>

      <div className="grid grid-cols-7 gap-1 mb-1">
        {WEEKDAYS.map((wd) => (
          <div key={wd} className="text-center text-[11px] font-medium text-app-muted py-0.5">
            {wd}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-7 gap-1">
        {grid.map((iso) => {
          const d = parseISO(iso);
          const inMonth = isSameMonth(d, monthDate);
          const isSelected = iso === selectedDate;
          const isToday = iso === today;
          const m = markers.get(iso);

          return (
            <button
              key={iso}
              type="button"
              onClick={() => onSelectDate(iso)}
              aria-label={`Velg ${iso}`}
              aria-pressed={isSelected}
              className={[
                'relative flex flex-col items-center justify-center rounded-xl py-1.5 text-xs tabular-nums transition',
                inMonth ? 'text-app-text' : 'text-app-muted/40',
                isSelected
                  ? 'bg-app-strength text-brand-blue-deep font-bold shadow-sm'
                  : isToday
                    ? 'ring-1 ring-app-strength/70 font-semibold bg-app-surface-2/40'
                    : 'hover:bg-app-hover/10'
              ].join(' ')}
            >
              <span className={isSelected ? 'text-brand-blue-deep light:text-white' : ''}>
                {format(d, 'd')}
              </span>
              <span className="flex items-center gap-0.5 h-1.5 mt-0.5">
                {m?.strength && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-brand-blue-deep' : 'bg-app-strength'}`}
                    title="Styrke"
                  />
                )}
                {m?.cardio && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full ${isSelected ? 'bg-sky-900' : 'bg-app-cardio'}`}
                    title="Cardio"
                  />
                )}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex items-center justify-center gap-4 mt-2 pt-2 border-t border-app-border/10 text-[11px] text-app-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-app-strength" />
          Styrke
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2 h-2 rounded-full bg-app-cardio" />
          Cardio
        </span>
      </div>
    </div>
  );
}
