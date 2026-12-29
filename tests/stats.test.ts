import { describe, expect, it } from 'vitest';
import {
  buildLast30DaysTable,
  computeCardioByActivity,
  computeExercisePRs,
  computeSummaryStats,
  computeWeeklyCadence,
  computeWeightTrend,
  countLoggedByBodyPart,
  countSessionsPerExercise,
  filterSessionsByPeriod
} from '../src/lib/stats';
import type { Exercise, Session } from '../src/lib/types';

const exSquat: Exercise = {
  id: 'squat',
  userId: 'u1',
  name: 'Knebøy',
  type: 'strength',
  strengthKind: 'base',
  bodyPart: 'legs',
  updatedAt: '2026-12-01T00:00:00Z',
  deleted: false,
  dirty: 0
};
const exCurl: Exercise = {
  id: 'curl',
  userId: 'u1',
  name: 'Bicepscurl',
  type: 'strength',
  strengthKind: 'isolation',
  bodyPart: 'arms',
  updatedAt: '2026-12-01T00:00:00Z',
  deleted: false,
  dirty: 0
};
const exRun: Exercise = {
  id: 'run',
  userId: 'u1',
  name: 'Løping',
  type: 'cardio',
  strengthKind: null,
  bodyPart: null,
  updatedAt: '2026-12-01T00:00:00Z',
  deleted: false,
  dirty: 0
};

const exercises = [exSquat, exCurl, exRun];
const exMap = new Map(exercises.map((e) => [e.id, e]));

const sessions: Session[] = [
  {
    id: 's1',
    userId: 'u1',
    date: '2026-12-26',
    type: 'strength',
    workoutId: null,
    name: 'Bein',
    items: [
      { kind: 'exercise', uid: 'i1', entry: { uid: 'e1', exerciseId: 'squat', sets: 3, reps: 5, weightKg: 100 } },
      {
        kind: 'superset',
        uid: 'i2',
        entries: [
          {
            uid: 'e2',
            exerciseId: 'squat',
            setRows: [
              { uid: 'sr1', reps: 8, weightKg: 80, completed: true },
              { uid: 'sr2', reps: 6, weightKg: 85, completed: true }
            ]
          },
          { uid: 'e3', exerciseId: 'curl', sets: 3, reps: 10, weightKg: 12.5 }
        ]
      }
    ],
    rating: 8,
    comment: '',
    updatedAt: '2026-12-26T10:00:00Z',
    deleted: false,
    dirty: 0
  },
  {
    id: 's2',
    userId: 'u1',
    date: '2026-12-26',
    type: 'cardio',
    workoutId: null,
    name: 'Joggetur',
    items: [],
    cardio: { activity: 'Løping', durationMin: 40, intensity: 7, distanceKm: 7.5 },
    rating: 6,
    comment: '',
    updatedAt: '2026-12-26T14:00:00Z',
    deleted: false,
    dirty: 0
  },
  {
    id: 's3',
    userId: 'u1',
    date: '2026-12-10',
    type: 'strength',
    workoutId: null,
    name: 'Bein gammel',
    items: [
      { kind: 'exercise', uid: 'i4', entry: { uid: 'e5', exerciseId: 'squat', sets: 3, reps: 5, weightKg: 90 } }
    ],
    rating: 9,
    comment: '',
    updatedAt: '2026-12-10T10:00:00Z',
    deleted: false,
    dirty: 0
  },
  {
    id: 's4',
    userId: 'u1',
    date: '2026-09-01',
    type: 'cardio',
    workoutId: null,
    name: 'Veldig gammel',
    items: [{ kind: 'exercise', uid: 'i5', entry: { uid: 'e6', exerciseId: 'run', durationMin: 60, intensity: 8 } }],
    rating: null,
    comment: '',
    updatedAt: '2026-09-01T10:00:00Z',
    deleted: false,
    dirty: 0
  }
];

