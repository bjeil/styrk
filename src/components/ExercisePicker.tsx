import { useMemo, useState } from 'react';
import {
  BODY_PARTS,
  BODY_PART_LABELS,
  EXERCISE_TYPE_LABELS,
  STRENGTH_KIND_LABELS,
  type BodyPart,
  type Exercise,
  type ExerciseType,
  type StrengthKind
} from '../lib/types';
import { Modal } from './ui';

export function ExercisePicker({
  open,
  title = 'Velg øvelse',
  exercises,
  onClose,
  onPick,
  onCreateExercise
}: {
  open: boolean;
  title?: string;
  exercises: Exercise[];
  onClose: () => void;
  onPick: (exercise: Exercise) => void;
  onCreateExercise: (input: {
    name: string;
    type: ExerciseType;
    strengthKind: StrengthKind | null;
    bodyPart: BodyPart | null;
  }) => Promise<Exercise>;
}) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | ExerciseType>('all');
  const [bodyFilter, setBodyFilter] = useState<'all' | BodyPart>('all');
  const [creating, setCreating] = useState(false);

  const [newName, setNewName] = useState('');
  const [newType, setNewType] = useState<ExerciseType>('strength');
  const [newKind, setNewKind] = useState<StrengthKind>('base');
  const [newBody, setNewBody] = useState<BodyPart>('legs');
  const [saving, setSaving] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return exercises.filter((ex) => {
      if (typeFilter !== 'all' && ex.type !== typeFilter) return false;
      if (typeFilter !== 'cardio' && bodyFilter !== 'all' && ex.bodyPart !== bodyFilter) return false;
      if (q && !ex.name.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [exercises, search, typeFilter, bodyFilter]);

  async function handleQuickCreate() {
    if (!newName.trim() || saving) return;
    setSaving(true);
    try {
      const created = await onCreateExercise({
        name: newName.trim(),
        type: newType,
        strengthKind: newType === 'strength' ? newKind : null,
        bodyPart: newType === 'strength' ? newBody : null
      });
      setNewName('');
      setCreating(false);
      onPick(created);
    } finally {
      setSaving(false);
    }
  }

  return (
    <Modal open={open} title={title} onClose={onClose}>
      {creating ? (
        <div
          className="space-y-3"
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              e.stopPropagation();
              void handleQuickCreate();
            }
          }}
        >
          <div>
            <label htmlFor="quick-ex-name" className="block text-xs font-medium text-app-muted mb-1">
              Navn på øvelse
            </label>
            <input
              id="quick-ex-name"
              type="text"
              className="input-field"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="F.eks. Knebøy eller Jogging"
              autoFocus
            />
          </div>
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setNewType('strength')}
              className={`rounded-xl py-2 text-sm font-medium border ${
                newType === 'strength'
                  ? 'border-app-strength bg-app-strength/15 text-app-strength'
                  : 'border-app-border/20 text-app-muted'
              }`}
            >
              Styrke
            </button>
            <button
              type="button"
              onClick={() => setNewType('cardio')}
              className={`rounded-xl py-2 text-sm font-medium border ${
                newType === 'cardio'
                  ? 'border-app-cardio bg-app-cardio/15 text-app-cardio'
                  : 'border-app-border/20 text-app-muted'
              }`}
            >
              Cardio
            </button>
          </div>

          {newType === 'strength' && (
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="quick-ex-kind" className="block text-xs font-medium text-app-muted mb-1">
                  Kategori
                </label>
                <select
                  id="quick-ex-kind"
                  className="input-field"
                  value={newKind}
                  onChange={(e) => setNewKind(e.target.value as StrengthKind)}
                >
                  <option value="base">Baseøvelse</option>
                  <option value="isolation">Isolasjonsøvelse</option>
                </select>
              </div>
              <div>
                <label htmlFor="quick-ex-body" className="block text-xs font-medium text-app-muted mb-1">
                  Kroppsdel
                </label>
                <select
                  id="quick-ex-body"
                  className="input-field"
                  value={newBody}
                  onChange={(e) => setNewBody(e.target.value as BodyPart)}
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

          <div className="flex gap-2 pt-1">
            <button type="button" onClick={() => setCreating(false)} className="btn-ghost flex-1">
              Avbryt
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void handleQuickCreate();
              }}
              disabled={!newName.trim() || saving}
              className="btn-primary flex-1"
            >
              Opprett og velg
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex gap-2">
            <input
              type="search"
              className="input-field flex-1"
              placeholder="Søk etter øvelse…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <button
              type="button"
              onClick={() => {
                setNewName(search);
                setCreating(true);
              }}
              className="btn-primary whitespace-nowrap px-3"
            >
              + Ny
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(['all', 'strength', 'cardio'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setTypeFilter(t);
                  if (t === 'cardio') setBodyFilter('all');
                }}
                className={`chip ${
                  typeFilter === t
                    ? 'border-app-strength bg-app-strength/20 text-app-text'
                    : 'border-app-border/15 text-app-muted'
                }`}
              >
                {t === 'all' ? 'Alle' : EXERCISE_TYPE_LABELS[t]}
              </button>
            ))}
          </div>

          {typeFilter !== 'cardio' && (
            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setBodyFilter('all')}
                className={`chip ${
                  bodyFilter === 'all'
                    ? 'border-app-border/40 bg-app-surface-2 text-app-text'
                    : 'border-app-border/15 text-app-muted'
                }`}
              >
                Alle deler
              </button>
              {BODY_PARTS.map((bp) => (
                <button
                  key={bp}
                  type="button"
                  onClick={() => setBodyFilter(bp)}
                  className={`chip ${
                    bodyFilter === bp
                      ? 'border-app-border/40 bg-app-surface-2 text-app-text'
                      : 'border-app-border/15 text-app-muted'
                  }`}
                >
                  {BODY_PART_LABELS[bp]}
                </button>
              ))}
            </div>
          )}

          <div className="divide-y divide-app-border/10 max-h-72 overflow-y-auto rounded-xl border border-app-border/10">
            {filtered.length === 0 ? (
              <div className="p-4 text-center text-sm text-app-muted">
                Ingen øvelser funnet. Trykk «+ Ny» for å opprette en.
              </div>
            ) : (
              filtered.map((ex) => (
                <button
                  key={ex.id}
                  type="button"
                  onClick={() => onPick(ex)}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-app-hover/10 transition"
                >
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-app-text truncate">{ex.name}</div>
                    <div className="text-[11px] text-app-muted">
                      {ex.type === 'cardio'
                        ? 'Cardio'
                        : [
                            ex.bodyPart ? BODY_PART_LABELS[ex.bodyPart] : null,
                            ex.strengthKind ? STRENGTH_KIND_LABELS[ex.strengthKind] : null
                          ]
                            .filter(Boolean)
                            .join(' · ')}
                    </div>
                  </div>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      ex.type === 'cardio' ? 'bg-app-cardio' : 'bg-app-strength'
                    }`}
                  />
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
