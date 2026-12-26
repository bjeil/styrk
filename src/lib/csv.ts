import { todayIso } from './dates';
import {
  BODY_PART_LABELS,
  EXERCISE_TYPE_LABELS,
  STRENGTH_KIND_LABELS,
  type Exercise,
  type Session
} from './types';

function escapeCsvCell(value: string | number | null | undefined): string {
  if (value == null) return '';
  const str = String(value);
  if (/[;"\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const HEADER = [
  'dato',
  'økt',
  'økttype',
  'rating',
  'kommentar',
  'supersett',
  'øvelse',
  'øvelsestype',
  'base/isolasjon',
  'kroppsdel',
  'sett',
  'reps',
  'vekt_kg',
  'tid_min',
  'intensitet'
];

/**
 * Genererer semikolon-separert CSV med UTF-8 BOM (Excel-vennlig i Norge).
 * Én rad per logget øvelse; økter uten øvelser får én tom rad.
 */
export function buildSessionsCsv(sessions: Session[], exercises: Exercise[]): string {
  const exMap = new Map(exercises.map((e) => [e.id, e]));
  const active = sessions
    .filter((s) => !s.deleted)
    .sort((a, b) => a.date.localeCompare(b.date) || a.updatedAt.localeCompare(b.updatedAt));

  const lines: string[] = [HEADER.join(';')];

  for (const s of active) {
    const baseCols = [
      s.date,
      s.name,
      EXERCISE_TYPE_LABELS[s.type],
      s.rating,
      s.comment
    ];

    if (s.items.length === 0) {
      const row = [...baseCols, '', '', '', '', '', '', '', '', '', ''];
      lines.push(row.map(escapeCsvCell).join(';'));
      continue;
    }

    let supersetIndex = 0;
    for (const item of s.items) {
      const ssLabel = item.kind === 'superset' ? `S${++supersetIndex}` : '';
      const entries = item.kind === 'superset' ? item.entries : [item.entry];
      for (const entry of entries) {
        const ex = exMap.get(entry.exerciseId);
        const row = [
          ...baseCols,
          ssLabel,
          ex?.name ?? '(slettet øvelse)',
          ex ? EXERCISE_TYPE_LABELS[ex.type] : '',
          ex?.strengthKind ? STRENGTH_KIND_LABELS[ex.strengthKind] : '',
          ex?.bodyPart ? BODY_PART_LABELS[ex.bodyPart] : '',
          entry.sets ?? '',
          entry.reps ?? '',
          entry.weightKg ?? '',
          entry.durationMin ?? '',
          entry.intensity ?? ''
        ];
        lines.push(row.map(escapeCsvCell).join(';'));
      }
    }
  }

  return '\uFEFF' + lines.join('\r\n');
}

export function csvFilename(date: string = todayIso()): string {
  return `styrk-eksport-${date}.csv`;
}

/** Deler CSV via native share sheet (iOS/Android) med nedlasting som fallback. */
export async function shareOrDownloadCsv(
  sessions: Session[],
  exercises: Exercise[],
  date: string = todayIso()
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const csv = buildSessionsCsv(sessions, exercises);
  const filename = csvFilename(date);
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const file = new File([blob], filename, { type: 'text/csv;charset=utf-8' });

  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (nav && typeof nav.canShare === 'function' && typeof nav.share === 'function') {
    try {
      if (nav.canShare({ files: [file] })) {
        await nav.share({ files: [file], title: 'Styrk treningslogg' });
        return 'shared';
      }
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') {
        return 'cancelled';
      }
      // Fall through to download
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return 'downloaded';
}