describe('stats', () => {
  it('filters sessions by period', () => {
    expect(filterSessionsByPeriod(sessions, '7d', '2026-12-26').map((s) => s.id)).toEqual(['s1', 's2']);
    expect(filterSessionsByPeriod(sessions, '30d', '2026-12-26').map((s) => s.id)).toEqual(['s1', 's2', 's3']);
    expect(filterSessionsByPeriod(sessions, 'all', '2026-12-26')).toHaveLength(4);
  });

  it('computes summary stats accurately including per-set volume and cardio distance', () => {
    const s = computeSummaryStats(sessions, exMap);
    expect(s.totalSessions).toBe(4);
    expect(s.strengthSessions).toBe(2);
    expect(s.cardioSessions).toBe(2);
    expect(s.activeDays).toBe(3);
    expect(s.avgRating).toBe(7.7);
    expect(s.totalCardioMin).toBe(100);
    expect(s.totalCardioDistanceKm).toBe(7.5);
    // volume: 3*5*100 (1500) + (8*80 + 6*85) (1150) + 3*10*12.5 (375) + 3*5*90 (1350) = 4375
    expect(s.totalVolumeKg).toBe(4375);
  });

  it('counts logged exercises and effective sets by body part and sessions per exercise', () => {
    const recent = filterSessionsByPeriod(sessions, '7d', '2026-12-26');
    const bp = countLoggedByBodyPart(recent, exercises);
    expect(bp.cardioLoggedCount).toBe(1);
    expect(bp.byBodyPart.find((x) => x.bodyPart === 'legs')).toEqual({
      bodyPart: 'legs',
      loggedCount: 2,
      totalSets: 5,
      catalogCount: 1
    });

    const perEx = countSessionsPerExercise(sessions, [exSquat, exCurl]);
    expect(perEx.map((x) => [x.exercise.id, x.sessionCount])).toEqual([
      ['squat', 2],
      ['curl', 1]
    ]);
  });

  it('computes weight/e1RM trend and exercise PRs', () => {
    const trend = computeWeightTrend(sessions, 'squat');
    expect(trend).toEqual([
      { date: '2026-12-10', maxWeightKg: 90, bestE1rm: 105 },
      { date: '2026-12-26', maxWeightKg: 100, bestE1rm: 116.7 }
    ]);

    const prs = computeExercisePRs(sessions, 'squat');
    expect(prs.maxWeightKg).toBe(100);
    expect(prs.bestE1rm).toBe(116.7);
    expect(prs.maxWeightDate).toBe('2026-12-26');
  });

  it('computes weekly cadence and cardio breakdown by activity', () => {
    const cadence = computeWeeklyCadence(sessions, 4, '2026-12-26');
    expect(cadence).toHaveLength(4);
    expect(cadence[3].strength).toBe(1);
    expect(cadence[3].cardio).toBe(1);

    const byAct = computeCardioByActivity(sessions, exMap);
    expect(byAct).toHaveLength(1);
    expect(byAct[0]).toEqual({
      activity: 'Løping',
      sessionCount: 2,
      totalMin: 100,
      totalDistanceKm: 7.5,
      avgIntensity: 7.5
    });
  });

  it('builds 30-day table with averaged rating, strength sets, and cardio activity filter', () => {
    const table = buildLast30DaysTable(sessions, '2026-12-26', 'squat', exMap);
    expect(table).toHaveLength(30);
    expect(table[0].date).toBe('2026-12-26');
    expect(table[0].hasStrength).toBe(true);
    expect(table[0].hasCardio).toBe(true);
    expect(table[0].rating).toBe(7);
    expect(table[0].hasFilterMatch).toBe(true);
    expect(table[0].setsText).toBe('3 / 2');
    expect(table[0].weightText).toBe('100 kg / 85 kg');

    const cardioTable = buildLast30DaysTable(sessions, '2026-12-26', 'cardio:Løping', exMap);
    expect(cardioTable[0].hasFilterMatch).toBe(true);
    expect(cardioTable[0].durationText).toBe('40 min');
    expect(cardioTable[0].intensityText).toBe('7/10');
  });
});
