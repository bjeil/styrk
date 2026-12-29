import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { Badge, EmptyState, Modal } from '../components/ui';
import { formatNumber, formatShortDate } from '../lib/dates';
import { exerciseHistory } from '../lib/history';
import { computeExercisePRs, computeWeightTrend } from '../lib/stats';
import { chartTheme, type ThemeMode } from '../lib/theme';
import {
  BODY_PARTS,
  BODY_PART_LABELS,
  STRENGTH_KIND_LABELS,
  type BodyPart,
  type Exercise,
  type ExerciseType,
  type Session,
  type StrengthKind,
  type Workout
} from '../lib/types';
import { flattenEntries } from '../lib/workoutOps';

export interface ExerciseDraft {
  id?: string;
  name: string;
  type: ExerciseType;
  strengthKind: StrengthKind | null;
  bodyPart: BodyPart | null;
  notes?: string;
}

export function ExercisesPage({
  theme,
  exercises,
  workouts,
  sessions,
  onSaveExercise,
  onDeleteExercise
}: {
  theme: ThemeMode;
  exercises: Exercise[];
  workouts: Workout[];
  sessions: Session[];
  onSaveExercise: (draft: ExerciseDraft) => Promise<void>;
  onDeleteExercise: (id: string) => Promise<void>;
}) {
  const [formDraft, setFormDraft] = useState<ExerciseDraft | null>(null);
  const [detailEx, setDetailEx] = useState<Exercise | null>(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [bodyFilter, setBodyFilter] = useState<'all' | BodyPart>('all');

  const hasFilters = search.trim() !== '' || bodyFilter !== 'all';

  const filteredExercises = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercises.filter((ex) => {
      if (ex.type === 'strength' && bodyFilter !== 'all' && ex.bodyPart !== bodyFilter) return false;
      if (ex.type === 'cardio' && bodyFilter !== 'all') return false;
      if (q) {
        const hay = `${ex.name} ${ex.notes ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [exercises, search, bodyFilter]);

  const grouped = useMemo(() => {
    const strengthGroups = BODY_PARTS.map((bp) => ({
      key: bp,
      label: BODY_PART_LABELS[bp],
      items: filteredExercises.filter((e) => e.type === 'strength' && e.bodyPart === bp)
    })).filter((g) => g.items.length > 0);
    const legacyCardioItems = filteredExercises.filter((e) => e.type === 'cardio');
    return { strengthGroups, legacyCardioItems };
  }, [filteredExercises]);

  const detailHistory = useMemo(
    () => (detailEx ? exerciseHistory(sessions, detailEx.id) : []),
    [detailEx, sessions]
  );

  const detailTrend = useMemo(
    () =>
      detailEx && detailEx.type === 'strength'
        ? computeWeightTrend(sessions, detailEx.id)
        : [],
    [detailEx, sessions]
  );

  const detailPRs = useMemo(
    () =>
      detailEx && detailEx.type === 'strength'
        ? computeExercisePRs(sessions, detailEx.id)
        : null,
    [detailEx, sessions]
  );

  const ct = chartTheme(theme);

  function countUsage(exerciseId: string): { workoutCount: number; sessionCount: number } {
    const workoutCount = workouts.filter(
      (w) => !w.deleted && flattenEntries(w.items).some((e) => e.exerciseId === exerciseId)
    ).length;
    const sessionCount = sessions.filter(
      (s) => !s.deleted && flattenEntries(s.items).some((e) => e.exerciseId === exerciseId)
    ).length;
    return { workoutCount, sessionCount };
  }

  function resetFilters() {
    setSearch('');
    setBodyFilter('all');
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!formDraft || !formDraft.name.trim() || saving) return;
    setSaving(true);
    try {
      await onSaveExercise({
        ...formDraft,
        strengthKind: formDraft.type === 'strength' ? (formDraft.strengthKind ?? 'base') : null,
        bodyPart: formDraft.type === 'strength' ? (formDraft.bodyPart ?? 'legs') : null
      });
      setFormDraft(null);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-4 pb-4">
      <div className="flex items-center justify-between gap-2 px-1">
        <div>
          <h2 className="text-lg font-bold text-app-text">Øvelser</h2>
          <p className="text-xs text-app-muted">
            {hasFilters
              ? `${filteredExercises.length} av ${exercises.length} øvelser`
              : `${exercises.length} øvelser i katalogen`}
          </p>
        </div>
        <button
          type="button"
          onClick={() =>
            setFormDraft({
              name: '',
              type: 'strength',
              strengthKind: 'base',
              bodyPart: 'legs',
              notes: ''
            })
          }
          className="btn-primary"
        >
          + Ny øvelse
        </button>
      </div>

      <p className="text-[11px] text-app-muted px-1">
        Cardio logges nå direkte som egen <strong>Cardioøkt</strong> under Logg — du trenger ikke å opprette cardioøvelser her.
      </p>

      {exercises.length > 0 && (
        <div className="card p-3 space-y-2.5">
          <input
            type="search"
            aria-label="Søk etter øvelse"
            className="input-field"
            placeholder="Søk etter øvelse…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              aria-pressed={bodyFilter === 'all'}
              onClick={() => setBodyFilter('all')}
              className={`chip ${
                bodyFilter === 'all'
                  ? 'border-app-strength bg-app-strength/20 text-app-text'
                  : 'border-app-border/15 text-app-muted'
              }`}
            >
              Alle deler
            </button>
            {BODY_PARTS.map((bp) => (
              <button
                key={bp}
                type="button"
                aria-pressed={bodyFilter === bp}
                onClick={() => setBodyFilter(bp)}
                className={`chip ${
                  bodyFilter === bp
                    ? 'border-app-strength bg-app-strength/20 text-app-text'
                    : 'border-app-border/15 text-app-muted'
                }`}
              >
                {BODY_PART_LABELS[bp]}
              </button>
            ))}
          </div>
        </div>
      )}

      {exercises.length === 0 ? (
        <EmptyState
          title="Ingen styrkeøvelser ennå"
          description="Legg til styrkeøvelser for å bygge øktplaner og logge sett, reps og vekt."
          action={
            <button
              type="button"
              onClick={() =>
                setFormDraft({
                  name: '',
                  type: 'strength',
                  strengthKind: 'base',
                  bodyPart: 'legs'
                })
              }
              className="btn-primary"
            >
              Legg til første øvelse
            </button>
          }
        />
      ) : filteredExercises.length === 0 ? (
        <EmptyState
          title="Ingen treff"
          description="Ingen øvelser matcher søket eller valgt kroppsdel."
          action={
            <button type="button" onClick={resetFilters} className="btn-ghost">
              Nullstill filter
            </button>
          }
        />
      ) : (
        <div className="space-y-4">
          {grouped.strengthGroups.map((group) => (
            <section key={group.key} className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-app-muted px-1">
                {group.label} ({group.items.length})
              </h3>
              <div className="card divide-y divide-app-border/10 overflow-hidden">
                {group.items.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => setDetailEx(ex)}
                    className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left hover:bg-app-hover/5 transition"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-app-text truncate">{ex.name}</div>
                      <div className="text-[11px] text-app-muted truncate">
                        {ex.strengthKind ? STRENGTH_KIND_LABELS[ex.strengthKind] : 'Styrke'}
                        {ex.notes ? ` · ${ex.notes}` : ''}
                      </div>
                    </div>
                    <Badge tone="strength">Styrke</Badge>
                  </button>
                ))}
              </div>
            </section>
          ))}

          {grouped.legacyCardioItems.length > 0 && (
            <section className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-app-muted px-1">
                Eldre cardioøvelser ({grouped.legacyCardioItems.length})
              </h3>
              <div className="card divide-y divide-app-border/10 overflow-hidden opacity-85">
                {grouped.legacyCardioItems.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => setDetailEx(ex)}
                    className="w-full flex items-center justify-between gap-2 px-4 py-3 text-left hover:bg-app-hover/5 transition"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-app-text truncate">{ex.name}</div>
                      <div className="text-[11px] text-app-muted">Legacy – nye økter logges som Cardioøkt</div>
                    </div>
                    <Badge tone="cardio">Cardio</Badge>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Opprett / rediger modal */}
      <Modal
        open={formDraft !== null}
        title={formDraft?.id ? 'Rediger øvelse' : 'Ny styrkeøvelse'}
        onClose={() => setFormDraft(null)}
      >
        {formDraft && (
          <form onSubmit={handleSubmit} className="space-y-3">
            <div>
              <label htmlFor="ex-name" className="block text-xs font-medium text-app-muted mb-1">
                Navn
              </label>
              <input
                id="ex-name"
                type="text"
                className="input-field"
                value={formDraft.name}
                onChange={(e) => setFormDraft({ ...formDraft, name: e.target.value })}
                placeholder="F.eks. Knebøy, Benkpress, Pull-ups"
                required
                autoFocus
              />
            </div>

            {formDraft.type === 'strength' && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="ex-kind" className="block text-xs font-medium text-app-muted mb-1">
                    Kategori
                  </label>
                  <select
                    id="ex-kind"
                    className="input-field"
                    value={formDraft.strengthKind ?? 'base'}
                    onChange={(e) =>
                      setFormDraft({
                        ...formDraft,
                        strengthKind: e.target.value as StrengthKind
                      })
                    }
                  >
                    <option value="base">Baseøvelse</option>
                    <option value="isolation">Isolasjonsøvelse</option>
                  </select>
                </div>
                <div>
                  <label htmlFor="ex-body" className="block text-xs font-medium text-app-muted mb-1">
                    Kroppsdel
                  </label>
                  <select
                    id="ex-body"
                    className="input-field"
                    value={formDraft.bodyPart ?? 'legs'}
                    onChange={(e) =>
                      setFormDraft({
                        ...formDraft,
                        bodyPart: e.target.value as BodyPart
                      })
                    }
                  >
                    {BODY_PARTS.map((bp) => (
                      <option key={bp} value={bp}>
                        {BODY_PART_LABELS[bp]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div>
              <label htmlFor="ex-notes" className="block text-xs font-medium text-app-muted mb-1">
                Notat (vises under logging, valgfritt)
              </label>
              <input
                id="ex-notes"
                type="text"
                className="input-field"
                value={formDraft.notes ?? ''}
                onChange={(e) => setFormDraft({ ...formDraft, notes: e.target.value })}
                placeholder="F.eks. setehøyde, grep eller teknikk-tips"
              />
            </div>

            <div className="flex gap-2 pt-2">
              {formDraft.id && (
                <button
                  type="button"
                  onClick={async () => {
                    const usage = countUsage(formDraft.id!);
                    const detail =
                      usage.workoutCount > 0 || usage.sessionCount > 0
                        ? `\n\nØvelsen brukes i ${usage.workoutCount} øktplan(er) og ${usage.sessionCount} logget(e) økt(er). Navnet beholdes som «${formDraft.name} (arkivert)» i historikken.`
                        : '';
                    if (window.confirm(`Arkivere øvelsen «${formDraft.name}»?${detail}`)) {
                      await onDeleteExercise(formDraft.id!);
                      setFormDraft(null);
                    }
                  }}
                  className="btn-danger"
                >
                  Arkiver
                </button>
              )}
              <button
                type="submit"
                disabled={!formDraft.name.trim() || saving}
                className="btn-primary flex-1"
              >
                {saving ? 'Lagrer…' : 'Lagre øvelse'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Detalj- og historikkmodal */}
      <Modal
        open={detailEx !== null}
        title={detailEx?.name ?? ''}
        onClose={() => setDetailEx(null)}
      >
        {detailEx && (
          <div className="space-y-4">
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                <Badge tone={detailEx.type === 'cardio' ? 'cardio' : 'strength'}>
                  {detailEx.type === 'cardio' ? 'Cardio' : 'Styrke'}
                </Badge>
                {detailEx.bodyPart && <Badge tone="neutral">{BODY_PART_LABELS[detailEx.bodyPart]}</Badge>}
                {detailEx.strengthKind && (
                  <Badge tone="neutral">{STRENGTH_KIND_LABELS[detailEx.strengthKind]}</Badge>
                )}
              </div>
              <button
                type="button"
                onClick={() => {
                  const ex = detailEx;
                  setDetailEx(null);
                  setFormDraft({
                    id: ex.id,
                    name: ex.name,
                    type: ex.type,
                    strengthKind: ex.strengthKind,
                    bodyPart: ex.bodyPart,
                    notes: ex.notes
                  });
                }}
                className="btn-ghost py-1 px-2.5 text-xs"
              >
                Rediger
              </button>
            </div>

            {detailEx.notes && <p className="text-xs text-app-strength/90">{detailEx.notes}</p>}

            {detailPRs && (detailPRs.maxWeightKg != null || detailPRs.bestE1rm != null) && (
              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl bg-app-surface-deep border border-app-border/10 p-2.5">
                  <div className="text-[10px] uppercase tracking-wide text-app-muted">PR maks vekt</div>
                  <div className="text-base font-bold text-app-strength tabular-nums">
                    {detailPRs.maxWeightKg != null ? `${formatNumber(detailPRs.maxWeightKg)} kg` : '–'}
                  </div>
                  {detailPRs.maxWeightDate && (
                    <div className="text-[10px] text-app-muted">{formatShortDate(detailPRs.maxWeightDate)}</div>
                  )}
                </div>
                <div className="rounded-xl bg-app-surface-deep border border-app-border/10 p-2.5">
                  <div className="text-[10px] uppercase tracking-wide text-app-muted">Beste e1RM</div>
                  <div className="text-base font-bold text-app-cardio tabular-nums">
                    {detailPRs.bestE1rm != null ? `${formatNumber(detailPRs.bestE1rm)} kg` : '–'}
                  </div>
                  {detailPRs.bestE1rmDate && (
                    <div className="text-[10px] text-app-muted">{formatShortDate(detailPRs.bestE1rmDate)}</div>
                  )}
                </div>
              </div>
            )}

            {detailEx.type === 'strength' && detailTrend.length >= 2 && (
              <div className="space-y-1">
                <h4 className="text-xs font-semibold uppercase tracking-wide text-app-muted">
                  Vekttrend (kg)
                </h4>
                <div className="h-40 w-full rounded-xl bg-app-surface-deep p-2 border border-app-border/10">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={detailTrend}>
                      <CartesianGrid stroke={ct.grid} strokeOpacity={0.1} strokeDasharray="3 3" />
                      <XAxis
                        dataKey="date"
                        tickFormatter={formatShortDate}
                        tick={{ fill: ct.tick, fontSize: 10 }}
                      />
                      <YAxis
                        domain={['auto', 'auto']}
                        tick={{ fill: ct.tick, fontSize: 10 }}
                        width={36}
                      />
                      <Tooltip
                        labelFormatter={(v) => formatShortDate(String(v))}
                        formatter={(v) => [`${formatNumber(Number(v))} kg`, 'Maks vekt']}
                        contentStyle={{
                          background: ct.tooltipBg,
                          border: `1px solid ${ct.tooltipBorder}`,
                          borderRadius: 10,
                          color: ct.text,
                          fontSize: 12
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="maxWeightKg"
                        stroke={ct.strength}
                        strokeWidth={2.5}
                        dot={{ r: 3, fill: ct.strength }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <h4 className="text-xs font-semibold uppercase tracking-wide text-app-muted">
                Historikk ({detailHistory.length})
              </h4>
              {detailHistory.length === 0 ? (
                <p className="text-sm text-app-muted">Ingen logger for denne øvelsen ennå.</p>
              ) : (
                <div className="overflow-x-auto rounded-xl border border-app-border/10">
                  <table className="w-full text-xs">
                    <thead className="bg-app-surface-deep text-app-muted">
                      <tr>
                        <th className="px-2.5 py-2 text-left font-medium">Dato</th>
                        {detailEx.type === 'cardio' ? (
                          <>
                            <th className="px-2.5 py-2 text-right font-medium">Tid</th>
                            <th className="px-2.5 py-2 text-right font-medium">Intensitet</th>
                          </>
                        ) : (
                          <>
                            <th className="px-2.5 py-2 text-left font-medium">Sett</th>
                            <th className="px-2.5 py-2 text-right font-medium">Maks</th>
                          </>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-app-border/10 tabular-nums">
                      {detailHistory.map((h, i) => (
                        <tr key={`${h.sessionId}-${i}`}>
                          <td className="px-2.5 py-2 text-app-text whitespace-nowrap">
                            {formatShortDate(h.date)}
                          </td>
                          {detailEx.type === 'cardio' ? (
                            <>
                              <td className="px-2.5 py-2 text-right">
                                {h.durationMin != null ? `${formatNumber(h.durationMin)} min` : '–'}
                              </td>
                              <td className="px-2.5 py-2 text-right">
                                {h.intensity != null ? `${h.intensity}/10` : '–'}
                              </td>
                            </>
                          ) : (
                            <>
                              <td className="px-2.5 py-2 text-app-muted text-[11px]">
                                {h.setsDetailText || h.summaryText || '–'}
                              </td>
                              <td className="px-2.5 py-2 text-right font-semibold text-app-strength whitespace-nowrap">
                                {h.maxWeightKg != null ? `${formatNumber(h.maxWeightKg)} kg` : '–'}
                              </td>
                            </>
                          )}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
