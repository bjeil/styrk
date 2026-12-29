import { describe, expect, it } from 'vitest';
import { backupFilename, buildFullBackupJson, buildSessionsCsv, csvFilename } from '../src/lib/csv';
import type { Exercise, Session, Workout } from '../src/lib/types';

describe('csv', () => {
  it('builds UTF-8 BOM semicolon CSV with archived exercise names, set details, and session-level cardio', () => {
    const exercises: Exercise[] = [
      {
        id: 'ex1',
        userId: 'u1',
        name: 'Knebøy; tung',
        type: 'strength',
        strengthKind: 'base',
        bodyPart: 'legs',
        updatedAt: '2026-12-01T00:00:00Z',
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
        workoutId: null,
        name: 'Økt A',
        items: [
          {
            kind: 'superset',
            uid: 'ss1',
            entries: [
              {
                uid: 'e1',
                exerciseId: 'ex1',
                setRows: [
                  { uid: 'r1', reps: 8, weightKg: 80, completed: true },
                  { uid: 'r2', reps: 6, weightKg: 90, completed: true }
                ]
              }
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
        name: 'Rolig tur',
        items: [],
        cardio: { activity: 'Løping', durationMin: 45, intensity: 7, distanceKm: 8.2 },
        rating: 8,
        comment: '',
        updatedAt: '2026-12-21T10:00:00Z',
        deleted: false,
        dirty: 0
      }
    ];

    const csv = buildSessionsCsv(sessions, exercises);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    const body = csv.slice(1);
    expect(body).toContain(
      'dato;økt;økttype;rating;kommentar;supersett;øvelse;øvelsestype;base/isolasjon;kroppsdel;sett;reps;vekt_kg;tid_min;intensitet;distanse_km;sett_detaljer'
    );
    expect(body).toContain('"Bra ""form""\nny dag"');
    expect(body).toContain('"Knebøy; tung (arkivert)"');
    expect(body).toContain(';S1;');
    expect(body).toContain('80kg×8, 90kg×6');
    expect(body).toContain('2026-12-21;Rolig tur;Cardio;8;;');
    expect(body).toContain(';Løping;Cardio;;;;;;45;7;8.2;');
    expect(csvFilename('2026-12-26')).toBe('styrk-eksport-2026-12-26.csv');
  });

  it('builds full v2 JSON backup without deleted or sync meta fields', () => {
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
    expect(parsed.version).toBe(2);
    expect(parsed.exportedAt).toBe('2026-12-27T12:00:00.000Z');
    expect(parsed.exercises).toHaveLength(1);
    expect(parsed.exercises[0].userId).toBeUndefined();
    expect(parsed.exercises[0].dirty).toBeUndefined();
    expect(parsed.workouts[0].description).toBe('Fokus på teknikk');
    expect(backupFilename('2026-12-27')).toBe('styrk-backup-2026-12-27.json');
  });
});
