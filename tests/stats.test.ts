import { describe, expect, it } from 'vitest';
import {
  buildLast30DaysTable,
  computeSummaryStats,
  computeWeightTrend,
  countExercisesByBodyPart,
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
      { kind: 'superset', uid: 'i2', entries: [
        { uid: 'e2', exerciseId: 'squat', sets: 2, reps: 8, weightKg: 80 },
        { uid: 'e3', exerciseId: 'curl', sets: 3, reps: 10, weightKg: 12.5 }
      ] }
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
    items: [
      { kind: 'exercise', uid: 'i3', entry: { uid: 'e4', exerciseId: 'run', durationMin: 40, intensity: 7 } }
    ],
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

  it('computes summary stats accurately', () => {
    const s = computeSummaryStats(sessions, exMap);
    expect(s.totalSessions).toBe(4);
    expect(s.strengthSessions).toBe(2);
    expect(s.cardioSessions).toBe(2);
    expect(s.activeDays).toBe(3);
    expect(s.avgRating).toBe(7.7); // (8+6+9)/3 = 7.666 -> 7.7
    expect(s.totalCardioMin).toBe(100);
    // volume: 3*5*100 (1500) + 2*8*80 (1280) + 3*10*12.5 (375) + 3*5*90 (1350) = 4505
    expect(s.totalVolumeKg).toBe(4505);
  });

  it('counts exercises by body part and sessions per exercise', () => {
    const bp = countExercisesByBodyPart(exercises);
    expect(bp.cardioCount).toBe(1);
    expect(bp.byBodyPart.find((x) => x.bodyPart === 'legs')?.count).toBe(1);
    expect(bp.byBodyPart.find((x) => x.bodyPart === 'arms')?.count).toBe(1);
    expect(bp.byBodyPart.find((x) => x.bodyPart === 'chest')?.count).toBe(0);

    const perEx = countSessionsPerExercise(sessions, exercises);
    expect(perEx.map((x) => [x.exercise.id, x.sessionCount])).toEqual([
      ['squat', 2],
      ['run', 2],
      ['curl', 1]
    ]);
  });

  it('counts logged exercises and sets by body part for filtered sessions', () => {
    const recent = filterSessionsByPeriod(sessions, '7d', '2026-12-26');
    const bp = countLoggedByBodyPart(recent, exercises);
    expect(bp.cardioLoggedCount).toBe(1);
    expect(bp.cardioCatalogCount).toBe(1);
    // s1 has 2 squat entries (3 + 2 = 5 sets) and 1 curl entry (3 sets)
    expect(bp.byBodyPart.find((x) => x.bodyPart === 'legs')).toEqual({
      bodyPart: 'legs',
      loggedCount: 2,
      totalSets: 5,
      catalogCount: 1
    });
    expect(bp.byBodyPart.find((x) => x.bodyPart === 'arms')).toEqual({
      bodyPart: 'arms',
      loggedCount: 1,
      totalSets: 3,
      catalogCount: 1
    });
    expect(bp.byBodyPart.find((x) => x.bodyPart === 'chest')).toEqual({
      bodyPart: 'chest',
      loggedCount: 0,
      totalSets: 0,
      catalogCount: 0
    });

    const allBp = countLoggedByBodyPart(sessions, exercises);
    expect(allBp.cardioLoggedCount).toBe(2);
    expect(allBp.byBodyPart.find((x) => x.bodyPart === 'legs')?.loggedCount).toBe(3);
    expect(allBp.byBodyPart.find((x) => x.bodyPart === 'legs')?.totalSets).toBe(8);
  });

  it('computes max weight per day trend sorted ascending', () => {
    const trend = computeWeightTrend(sessions, 'squat');
    expect(trend).toEqual([
      { date: '2026-12-10', maxWeightKg: 90 },
      { date: '2026-12-26', maxWeightKg: 100 }
    ]);
  });

  it('builds 30-day table with averaged same-day rating and exercise filter columns', () => {
    const table = buildLast30DaysTable(sessions, '2026-12-26', 'squat');
    expect(table).toHaveLength(30);
    expect(table[0].date).toBe('2026-12-26');
    expect(table[0].hasStrength).toBe(true);
    expect(table[0].hasCardio).toBe(true);
    expect(table[0].rating).toBe(7); // (8+6)/2
    expect(table[0].hasExercise).toBe(true);
    expect(table[0].setsText).toBe('3 / 2');
    expect(table[0].repsText).toBe('5 / 8');
    expect(table[0].weightText).toBe('100 kg / 80 kg');

    const emptyDay = table[1];
    expect(emptyDay.hasStrength).toBe(false);
    expect(emptyDay.hasCardio).toBe(false);
    expect(emptyDay.rating).toBeNull();
    expect(emptyDay.hasExercise).toBe(false);

    const cardioTable = buildLast30DaysTable(sessions, '2026-12-26', 'run');
    expect(cardioTable[0].hasExercise).toBe(true);
    expect(cardioTable[0].durationText).toBe('40 min');
    expect(cardioTable[0].intensityText).toBe('7/10');
  });
});
