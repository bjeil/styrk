import { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts';
import { formatDuration, formatNumber, formatShortDate, todayIso } from '../lib/dates';
import {
  PERIOD_LABELS,
  buildLast30DaysTable,
  computeCardioByActivity,
  computeExercisePRs,
  computeSummaryStats,
  computeWeeklyCadence,
  computeWeightTrend,
  countLoggedByBodyPart,
  countSessionsPerExercise,
  filterSessionsByPeriod,
  type StatsPeriod
} from '../lib/stats';
import { chartTheme, type ThemeMode } from '../lib/theme';
import { BODY_PART_LABELS, type Exercise, type Session } from '../lib/types';

function StatCard({
  label,
  value,
  accent = 'text-app-text'
}: {
  label: string;
  value: string;
  accent?: string;
}) {
  return (
    <div className="card p-3 space-y-1">
      <div className="text-[11px] font-medium text-app-muted">{label}</div>
      <div className={`text-xl font-bold tabular-nums leading-tight ${accent}`}>{value}</div>
    </div>
  );
}

export function StatsPage({
  theme,
  sessions,
  exercises,
  allExercisesById,
  onOpenDate
}: {
  theme: ThemeMode;
  sessions: Session[];
  exercises: Exercise[];
  allExercisesById: Map<string, Exercise>;
  onOpenDate: (isoDate: string) => void;
}) {
  const today = todayIso();
  const [period, setPeriod] = useState<StatsPeriod>('30d');
  const strengthExercises = useMemo(
    () => exercises.filter((e) => e.type === 'strength'),
    [exercises]
  );
  const [trendExerciseId, setTrendExerciseId] = useState<string>('');
  const [trendMetric, setTrendMetric] = useState<'maxWeightKg' | 'bestE1rm'>('maxWeightKg');
  const [tableFilterKey, setTableFilterKey] = useState<string>('');
  const [exerciseSort, setExerciseSort] = useState<'count' | 'name'>('count');
  const [hideZeroExercises, setHideZeroExercises] = useState(false);

  const filteredSessions = useMemo(
    () => filterSessionsByPeriod(sessions, period, today),
    [sessions, period, today]
  );

  const defaultTrendId = useMemo(() => {
    const withData = strengthExercises.find(
      (ex) => computeWeightTrend(filteredSessions, ex.id).length > 0
    );
    return (withData ?? strengthExercises[0])?.id ?? '';
  }, [strengthExercises, filteredSessions]);

  const activeTrendId =
    trendExerciseId && strengthExercises.some((e) => e.id === trendExerciseId)
      ? trendExerciseId
      : defaultTrendId;

  const summary = useMemo(
    () => computeSummaryStats(filteredSessions, allExercisesById),
    [filteredSessions, allExercisesById]
  );

  const weeklyCadence = useMemo(
    () => computeWeeklyCadence(sessions, 8, today),
    [sessions, today]
  );

  const cardioActivities = useMemo(
    () => computeCardioByActivity(filteredSessions, allExercisesById),
    [filteredSessions, allExercisesById]
  );

  const allCardioActivities = useMemo(
    () => computeCardioByActivity(sessions, allExercisesById),
    [sessions, allExercisesById]
  );

  const bodyPartStats = useMemo(
    () => countLoggedByBodyPart(filteredSessions, exercises),
    [filteredSessions, exercises]
  );

  const sessionsPerExercise = useMemo(
    () => countSessionsPerExercise(filteredSessions, strengthExercises),
    [filteredSessions, strengthExercises]
  );

  const displayedSessionsPerExercise = useMemo(() => {
    const list = hideZeroExercises
      ? sessionsPerExercise.filter((x) => x.sessionCount > 0)
      : [...sessionsPerExercise];
    if (exerciseSort === 'name') {
      list.sort((a, b) => a.exercise.name.localeCompare(b.exercise.name, 'nb'));
    }
    return list;
  }, [sessionsPerExercise, exerciseSort, hideZeroExercises]);
  const maxSessionCount = Math.max(1, ...sessionsPerExercise.map((x) => x.sessionCount));

  const trendData = useMemo(
    () => (activeTrendId ? computeWeightTrend(filteredSessions, activeTrendId) : []),
    [filteredSessions, activeTrendId]
  );

  const activePRs = useMemo(
    () => (activeTrendId ? computeExercisePRs(sessions, activeTrendId) : null),
    [sessions, activeTrendId]
  );

  const isCardioTableFilter = tableFilterKey.startsWith('cardio:');
  const filterEx = !isCardioTableFilter && tableFilterKey ? allExercisesById.get(tableFilterKey) ?? null : null;
  const tableMode: 'none' | 'strength' | 'cardio' = isCardioTableFilter
    ? 'cardio'
    : filterEx?.type === 'cardio'
      ? 'cardio'
      : filterEx
        ? 'strength'
        : 'none';

  const tableRows = useMemo(
    () => buildLast30DaysTable(sessions, today, tableFilterKey || null, allExercisesById),
    [sessions, today, tableFilterKey, allExercisesById]
  );

  const ct = chartTheme(theme);

  return (
    <div className="space-y-5 pb-6">
      {/* Periodefilter */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-1">
          <h2 className="text-lg font-bold text-app-text">Statistikk</h2>
          <span className="text-xs text-app-muted">{PERIOD_LABELS[period]}</span>
        </div>
        <div className="grid grid-cols-4 gap-1.5 bg-app-surface/80 p-1 rounded-2xl border border-app-border/15">
          {(['7d', '30d', '90d', 'all'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              aria-pressed={period === p}
              className={`rounded-xl py-2 text-xs font-semibold transition ${
                period === p
                  ? 'bg-app-strength text-app-on-strength shadow-sm'
                  : 'text-app-muted hover:text-app-text'
              }`}
            >
              {PERIOD_LABELS[p]}
            </button>
          ))}
        </div>
      </div>

      {/* Nøkkelkort */}
      <div className="grid grid-cols-2 gap-2.5">
        <StatCard
          label="Styrkeøkter"
          value={String(summary.strengthSessions)}
          accent="text-app-strength"
        />
        <StatCard
          label="Cardioøkter"
          value={String(summary.cardioSessions)}
          accent="text-app-cardio"
        />
        <StatCard label="Totalt økter" value={String(summary.totalSessions)} />
        <StatCard label="Aktive dager" value={String(summary.activeDays)} />
        <StatCard
          label="Snitt-rating"
          value={summary.avgRating != null ? `${formatNumber(summary.avgRating)}/10` : '–'}
        />
        <StatCard
          label="Cardiotid"
          value={summary.totalCardioMin > 0 ? formatDuration(summary.totalCardioMin) : '–'}
          accent="text-app-cardio"
        />
        <div className="col-span-2">
          <StatCard
            label="Totalt styrkevolum (alle fullførte sett)"
            value={summary.totalVolumeKg > 0 ? `${formatNumber(summary.totalVolumeKg, 0)} kg` : '–'}
            accent="text-app-strength"
          />
        </div>
      </div>

      {/* Ukentlig frekvens */}
      <section className="card p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-app-text">Ukentlig aktivitet (siste 8 uker)</h3>
          <div className="flex items-center gap-2 text-[10px] text-app-muted">
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-sm bg-app-strength" /> Styrke
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="w-2 h-2 rounded-sm bg-app-cardio" /> Cardio
            </span>
          </div>
        </div>
        <div className="h-44 w-full">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={weeklyCadence}>
              <CartesianGrid stroke={ct.grid} strokeOpacity={0.1} strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: ct.tick, fontSize: 10 }} />
              <YAxis allowDecimals={false} tick={{ fill: ct.tick, fontSize: 10 }} width={24} />
              <Tooltip
                labelFormatter={(v) => `Uke ${v}`}
                contentStyle={{
                  background: ct.tooltipBg,
                  border: `1px solid ${ct.tooltipBorder}`,
                  borderRadius: 10,
                  color: ct.text,
                  fontSize: 12
                }}
              />
              <Bar dataKey="strength" name="Styrke" stackId="a" fill={ct.strength} radius={[0, 0, 2, 2]} />
              <Bar dataKey="cardio" name="Cardio" stackId="a" fill={ct.cardio} radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>

      {/* Vekttrend & e1RM + PR */}
      <section className="card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-app-text">Utvikling per øvelse</h3>
          <div className="flex gap-1">
            <button
              type="button"
              aria-pressed={trendMetric === 'maxWeightKg'}
              onClick={() => setTrendMetric('maxWeightKg')}
              className={`chip py-0.5 text-[10px] ${
                trendMetric === 'maxWeightKg'
                  ? 'border-app-strength bg-app-strength/20 text-app-text'
                  : 'border-app-border/15 text-app-muted'
              }`}
            >
              Maks vekt
            </button>
            <button
              type="button"
              aria-pressed={trendMetric === 'bestE1rm'}
              onClick={() => setTrendMetric('bestE1rm')}
              className={`chip py-0.5 text-[10px] ${
                trendMetric === 'bestE1rm'
                  ? 'border-app-cardio bg-app-cardio/20 text-app-text'
                  : 'border-app-border/15 text-app-muted'
              }`}
            >
              Estimert 1RM
            </button>
          </div>
        </div>

        {strengthExercises.length === 0 ? (
          <p className="text-xs text-app-muted">Legg til styrkeøvelser for å se vekttrend.</p>
        ) : (
          <>
            <select
              aria-label="Velg øvelse for vekttrend"
              className="input-field"
              value={activeTrendId}
              onChange={(e) => setTrendExerciseId(e.target.value)}
            >
              {strengthExercises.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </select>

            {activePRs && (activePRs.maxWeightKg != null || activePRs.bestE1rm != null) && (
              <div className="flex flex-wrap gap-2 text-[11px]">
                {activePRs.maxWeightKg != null && (
                  <span className="rounded-lg border border-app-strength/35 bg-app-strength/10 px-2.5 py-1 text-app-strength font-semibold tabular-nums">
                    PR vekt: {formatNumber(activePRs.maxWeightKg)} kg
                    {activePRs.maxWeightDate ? ` (${formatShortDate(activePRs.maxWeightDate)})` : ''}
                  </span>
                )}
                {activePRs.bestE1rm != null && (
                  <span className="rounded-lg border border-app-cardio/35 bg-app-cardio/10 px-2.5 py-1 text-app-cardio font-semibold tabular-nums">
                    PR e1RM: {formatNumber(activePRs.bestE1rm)} kg
                  </span>
                )}
              </div>
            )}

            {trendData.length === 0 ? (
              <p className="text-xs text-app-muted py-4 text-center">
                Ingen registrert vekt i valgt periode.
              </p>
            ) : (
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData}>
                    <CartesianGrid stroke={ct.grid} strokeOpacity={0.1} strokeDasharray="3 3" />
                    <XAxis
                      dataKey="date"
                      tickFormatter={formatShortDate}
                      tick={{ fill: ct.tick, fontSize: 10 }}
                    />
                    <YAxis
                      domain={['auto', 'auto']}
                      tick={{ fill: ct.tick, fontSize: 10 }}
                      width={38}
                    />
                    <Tooltip
                      labelFormatter={(v) => formatShortDate(String(v))}
                      formatter={(v) => [
                        `${formatNumber(Number(v))} kg`,
                        trendMetric === 'bestE1rm' ? 'Estimert 1RM' : 'Maks vekt'
                      ]}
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
                      dataKey={trendMetric}
                      stroke={trendMetric === 'bestE1rm' ? ct.cardio : ct.strength}
                      strokeWidth={2.5}
                      dot={{ r: 4, fill: trendMetric === 'bestE1rm' ? ct.cardio : ct.strength }}
                      connectNulls
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            )}
          </>
        )}
      </section>

      {/* Cardio per aktivitet */}
      {cardioActivities.length > 0 && (
        <section className="card p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-app-text">
              Cardio per aktivitet ({PERIOD_LABELS[period]})
            </h3>
            {summary.totalCardioDistanceKm > 0 && (
              <span className="text-xs font-semibold text-app-cardio tabular-nums">
                {formatNumber(summary.totalCardioDistanceKm, 1)} km
              </span>
            )}
          </div>
          <div className="divide-y divide-app-border/10">
            {cardioActivities.map((item) => (
              <div key={item.activity} className="flex items-center justify-between gap-2 py-2 text-xs">
                <div className="min-w-0">
                  <div className="font-semibold text-app-text truncate">{item.activity}</div>
                  <div className="text-[11px] text-app-muted tabular-nums">
                    {item.sessionCount} {item.sessionCount === 1 ? 'økt' : 'økter'}
                    {item.avgIntensity != null ? ` · snitt ${formatNumber(item.avgIntensity)}/10` : ''}
                  </div>
                </div>
                <div className="text-right tabular-nums shrink-0">
                  <div className="font-semibold text-app-cardio">
                    {item.totalMin > 0 ? formatDuration(item.totalMin) : '–'}
                  </div>
                  {item.totalDistanceKm > 0 && (
                    <div className="text-[11px] text-app-muted">
                      {formatNumber(item.totalDistanceKm, 1)} km
                    </div>
                  )}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Trening per kroppsdel */}
      <section className="card p-4 space-y-3">
        <div className="space-y-0.5">
          <h3 className="text-sm font-bold text-app-text">
            Trening per kroppsdel ({PERIOD_LABELS[period]})
          </h3>
          <p className="text-[11px] text-app-muted">
            Antall loggede øvelser og sett i valgt periode
          </p>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {bodyPartStats.byBodyPart.map(({ bodyPart, loggedCount, totalSets, catalogCount }) => (
            <div
              key={bodyPart}
              className="rounded-xl bg-app-surface-deep border border-app-border/10 p-2.5 text-center space-y-0.5"
            >
              <div className="text-lg font-bold tabular-nums text-app-strength">{loggedCount}</div>
              <div className="text-[11px] text-app-text font-medium">{BODY_PART_LABELS[bodyPart]}</div>
              <div className="text-[10px] text-app-muted tabular-nums">
                {totalSets > 0
                  ? `${totalSets} sett · ${catalogCount} i kat.`
                  : `${catalogCount} i katalog`}
              </div>
            </div>
          ))}
          <div className="rounded-xl bg-app-surface-deep border border-app-cardio/30 p-2.5 col-span-3 flex items-center justify-between px-4">
            <span className="text-xs text-app-muted">Cardioøkter i perioden</span>
            <span className="text-sm font-bold tabular-nums text-app-cardio">
              {summary.cardioSessions}
            </span>
          </div>
        </div>
      </section>

      {/* Økter per øvelse */}
      <section className="card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-sm font-bold text-app-text">
            Økter per øvelse ({PERIOD_LABELS[period]})
          </h3>
          {sessionsPerExercise.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                aria-pressed={exerciseSort === 'count'}
                onClick={() => setExerciseSort('count')}
                className={`chip py-0.5 text-[10px] ${
                  exerciseSort === 'count'
                    ? 'border-app-strength bg-app-strength/20 text-app-text'
                    : 'border-app-border/15 text-app-muted'
                }`}
              >
                Flest økter
              </button>
              <button
                type="button"
                aria-pressed={exerciseSort === 'name'}
                onClick={() => setExerciseSort('name')}
                className={`chip py-0.5 text-[10px] ${
                  exerciseSort === 'name'
                    ? 'border-app-strength bg-app-strength/20 text-app-text'
                    : 'border-app-border/15 text-app-muted'
                }`}
              >
                A–Å
              </button>
              <button
                type="button"
                aria-pressed={hideZeroExercises}
                onClick={() => setHideZeroExercises((prev) => !prev)}
                className={`chip py-0.5 text-[10px] ${
                  hideZeroExercises
                    ? 'border-app-cardio bg-app-cardio/20 text-app-text'
                    : 'border-app-border/15 text-app-muted'
                }`}
              >
                Skjul 0
              </button>
            </div>
          )}
        </div>
        {sessionsPerExercise.length === 0 ? (
          <p className="text-xs text-app-muted">Ingen øvelser i katalogen ennå.</p>
        ) : displayedSessionsPerExercise.length === 0 ? (
          <p className="text-xs text-app-muted">Ingen øvelser logget i valgt periode.</p>
        ) : (
          <div className="space-y-2">
            {displayedSessionsPerExercise.map(({ exercise, sessionCount }) => (
              <div key={exercise.id} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-app-text font-medium truncate pr-2">
                    {exercise.name}
                    <span className="text-app-muted font-normal ml-1.5">
                      {exercise.bodyPart ? BODY_PART_LABELS[exercise.bodyPart] : ''}
                    </span>
                  </span>
                  <span className="tabular-nums font-semibold text-app-text shrink-0">
                    {sessionCount}
                  </span>
                </div>
                <div className="h-2 rounded-full bg-app-surface-deep overflow-hidden">
                  <div
                    className="h-full rounded-full bg-app-strength"
                    style={{ width: `${(sessionCount / maxSessionCount) * 100}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 30-dagerstabell */}
      <section className="card p-4 space-y-3">
        <div className="space-y-1">
          <h3 className="text-sm font-bold text-app-text">Siste 30 dager</h3>
          <p className="text-[11px] text-app-muted">
            Trykk på en dato for å åpne dagen i Logg.
          </p>
        </div>

        <select
          aria-label="Filtrer tabell på øvelse eller cardioaktivitet"
          className="input-field"
          value={tableFilterKey}
          onChange={(e) => setTableFilterKey(e.target.value)}
        >
          <option value="">Alle økter (ingen filter)</option>
          {strengthExercises.length > 0 && (
            <optgroup label="Styrkeøvelser">
              {strengthExercises.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.name}
                </option>
              ))}
            </optgroup>
          )}
          {allCardioActivities.length > 0 && (
            <optgroup label="Cardioaktiviteter">
              {allCardioActivities.map((c) => (
                <option key={`cardio:${c.activity}`} value={`cardio:${c.activity}`}>
                  {c.activity}
                </option>
              ))}
            </optgroup>
          )}
        </select>

        {tableMode !== 'none' && (
          <p className="text-[10px] text-app-muted/80 sm:hidden">
            ← Rull tabellen sidelengs for å se alle kolonner →
          </p>
        )}

        <div className="overflow-x-auto rounded-xl border border-app-border/10">
          <table className="w-full text-[11px] whitespace-nowrap">
            <thead className="bg-app-surface-deep text-app-muted">
              <tr>
                <th className="px-2 py-2 text-left font-medium">Dato</th>
                <th className="px-1.5 py-2 text-left font-medium">Dag</th>
                <th className="px-1.5 py-2 text-center font-medium">Styrke</th>
                <th className="px-1.5 py-2 text-center font-medium">Cardio</th>
                <th className="px-1.5 py-2 text-center font-medium">Rating</th>
                {tableMode === 'strength' && (
                  <>
                    <th className="px-1.5 py-2 text-right font-medium">Sett</th>
                    <th className="px-1.5 py-2 text-right font-medium">Reps</th>
                    <th className="px-2 py-2 text-right font-medium">Maks</th>
                  </>
                )}
                {tableMode === 'cardio' && (
                  <>
                    <th className="px-1.5 py-2 text-right font-medium">Tid</th>
                    <th className="px-2 py-2 text-right font-medium">Intens.</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-app-border/10 tabular-nums">
              {tableRows.map((row) => {
                const highlight = tableMode !== 'none' ? row.hasFilterMatch : row.hasStrength || row.hasCardio;
                return (
                  <tr
                    key={row.date}
                    onClick={() => onOpenDate(row.date)}
                    className={`cursor-pointer transition hover:bg-app-hover/10 ${
                      highlight
                        ? tableMode !== 'none'
                          ? 'bg-app-strength/10'
                          : 'bg-app-surface-2/30'
                        : 'text-app-muted'
                    }`}
                  >
                    <td className="px-2 py-1.5 font-medium text-app-text">
                      {formatShortDate(row.date)}
                    </td>
                    <td className="px-1.5 py-1.5 capitalize">{row.weekday}</td>
                    <td className="px-1.5 py-1.5 text-center">
                      {row.hasStrength ? (
                        <span className="text-app-strength font-bold" aria-label="Styrke">
                          ✓
                        </span>
                      ) : (
                        '–'
                      )}
                    </td>
                    <td className="px-1.5 py-1.5 text-center">
                      {row.hasCardio ? (
                        <span className="text-app-cardio font-bold" aria-label="Cardio">
                          ✓
                        </span>
                      ) : (
                        '–'
                      )}
                    </td>
                    <td className="px-1.5 py-1.5 text-center font-medium">
                      {row.rating != null ? formatNumber(row.rating) : '–'}
                    </td>
                    {tableMode === 'strength' && (
                      <>
                        <td className="px-1.5 py-1.5 text-right">{row.setsText || '–'}</td>
                        <td className="px-1.5 py-1.5 text-right">{row.repsText || '–'}</td>
                        <td className="px-2 py-1.5 text-right font-semibold text-app-strength">
                          {row.weightText || '–'}
                        </td>
                      </>
                    )}
                    {tableMode === 'cardio' && (
                      <>
                        <td className="px-1.5 py-1.5 text-right">{row.durationText || '–'}</td>
                        <td className="px-2 py-1.5 text-right font-semibold text-app-cardio">
                          {row.intensityText || '–'}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
