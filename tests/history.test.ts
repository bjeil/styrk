import { describe, expect, it } from 'vitest';
import {
  buildLastPerformanceMap,
  exerciseHistory,
  formatLastPerformance,
  lastPerformance
} from '../src/lib/history';
import type { Session } from '../src/lib/types';

const makeSession = (
  id: string,
  date: string,
  exerciseId: string,
  values: { sets?: number | null; reps?: number | null; weightKg?: number | null; durationMin?: number | null; intensity?: number | null },
  updatedAt = `${date}T10:00:00.000Z`,
  deleted = false
): Session => ({
  id,
  userId: 'u1',
  date,
  type: values.durationMin != null ? 'cardio' : 'strength',
  workoutId: null,
  name: `Session ${id}`,
  items: [
    {
      kind: 'exercise',
      uid: `i-${id}`,
      entry: { uid: `e-${id}`, exerciseId, ...values }
    }
  ],
  rating: 8,
  comment: '',
  updatedAt,
  deleted,
  dirty: 0
});

describe('history', () => {
  it('returns history sorted newest first and excludes deleted and current session', () => {
    const sessions = [
      makeSession('s1', '2026-12-01', 'squat', { sets: 3, reps: 8, weightKg: 60 }),
      makeSession('s2', '2026-12-10', 'squat', { sets: 3, reps: 8, weightKg: 65 }),
      makeSession('s3', '2026-12-12', 'squat', { sets: 3, reps: 8, weightKg: 70 }, undefined, true),
      makeSession('s4', '2026-12-15', 'squat', { sets: 3, reps: 8, weightKg: 72.5 })
    ];

    const hist = exerciseHistory(sessions, 'squat', 's4');
    expect(hist.map((h) => h.sessionId)).toEqual(['s2', 's1']);
  });

  it('finds last performance on or before target date and builds O(1) map', () => {
    const sessions = [
      makeSession('s1', '2026-12-01', 'squat', { sets: 3, reps: 8, weightKg: 60 }),
      makeSession('s2', '2026-12-10', 'squat', { sets: 3, reps: 8, weightKg: 65 }),
      makeSession('s3', '2026-12-20', 'squat', { sets: 3, reps: 8, weightKg: 70 }),
      makeSession('c1', '2026-12-11', 'bench', { sets: 4, reps: 6, weightKg: 80 })
    ];

    const prev = lastPerformance(sessions, 'squat', '2026-12-12');
    expect(prev?.weightKg).toBe(65);
    expect(formatLastPerformance(prev, false)).toBe('Sist: 3 × 8 @ 65 kg (10.12.26)');

    const map = buildLastPerformanceMap(sessions, '2026-12-12');
    expect(map.get('squat')?.weightKg).toBe(65);
    expect(map.get('bench')?.weightKg).toBe(80);
    expect(map.get('missing')).toBeUndefined();

    expect(lastPerformance(sessions, 'squat', '2026-11-30')).toBeNull();
    expect(formatLastPerformance(null, false)).toBe('Ingen tidligere logg');
  });

  it('formats cardio last performance properly', () => {
    const sessions = [
      makeSession('c1', '2026-12-11', 'run', { durationMin: 45, intensity: 7 })
    ];
    const prev = lastPerformance(sessions, 'run', '2026-12-12');
    expect(formatLastPerformance(prev, true)).toBe('Sist: 45 min · intensitet 7/10 (11.12.26)');
  });
});
