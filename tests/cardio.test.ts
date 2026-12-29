import { describe, expect, it } from 'vitest';
import {
  formatCardioSummary,
  formatLastCardio,
  getRecentCardioActivities,
  getSessionCardio,
  lastCardioByActivity
} from '../src/lib/cardio';
import type { Exercise, Session } from '../src/lib/types';

const exRun: Exercise = {
  id: 'run-legacy',
  userId: 'u1',
  name: 'Løping',
  type: 'cardio',
  strengthKind: null,
  bodyPart: null,
  updatedAt: '2026-12-01T00:00:00Z',
  deleted: false,
  dirty: 0
};
const exMap = new Map([[exRun.id, exRun]]);

const sessions: Session[] = [
  {
    id: 'c-new',
    userId: 'u1',
    date: '2026-12-20',
    type: 'cardio',
    workoutId: null,
    name: 'Skitur i marka',
    items: [],
    cardio: { activity: 'Ski', durationMin: 90, intensity: 7, distanceKm: 18.5 },
    rating: 9,
    comment: '',
    updatedAt: '2026-12-20T10:00:00Z',
    deleted: false,
    dirty: 0
  },
  {
    id: 'c-legacy',
    userId: 'u1',
    date: '2026-12-10',
    type: 'cardio',
    workoutId: null,
    name: 'Rolig jogg',
    items: [
      { kind: 'exercise', uid: 'i1', entry: { uid: 'e1', exerciseId: 'run-legacy', durationMin: 40, intensity: 6 } }
    ],
    rating: 7,
    comment: '',
    updatedAt: '2026-12-10T10:00:00Z',
    deleted: false,
    dirty: 0
  }
];

describe('cardio helpers', () => {
  it('reads both session-level cardio and legacy item-based cardio', () => {
    expect(getSessionCardio(sessions[0], exMap)).toEqual({
      activity: 'Ski',
      durationMin: 90,
      intensity: 7,
      distanceKm: 18.5
    });
    expect(getSessionCardio(sessions[1], exMap)).toEqual({
      activity: 'Løping',
      durationMin: 40,
      intensity: 6,
      distanceKm: null
    });
  });

  it('orders recent activities first and deduplicates presets case-insensitively', () => {
    const recent = getRecentCardioActivities(sessions, exMap);
    expect(recent[0]).toBe('Ski');
    expect(recent[1]).toBe('Løping');
    expect(recent.filter((a) => a.toLowerCase() === 'ski')).toHaveLength(1);
    expect(recent.filter((a) => a.toLowerCase() === 'løping')).toHaveLength(1);
  });

  it('finds last cardio session by activity and formats summary', () => {
    const last = lastCardioByActivity(sessions, 'ski', '2026-12-28', undefined, exMap);
    expect(last?.durationMin).toBe(90);
    expect(last?.distanceKm).toBe(18.5);
    expect(formatCardioSummary(last)).toBe('1 t 30 min · 18,5 km · intensitet 7/10');
    expect(formatLastCardio(last)).toContain('Sist: 1 t 30 min · 18,5 km · intensitet 7/10 (20.12.26)');
  });
});
