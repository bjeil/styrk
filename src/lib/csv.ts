import { getSessionCardio } from './cardio';
import { todayIso } from './dates';
import { summarizeEntrySets } from './sets';
import {
  BODY_PART_LABELS,
  EXERCISE_TYPE_LABELS,
  STRENGTH_KIND_LABELS,
  type Exercise,
  type Session,
  type Workout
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
  'intensitet',
  'distanse_km',
  'sett_detaljer'
];

/**
 * Genererer semikolon-separert CSV med UTF-8 BOM (Excel-vennlig i Norge).
 * Bevarer navn på arkiverte (soft-deleted) øvelser når `exercises` inneholder dem.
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

    if (s.type === 'cardio' && s.items.length === 0) {
      const cardio = getSessionCardio(s, exMap);
      const row = [
        ...baseCols,
        '',
        cardio?.activity ?? s.name,
        EXERCISE_TYPE_LABELS.cardio,
        '',
        '',
        '',
        '',
        '',
        cardio?.durationMin ?? '',
        cardio?.intensity ?? '',
        cardio?.distanceKm ?? '',
        ''
      ];
      lines.push(row.map(escapeCsvCell).join(';'));
      continue;
    }

    if (s.items.length === 0) {
      const row = [...baseCols, '', '', '', '', '', '', '', '', '', '', '', ''];
      lines.push(row.map(escapeCsvCell).join(';'));
      continue;
    }

    let supersetIndex = 0;
    for (const item of s.items) {
      const ssLabel = item.kind === 'superset' ? `S${++supersetIndex}` : '';
      const entries = item.kind === 'superset' ? item.entries : [item.entry];
      for (const entry of entries) {
        const ex = exMap.get(entry.exerciseId);
        const exName = ex
          ? ex.deleted
            ? `${ex.name} (arkivert)`
            : ex.name
          : '(slettet øvelse)';
        const summary = summarizeEntrySets(entry);
        const refSet = summary.bestSet;
        const row = [
          ...baseCols,
          ssLabel,
          exName,
          ex ? EXERCISE_TYPE_LABELS[ex.type] : '',
          ex?.strengthKind ? STRENGTH_KIND_LABELS[ex.strengthKind] : '',
          ex?.bodyPart ? BODY_PART_LABELS[ex.bodyPart] : '',
          summary.effectiveCount > 0 ? summary.effectiveCount : (entry.sets ?? ''),
          refSet?.reps ?? entry.reps ?? '',
          summary.maxWeightKg ?? refSet?.weightKg ?? entry.weightKg ?? '',
          entry.durationMin ?? '',
          entry.intensity ?? '',
          '',
          summary.setsDetailText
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

export function backupFilename(date: string = todayIso()): string {
  return `styrk-backup-${date}.json`;
}

export interface FullBackupPayload {
  version: 1 | 2;
  exportedAt: string;
  exercises: Omit<Exercise, 'userId' | 'dirty'>[];
  workouts: Omit<Workout, 'userId' | 'dirty'>[];
  sessions: Omit<Session, 'userId' | 'dirty'>[];
}

function stripSyncMeta<T extends { userId: string; dirty: 0 | 1 }>(
  item: T
): Omit<T, 'userId' | 'dirty'> {
  const { userId: _userId, dirty: _dirty, ...rest } = item;
  return rest;
}

/** Genererer portabel JSON-sikkerhetskopi med alle ikke-slettede øvelser, øktplaner og økter. */
export function buildFullBackupJson(
  exercises: Exercise[],
  workouts: Workout[],
  sessions: Session[],
  exportedAt: string = new Date().toISOString()
): string {
  const payload: FullBackupPayload = {
    version: 2,
    exportedAt,
    exercises: exercises.filter((e) => !e.deleted).map(stripSyncMeta),
    workouts: workouts.filter((w) => !w.deleted).map(stripSyncMeta),
    sessions: sessions.filter((s) => !s.deleted).map(stripSyncMeta)
  };
  return JSON.stringify(payload, null, 2);
}

/** Validerer og parser en eksportert JSON-sikkerhetskopi (versjon 1 eller 2). */
export function parseFullBackupJson(raw: string): FullBackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('Ugyldig JSON-fil.');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new Error('Sikkerhetskopien mangler gyldig innhold.');
  }
  const obj = parsed as Record<string, unknown>;
  if (obj.version !== 1 && obj.version !== 2) {
    throw new Error('Ukjent formatversjon i sikkerhetskopien.');
  }
  if (!Array.isArray(obj.exercises) || !Array.isArray(obj.workouts) || !Array.isArray(obj.sessions)) {
    throw new Error('Sikkerhetskopien mangler tabellene exercises, workouts eller sessions.');
  }
  for (const ex of obj.exercises) {
    if (!ex || typeof ex !== 'object' || typeof (ex as any).id !== 'string' || typeof (ex as any).name !== 'string') {
      throw new Error('En øvelse i sikkerhetskopien har ugyldig format.');
    }
  }
  for (const w of obj.workouts) {
    if (!w || typeof w !== 'object' || typeof (w as any).id !== 'string' || typeof (w as any).name !== 'string') {
      throw new Error('En øktplan i sikkerhetskopien har ugyldig format.');
    }
  }
  for (const s of obj.sessions) {
    if (!s || typeof s !== 'object' || typeof (s as any).id !== 'string' || typeof (s as any).date !== 'string') {
      throw new Error('En økt i sikkerhetskopien har ugyldig format.');
    }
  }
  return {
    version: obj.version,
    exportedAt: typeof obj.exportedAt === 'string' ? obj.exportedAt : new Date().toISOString(),
    exercises: obj.exercises as FullBackupPayload['exercises'],
    workouts: obj.workouts as FullBackupPayload['workouts'],
    sessions: obj.sessions as FullBackupPayload['sessions']
  };
}

async function shareOrDownloadFile(
  content: string,
  filename: string,
  mimeType: string,
  shareTitle: string
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const blob = new Blob([content], { type: mimeType });
  const file = new File([blob], filename, { type: mimeType });

  const nav = typeof navigator !== 'undefined' ? navigator : undefined;
  if (nav && typeof nav.canShare === 'function' && typeof nav.share === 'function') {
    try {
      if (nav.canShare({ files: [file] })) {
        await nav.share({ files: [file], title: shareTitle });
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

/** Deler CSV via native share sheet (iOS/Android) med nedlasting som fallback. */
export async function shareOrDownloadCsv(
  sessions: Session[],
  exercises: Exercise[],
  date: string = todayIso()
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const csv = buildSessionsCsv(sessions, exercises);
  return shareOrDownloadFile(
    csv,
    csvFilename(date),
    'text/csv;charset=utf-8',
    'Styrk treningslogg'
  );
}

/** Deler full JSON-sikkerhetskopi via native share sheet (iOS/Android) med nedlasting som fallback. */
export async function shareOrDownloadFullBackup(
  exercises: Exercise[],
  workouts: Workout[],
  sessions: Session[],
  date: string = todayIso()
): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const json = buildFullBackupJson(exercises, workouts, sessions);
  return shareOrDownloadFile(
    json,
    backupFilename(date),
    'application/json;charset=utf-8',
    'Styrk sikkerhetskopi'
  );
}
