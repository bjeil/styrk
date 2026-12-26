import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  StyrkDB,
  deleteExercise,
  listSessionsByDate,
  saveExercise,
  saveSession,
  saveWorkout
} from '../src/lib/db';

describe('db user scoping and soft deletes', () => {
  let database: StyrkDB;

  beforeEach(async () => {
    database = new StyrkDB(`test-db-${Math.random()}`);
    await database.open();
  });

  it('scopes records strictly per user and normalizes cardio exercises', async () => {
    const exA = await saveExercise(
      'user-a',
      { name: 'Løping', type: 'cardio', strengthKind: 'base', bodyPart: 'legs' },
      database
    );
    expect(exA.strengthKind).toBeNull();
    expect(exA.bodyPart).toBeNull();
    expect(exA.dirty).toBe(1);

    await saveExercise(
      'user-b',
      { name: 'Knebøy', type: 'strength', strengthKind: 'base', bodyPart: 'legs' },
      database
    );

    const aRows = await database.exercises.where('userId').equals('user-a').toArray();
    const bRows = await database.exercises.where('userId').equals('user-b').toArray();
    expect(aRows).toHaveLength(1);
    expect(aRows[0].name).toBe('Løping');
    expect(bRows).toHaveLength(1);
    expect(bRows[0].name).toBe('Knebøy');

    // User B cannot delete user A's exercise
    await deleteExercise('user-b', exA.id, database);
    expect((await database.exercises.get(exA.id))?.deleted).toBe(false);

    // User A soft-deletes own exercise
    await deleteExercise('user-a', exA.id, database);
    const deleted = await database.exercises.get(exA.id);
    expect(deleted?.deleted).toBe(true);
    expect(deleted?.dirty).toBe(1);
  });

  it('stores workouts and sessions indexed by user and date', async () => {
    const w = await saveWorkout('user-a', { name: 'Dag 1', items: [] }, database);
    expect(w.dirty).toBe(1);

    await saveSession(
      'user-a',
      { date: '2026-12-26', type: 'strength', workoutId: w.id, name: 'Dag 1', items: [], rating: 8, comment: 'Bra' },
      database
    );
    await saveSession(
      'user-b',
      { date: '2026-12-26', type: 'cardio', workoutId: null, name: 'Tur', items: [], rating: 7, comment: '' },
      database
    );

    const aToday = await listSessionsByDate('user-a', '2026-12-26', database);
    expect(aToday).toHaveLength(1);
    expect(aToday[0].name).toBe('Dag 1');
  });
});
