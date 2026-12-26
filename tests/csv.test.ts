import { describe, expect, it } from 'vitest';
import { buildSessionsCsv, csvFilename } from '../src/lib/csv';
import type { Exercise, Session } from '../src/lib/types';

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
});
