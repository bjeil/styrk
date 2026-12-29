import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { buildFullBackupJson, parseFullBackupJson } from '../src/lib/csv';
import { StyrkDB, importFullBackup, listAllExercises, listSessions, listWorkouts } from '../src/lib/db';
import type { Exercise, Session, Workout } from '../src/lib/types';

describe('JSON backup import/export', () => {
  let database: StyrkDB;

  beforeEach(async () => {
    database = new StyrkDB(`backup-db-${Math.random()}`);
    await database.open();
  });

  it('validates and imports v2 JSON backup scoped to current user with dirty=1', async () => {
    const exercises: Exercise[] = [
      {
        id: 'ex1',
        userId: 'old-user',
        name: 'Markløft',
        type: 'strength',
        strengthKind: 'base',
        bodyPart: 'back',
        updatedAt: '2026-12-01T00:00:00Z',
        deleted: false,
        dirty: 0
      }
    ];
    const workouts: Workout[] = [
      {
        id: 'w1',
        userId: 'old-user',
        name: 'Rygg',
        items: [],
        updatedAt: '2026-12-01T00:00:00Z',
        deleted: false,
        dirty: 0
      }
    ];
    const sessions: Session[] = [
      {
        id: 's1',
        userId: 'old-user',
        date: '2026-12-20',
        type: 'cardio',
        workoutId: null,
        name: 'Løping',
        items: [],
        cardio: { activity: 'Løping', durationMin: 35, intensity: 8, distanceKm: 6.5 },
        rating: 8,
        comment: 'Bra',
        updatedAt: '2026-12-20T10:00:00Z',
        deleted: false,
        dirty: 0
      }
    ];

    const json = buildFullBackupJson(exercises, workouts, sessions);
    const parsed = parseFullBackupJson(json);
    expect(parsed.version).toBe(2);

    const counts = await importFullBackup('new-user', parsed, database);
    expect(counts).toEqual({ exercises: 1, workouts: 1, sessions: 1 });

    const ex = await listAllExercises('new-user', database);
    expect(ex).toHaveLength(1);
    expect(ex[0].userId).toBe('new-user');
    expect(ex[0].dirty).toBe(1);

    const wo = await listWorkouts('new-user', database);
    expect(wo).toHaveLength(1);
    expect(wo[0].dirty).toBe(1);

    const se = await listSessions('new-user', database);
    expect(se).toHaveLength(1);
    expect(se[0].cardio?.distanceKm).toBe(6.5);
  });

  it('rejects malformed JSON and unsupported versions', () => {
    expect(() => parseFullBackupJson('{not-json')).toThrow();
    expect(() => parseFullBackupJson(JSON.stringify({ version: 99, exercises: [], workouts: [], sessions: [] }))).toThrow();
    expect(() => parseFullBackupJson(JSON.stringify({ version: 1, exercises: [{}], workouts: [], sessions: [] }))).toThrow();
  });
});
