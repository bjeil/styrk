import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { StyrkDB } from '../src/lib/db';
import {
  clearActiveDraft,
  formatElapsedMinutes,
  loadActiveDraft,
  saveActiveDraft,
  saveActiveDraftSync,
  type ActiveSessionDraft
} from '../src/lib/draft';

const makeDraft = (savedAt: string, comment = ''): ActiveSessionDraft => ({
  date: '2026-12-28',
  name: 'Helkropp A',
  type: 'strength',
  typeManuallySet: true,
  workoutId: null,
  items: [],
  cardio: null,
  rating: null,
  comment,
  startedAt: '2026-12-28T10:00:00.000Z',
  savedAt
});

describe('draft persistence', () => {
  let database: StyrkDB;

  beforeEach(async () => {
    database = new StyrkDB(`draft-db-${Math.random()}`);
    await database.open();
    window.localStorage.clear();
  });

  it('saves, loads, and clears draft across IndexedDB and localStorage', async () => {
    await saveActiveDraft('u1', makeDraft('2026-12-28T10:05:00.000Z', 'God start'), database);
    const loaded = await loadActiveDraft('u1', database);
    expect(loaded?.comment).toBe('God start');

    await clearActiveDraft('u1', database);
    expect(await loadActiveDraft('u1', database)).toBeNull();
  });

  it('prefers newer synchronous localStorage snapshot flushed on pagehide', async () => {
    await saveActiveDraft('u1', makeDraft('2026-12-28T10:05:00.000Z', 'Eldre i DB'), database);
    saveActiveDraftSync('u1', makeDraft('2026-12-28T10:07:00.000Z', 'Nyere i LS'));

    const loaded = await loadActiveDraft('u1', database);
    expect(loaded?.comment).toBe('Nyere i LS');
  });

  it('formats elapsed workout duration', () => {
    const start = '2026-12-28T10:00:00.000Z';
    expect(formatElapsedMinutes(start, Date.parse('2026-12-28T10:28:00.000Z'))).toBe('28 min');
    expect(formatElapsedMinutes(start, Date.parse('2026-12-28T11:15:00.000Z'))).toBe('1 t 15 min');
  });
});
