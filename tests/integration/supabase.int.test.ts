import 'fake-indexeddb/auto';
import { createClient } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import { StyrkDB, saveExercise, saveSession, saveWorkout } from '../../src/lib/db';
import { SyncManager, type SyncClient } from '../../src/lib/sync';
import { makeId } from '../../src/lib/ids';

const URL = process.env.TEST_SUPABASE_URL ?? '';
const ANON_KEY = process.env.TEST_SUPABASE_ANON_KEY ?? '';
const SERVICE_KEY = process.env.TEST_SUPABASE_SERVICE_ROLE_KEY ?? '';

const shouldRun = Boolean(URL && ANON_KEY && SERVICE_KEY);

describe.skipIf(!shouldRun)('Supabase integration (schema styrk + RLS + SyncManager)', () => {
  it('pushes/pulls via SyncManager and enforces RLS isolation between users', async () => {
    const admin = createClient(URL, SERVICE_KEY, {
      auth: { persistSession: false, autoRefreshToken: false }
    });

    const suffix = Date.now();
    const emailA = `a-${suffix}@styrk.app`;
    const emailB = `b-${suffix}@styrk.app`;
    const password = `TestPass-${suffix}!`;

    const { data: createdA, error: errA } = await admin.auth.admin.createUser({
      email: emailA,
      password,
      email_confirm: true
    });
    expect(errA).toBeNull();
    const userAId = createdA.user!.id;

    const { data: createdB, error: errB } = await admin.auth.admin.createUser({
      email: emailB,
      password,
      email_confirm: true
    });
    expect(errB).toBeNull();
    const userBId = createdB.user!.id;

    try {
      const clientA = createClient(URL, ANON_KEY, {
        db: { schema: 'styrk' },
        auth: { persistSession: false, autoRefreshToken: false }
      });
      const loginA = await clientA.auth.signInWithPassword({ email: emailA, password });
      expect(loginA.error).toBeNull();

      // Local DB for user A -> create exercise, workout, session
      const dbA = new StyrkDB(`int-a-${suffix}`);
      await dbA.open();
      const ex = await saveExercise(
        userAId,
        { name: 'Knebøy', type: 'strength', strengthKind: 'base', bodyPart: 'legs' },
        dbA
      );
      const wo = await saveWorkout(
        userAId,
        {
          name: 'Helkropp',
          items: [
            { kind: 'exercise', uid: makeId(), entry: { uid: makeId(), exerciseId: ex.id, sets: 3, reps: 8 } }
          ]
        },
        dbA
      );
      const se = await saveSession(
        userAId,
        {
          date: '2026-12-26',
          type: 'strength',
          workoutId: wo.id,
          name: 'Helkropp',
          items: [
            {
              kind: 'superset',
              uid: makeId(),
              entries: [{ uid: makeId(), exerciseId: ex.id, sets: 3, reps: 8, weightKg: 80 }]
            }
          ],
          rating: 8,
          comment: 'God økt'
        },
        dbA
      );

      const syncA = new SyncManager(dbA, clientA as unknown as SyncClient, true);
      await syncA.start(userAId);
      await syncA.syncNow();
      syncA.stop();

      expect(syncA.getState().status).toBe('idle');
      expect(syncA.getState().lastError).toBeNull();
      expect((await dbA.exercises.get(ex.id))?.dirty).toBe(0);
      expect((await dbA.workouts.get(wo.id))?.dirty).toBe(0);
      expect((await dbA.sessions.get(se.id))?.dirty).toBe(0);

      // Fresh device for user A pulls everything back
      const dbA2 = new StyrkDB(`int-a2-${suffix}`);
      await dbA2.open();
      const syncA2 = new SyncManager(dbA2, clientA as unknown as SyncClient, true);
      await syncA2.start(userAId);
      await syncA2.syncNow();
      syncA2.stop();

      expect((await dbA2.exercises.get(ex.id))?.name).toBe('Knebøy');
      expect((await dbA2.workouts.get(wo.id))?.name).toBe('Helkropp');
      expect((await dbA2.sessions.get(se.id))?.comment).toBe('God økt');

      // User B cannot read or modify user A's rows (RLS)
      const clientB = createClient(URL, ANON_KEY, {
        db: { schema: 'styrk' },
        auth: { persistSession: false, autoRefreshToken: false }
      });
      const loginB = await clientB.auth.signInWithPassword({ email: emailB, password });
      expect(loginB.error).toBeNull();

      const bReadEx = await clientB.from('exercises').select('*').eq('id', ex.id);
      expect(bReadEx.error).toBeNull();
      expect(bReadEx.data).toEqual([]);

      const bReadSe = await clientB.from('sessions').select('*').eq('id', se.id);
      expect(bReadSe.error).toBeNull();
      expect(bReadSe.data).toEqual([]);

      const bUpdateEx = await clientB.from('exercises').update({ name: 'Hacked' }).eq('id', ex.id).select();
      expect(bUpdateEx.data ?? []).toEqual([]);

      // User A still sees original name
      const aCheck = await clientA.from('exercises').select('name').eq('id', ex.id).single();
      expect(aCheck.data?.name).toBe('Knebøy');

      // User B cannot insert a row claiming user_id = userAId
      const bSpoof = await clientB.from('exercises').insert({
        id: makeId(),
        user_id: userAId,
        name: 'Spoof',
        type: 'cardio',
        strength_kind: null,
        body_part: null
      });
      expect(bSpoof.error).not.toBeNull();

      // Verify cardio check constraint rejects strength_kind on cardio
      const invalidCardio = await clientB.from('exercises').insert({
        id: makeId(),
        user_id: userBId,
        name: 'Bad cardio',
        type: 'cardio',
        strength_kind: 'base',
        body_part: null
      });
      expect(invalidCardio.error).not.toBeNull();
    } finally {
      await admin.auth.admin.deleteUser(userAId);
      await admin.auth.admin.deleteUser(userBId);
    }
  });
});
