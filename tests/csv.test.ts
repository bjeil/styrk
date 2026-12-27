import { describe, expect, it } from 'vitest';
import { backupFilename, buildFullBackupJson, buildSessionsCsv, csvFilename } from '../src/lib/csv';
import type { Exercise, Session, Workout } from '../src/lib/types';

describe('csv', () => {
  it('builds UTF-8 BOM semicolon CSV with quoting, superset index, and empty-session row', () => {
    const exercises: Exercise[] = [
      {
        id: 'ex1',
        userId: 'u1',
        name: 'Knebøy; tung',
        type: 'strength',
        strengthKind: 'base',
        bodyPart: 'legs',
        updatedAt: '2026-12-01T00:00:00Z',
        deleted: false,
        dirty: 0
      },
      {
        id: 'ex2',
        userId: 'u1',
        name: 'Løping',
        type: 'cardio',
        strengthKind: null,
        bodyPart: null,
        updatedAt: '2026-12-01T00:00:00Z',
        deleted: false,
        dirty: 0
      }
    ];

    const sessions: Session[] = [
      {
        id: 's1',
        userId: 'u1',
        date: '2026-12-20',
        type: 'strength',
        workoutId: null,
        name: 'Økt A',
        items: [
          {
            kind: 'superset',
            uid: 'ss1',
            entries: [
              { uid: 'e1', exerciseId: 'ex1', sets: 3, reps: 8, weightKg: 80 },
              { uid: 'e2', exerciseId: 'ex2', durationMin: 10, intensity: 6 }
            ]
          }
        ],
        rating: 9,
        comment: 'Bra "form"\nny dag',
        updatedAt: '2026-12-20T10:00:00Z',
        deleted: false,
        dirty: 0
      },
      {
        id: 's2',
        userId: 'u1',
        date: '2026-12-21',
        type: 'cardio',
        workoutId: null,
        name: 'Tom økt',
        items: [],
        rating: 5,
        comment: '',
        updatedAt: '2026-12-21T10:00:00Z',
        deleted: false,
        dirty: 0
      }
    ];

    const csv = buildSessionsCsv(sessions, exercises);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const body = csv.slice(1);
    expect(body).toContain('dato;økt;økttype;rating;kommentar;supersett;øvelse;øvelsestype;base/isolasjon;kroppsdel;sett;reps;vekt_kg;tid_min;intensitet');
    expect(body).toContain('"Bra ""form""\nny dag"');
    expect(body).toContain('"Knebøy; tung"');
    expect(body).toContain(';S1;');
    expect(body).toContain('2026-12-21;Tom økt;Cardio;5;');
    expect(csvFilename('2026-12-26')).toBe('styrk-eksport-2026-12-26.csv');
  });

  it('builds full JSON backup including exercises, workouts with description, and sessions without deleted/sync fields', () => {
    const exercises: Exercise[] = [
      {
        id: 'ex1',
        userId: 'u1',
        name: 'Knebøy',
        type: 'strength',
        strengthKind: 'base',
        bodyPart: 'legs',
        updatedAt: '2026-12-01T00:00:00Z',
        deleted: false,
        dirty: 1
      },
      {
        id: 'ex-del',
        userId: 'u1',
        name: 'Slettet',
        type: 'cardio',
        strengthKind: null,
        bodyPart: null,
        updatedAt: '2026-12-01T00:00:00Z',
        deleted: true,
        dirty: 0
      }
    ];
    const workouts: Workout[] = [
      {
        id: 'w1',
        userId: 'u1',
        name: 'Helkropp A',
        description: 'Fokus på teknikk',
        items: [{ kind: 'exercise', uid: 'i1', entry: { uid: 'e1', exerciseId: 'ex1', sets: 3, reps: 5 } }],
        updatedAt: '2026-12-02T00:00:00Z',
        deleted: false,
        dirty: 1
      },
      {
        id: 'w-del',
        userId: 'u1',
        name: 'Gammel plan',
        items: [],
        updatedAt: '2026-12-02T00:00:00Z',
        deleted: true,
        dirty: 0
      }
    ];
    const sessions: Session[] = [
      {
        id: 's1',
        userId: 'u1',
        date: '2026-12-20',
        type: 'strength',
        workoutId: 'w1',
        name: 'Helkropp A',
        items: [],
        rating: 8,
        comment: 'Bra økt',
        updatedAt: '2026-12-20T10:00:00Z',
        deleted: false,
        dirty: 0
      }
    ];

    const parsed = JSON.parse(
      buildFullBackupJson(exercises, workouts, sessions, '2026-12-27T12:00:00.000Z')
    );
    expect(parsed.version).toBe(1);
    expect(parsed.exportedAt).toBe('2026-12-27T12:00:00.000Z');
    expect(parsed.exercises).toHaveLength(1);
    expect(parsed.exercises[0].name).toBe('Knebøy');
    expect(parsed.exercises[0].userId).toBeUndefined();
    expect(parsed.exercises[0].dirty).toBeUndefined();
    expect(parsed.workouts).toHaveLength(1);
    expect(parsed.workouts[0].description).toBe('Fokus på teknikk');
    expect(parsed.workouts[0].userId).toBeUndefined();
    expect(parsed.workouts[0].dirty).toBeUndefined();
    expect(parsed.sessions).toHaveLength(1);
    expect(parsed.sessions[0].comment).toBe('Bra økt');
    expect(backupFilename('2026-12-27')).toBe('styrk-backup-2026-12-27.json');
  });
});
