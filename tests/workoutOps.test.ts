import { describe, expect, it } from 'vitest';
import {
  addEntryToSuperset,
  addSingleItem,
  addSupersetItem,
  createLoggedExercise,
  createPlanExercise,
  deriveSessionType,
  groupWithNext,
  moveEntryInSuperset,
  moveExerciseIntoSuperset,
  moveItem,
  planToLogItems,
  pullEntryOutOfSuperset,
  removeEntryFromSuperset,
  removeItem,
  ungroupSuperset,
  updateEntry
} from '../src/lib/workoutOps';
import type { Exercise, PlanItem, Workout } from '../src/lib/types';

const makeEx = (id: string, type: 'strength' | 'cardio' = 'strength'): Exercise => ({
  id,
  userId: 'u1',
  name: id,
  type,
  strengthKind: type === 'strength' ? 'base' : null,
  bodyPart: type === 'strength' ? 'legs' : null,
  updatedAt: '2026-12-01T00:00:00.000Z',
  deleted: false,
  dirty: 0
});

describe('workoutOps', () => {
  it('adds single items and supersets and reorders them', () => {
    let items: PlanItem[] = [];
    const e1 = createPlanExercise('squat');
    const e2 = createPlanExercise('bench');
    const e3 = createPlanExercise('row');
    items = addSingleItem(items, e1);
    items = addSupersetItem(items, [e2, e3]);
    expect(items).toHaveLength(2);
    expect(items[0].kind).toBe('exercise');
    expect(items[1].kind).toBe('superset');

    // Move superset up
    items = moveItem(items, items[1].uid, -1);
    expect(items[0].kind).toBe('superset');
    expect(items[1].kind).toBe('exercise');

    // Boundary move is a no-op
    const unchanged = moveItem(items, items[0].uid, -1);
    expect(unchanged).toEqual(items);
  });

  it('supports arbitrary count in superset and reordering inside it', () => {
    const e1 = createPlanExercise('a');
    const e2 = createPlanExercise('b');
    const e3 = createPlanExercise('c');
    let items = addSupersetItem<typeof e1>([], [e1, e2]);
    const ssUid = items[0].uid;
    items = addEntryToSuperset(items, ssUid, e3);
    expect(items[0].kind === 'superset' && items[0].entries.map((e) => e.exerciseId)).toEqual([
      'a',
      'b',
      'c'
    ]);

    items = moveEntryInSuperset(items, ssUid, e3.uid, -1);
    expect(items[0].kind === 'superset' && items[0].entries.map((e) => e.exerciseId)).toEqual([
      'a',
      'c',
      'b'
    ]);
  });

  it('moves exercise into and out of superset without nesting', () => {
    const e1 = createPlanExercise('a');
    const e2 = createPlanExercise('b');
    const e3 = createPlanExercise('c');
    let items = addSupersetItem<typeof e1>([], [e1, e2]);
    const ssUid = items[0].uid;
    items = addSingleItem(items, e3);
    const singleUid = items[1].uid;

    items = moveExerciseIntoSuperset(items, singleUid, ssUid);
    expect(items).toHaveLength(1);
    expect(items[0].kind === 'superset' && items[0].entries.map((e) => e.exerciseId)).toEqual([
      'a',
      'b',
      'c'
    ]);

    items = pullEntryOutOfSuperset(items, ssUid, e2.uid);
    expect(items).toHaveLength(2);
    expect(items[0].kind === 'superset' && items[0].entries.map((e) => e.exerciseId)).toEqual([
      'a',
      'c'
    ]);
    expect(items[1].kind === 'exercise' && items[1].entry.exerciseId).toBe('b');

    items = ungroupSuperset(items, ssUid);
    expect(items).toHaveLength(3);
    expect(items.every((i) => i.kind === 'exercise')).toBe(true);
  });

  it('groups adjacent items into a superset and removes entries cleanly', () => {
    const e1 = createPlanExercise('a');
    const e2 = createPlanExercise('b');
    let items = addSingleItem<typeof e1>([], e1);
    items = addSingleItem(items, e2);
    items = groupWithNext(items, items[0].uid);
    expect(items).toHaveLength(1);
    expect(items[0].kind).toBe('superset');

    const ssUid = items[0].uid;
    items = removeEntryFromSuperset(items, ssUid, e1.uid);
    items = removeEntryFromSuperset(items, ssUid, e2.uid);
    expect(items).toHaveLength(0);

    const single = addSingleItem<typeof e1>([], e1);
    expect(removeItem(single, single[0].uid)).toHaveLength(0);
  });

  it('updates nested entry and converts plan to log items with fresh uids', () => {
    const p1 = { ...createPlanExercise('squat'), sets: 3, reps: 8 };
    const p2 = { ...createPlanExercise('curl'), sets: 3, reps: 12 };
    const workout: Workout = {
      id: 'w1',
      userId: 'u1',
      name: 'Helkropp',
      items: [
        { kind: 'exercise', uid: 'item1', entry: p1 },
        { kind: 'superset', uid: 'item2', entries: [p2] }
      ],
      updatedAt: '2026-12-01T00:00:00.000Z',
      deleted: false,
      dirty: 0
    };
    const logItems = planToLogItems(workout);
    expect(logItems[0].uid).not.toBe('item1');
    expect(logItems[0].kind === 'exercise' && logItems[0].entry.sets).toBe(3);
    expect(logItems[0].kind === 'exercise' && logItems[0].entry.weightKg).toBeNull();

    const updated = updateEntry(logItems, logItems[0].kind === 'exercise' ? logItems[0].entry.uid : '', (e) => ({
      ...e,
      weightKg: 80
    }));
    expect(updated[0].kind === 'exercise' && updated[0].entry.weightKg).toBe(80);
    // Original unchanged
    expect(logItems[0].kind === 'exercise' && logItems[0].entry.weightKg).toBeNull();
  });

  it('derives session type as cardio only when all exercises are cardio', () => {
    const exMap = new Map([
      ['s1', makeEx('s1', 'strength')],
      ['c1', makeEx('c1', 'cardio')],
      ['c2', makeEx('c2', 'cardio')]
    ]);
    expect(deriveSessionType([], exMap)).toBe('strength');
    expect(deriveSessionType(addSingleItem([], createLoggedExercise('c1')), exMap)).toBe('cardio');
    expect(
      deriveSessionType(addSupersetItem([], [createLoggedExercise('c1'), createLoggedExercise('c2')]), exMap)
    ).toBe('cardio');
    expect(
      deriveSessionType(addSupersetItem([], [createLoggedExercise('c1'), createLoggedExercise('s1')]), exMap)
    ).toBe('strength');
  });
});
