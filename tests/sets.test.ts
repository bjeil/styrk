import { describe, expect, it } from 'vitest';
import {
  buildInitialSetRows,
  createNextSetRow,
  estimateE1rm,
  getEffectiveSets,
  getLoggedSets,
  summarizeEntrySets,
  syncLegacyMirrorFields
} from '../src/lib/sets';
import type { LoggedExercise } from '../src/lib/types';

describe('sets', () => {
  it('synthesizes completed set rows from legacy scalar fields', () => {
    const legacy: LoggedExercise = {
      uid: 'e1',
      exerciseId: 'squat',
      sets: 3,
      reps: 5,
      weightKg: 100
    };
    const rows = getLoggedSets(legacy);
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => r.completed && r.reps === 5 && r.weightKg === 100)).toBe(true);
    expect(getEffectiveSets(legacy)).toHaveLength(3);
  });

  it('prefers completed sets when any set is checked, otherwise falls back to filled sets', () => {
    const withChecked: LoggedExercise = {
      uid: 'e2',
      exerciseId: 'pullup',
      setRows: [
        { uid: 's1', reps: 8, weightKg: null, completed: true },
        { uid: 's2', reps: 7, weightKg: null, completed: true },
        { uid: 's3', reps: 6, weightKg: null, completed: false }
      ]
    };
    expect(getEffectiveSets(withChecked)).toHaveLength(2);

    const uncheckedFilled: LoggedExercise = {
      uid: 'e3',
      exerciseId: 'bench',
      setRows: [
        { uid: 's1', reps: 8, weightKg: 80, completed: false },
        { uid: 's2', reps: null, weightKg: null, completed: false }
      ]
    };
    expect(getEffectiveSets(uncheckedFilled)).toHaveLength(1);
  });

  it('computes Epley e1RM, exact per-set volume, and mirrors legacy summary fields', () => {
    expect(estimateE1rm(100, 1)).toBe(100);
    expect(estimateE1rm(100, 6)).toBe(120);
    expect(estimateE1rm(0, 10)).toBeNull();

    const entry: LoggedExercise = {
      uid: 'e4',
      exerciseId: 'squat',
      setRows: [
        { uid: 's1', reps: 10, weightKg: 60, completed: true, kind: 'warmup' },
        { uid: 's2', reps: 5, weightKg: 100, completed: true, kind: 'normal' },
        { uid: 's3', reps: 5, weightKg: 110, completed: true, kind: 'normal' }
      ]
    };
    const summary = summarizeEntrySets(entry);
    // 10*60 + 5*100 + 5*110 = 600 + 500 + 550 = 1650
    expect(summary.volumeKg).toBe(1650);
    expect(summary.maxWeightKg).toBe(110);
    expect(summary.bestE1rm).toBe(128.3); // 110 * (1 + 5/30) = 128.333
    expect(summary.isUniform).toBe(false);
    expect(summary.setsDetailText).toBe('O:60kg×10, 100kg×5, 110kg×5');

    const mirrored = syncLegacyMirrorFields(entry);
    expect(mirrored.sets).toBe(3);
    expect(mirrored.weightKg).toBe(110);
    expect(mirrored.reps).toBe(5);
  });

  it('builds initial set rows from plan/previous and appends copied row', () => {
    const initial = buildInitialSetRows(4, 8, {
      setRows: [
        { uid: 'p1', reps: 8, weightKg: 70, completed: true },
        { uid: 'p2', reps: 8, weightKg: 75, completed: true }
      ]
    });
    expect(initial).toHaveLength(4);
    expect(initial.every((s) => !s.completed)).toBe(true);
    expect(initial[0].weightKg).toBe(70);
    expect(initial[1].weightKg).toBe(75);
    expect(initial[3].weightKg).toBe(75);

    const added = createNextSetRow(initial);
    expect(added.weightKg).toBe(75);
    expect(added.reps).toBe(8);
    expect(added.completed).toBe(false);
  });
});
