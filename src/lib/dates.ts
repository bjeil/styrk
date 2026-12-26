import { format, parseISO, subDays, addDays, startOfMonth, endOfMonth, startOfWeek, endOfWeek, eachDayOfInterval } from 'date-fns';
import { nb } from 'date-fns/locale';

/** Lokal dagsdato som YYYY-MM-DD (aldri toISOString, for å unngå tidssoneforskyvning). */
export function todayIso(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function toIsoDate(d: Date): string {
  return format(d, 'yyyy-MM-dd');
}

export function parseIsoDate(iso: string): Date {
  return parseISO(iso);
}

/** Formaterer YYYY-MM-DD til dd.MM.yy (f.eks. 12.12.26). */
export function formatShortDate(iso: string): string {
  return format(parseISO(iso), 'dd.MM.yy', { locale: nb });
}

/** Formaterer YYYY-MM-DD til f.eks. «26. des. 2026». */
export function formatLongDate(iso: string): string {
  return format(parseISO(iso), 'd. MMM yyyy', { locale: nb });
}

/** Kort norsk ukedagsnavn (man, tir, ons, ...). */
export function weekdayShort(iso: string): string {
  const raw = format(parseISO(iso), 'EEE', { locale: nb });
  return raw.replace('.', '');
}

/** Månedsnavn + år (f.eks. «desember 2026»). */
export function formatMonthYear(d: Date): string {
  const s = format(d, 'LLLL yyyy', { locale: nb });
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Returnerer de siste N dagene fra og med `today` (nyeste først). */
export function lastNDays(n: number, today: string): string[] {
  const end = parseISO(today);
  const res: string[] = [];
  for (let i = 0; i < n; i++) {
    res.push(toIsoDate(subDays(end, i)));
  }
  return res;
}

/** Returnerer datoer i kalendervisningen for måneden (mandag som første dag). */
export function monthGridDates(monthDate: Date): string[] {
  const start = startOfWeek(startOfMonth(monthDate), { weekStartsOn: 1 });
  const end = endOfWeek(endOfMonth(monthDate), { weekStartsOn: 1 });
  return eachDayOfInterval({ start, end }).map(toIsoDate);
}

export function shiftDate(iso: string, days: number): string {
  return toIsoDate(addDays(parseISO(iso), days));
}

export function formatDuration(minutes: number | null | undefined): string {
  if (minutes == null || Number.isNaN(minutes) || minutes <= 0) return '–';
  const rounded = Math.round(minutes * 10) / 10;
  if (rounded >= 60) {
    const hrs = Math.floor(rounded / 60);
    const rem = Math.round(rounded - hrs * 60);
    return rem > 0 ? `${hrs} t ${rem} min` : `${hrs} t`;
  }
  return `${rounded} min`;
}

export function formatNumber(n: number, decimals = 1): string {
  return n.toLocaleString('nb-NO', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals
  });
}
