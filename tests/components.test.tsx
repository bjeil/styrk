import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BuildVersion } from '../src/components/BuildVersion';
import { StrengthLogEditor } from '../src/components/StrengthLogEditor';
import { Modal, NumberInput } from '../src/components/ui';
import { Login } from '../src/features/Login';
import type { Exercise, LogItem, Session } from '../src/lib/types';

(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true;

describe('UI components', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  it('shows build version with date/time and commit SHA on Login screen', () => {
    act(() => {
      root.render(<Login onSuccess={() => {}} />);
    });
    expect(container.textContent).toContain('Versjon:');
    expect(container.textContent).toContain('testsha');

    act(() => {
      root.render(<BuildVersion />);
    });
    expect(container.textContent).toContain('28.12.2026');
  });

  it('parses Norwegian decimal comma and links label via auto useId in NumberInput', () => {
    const onChange = vi.fn();
    act(() => {
      root.render(<NumberInput label="Vekt (kg)" value={null} onChange={onChange} />);
    });
    const label = container.querySelector('label');
    const input = container.querySelector('input') as HTMLInputElement;
    expect(label?.getAttribute('for')).toBeTruthy();
    expect(label?.getAttribute('for')).toBe(input.id);

    act(() => {
      const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set;
      setter?.call(input, '62,5');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(onChange).toHaveBeenCalledWith(62.5);
  });

  it('renders native dialog Modal without mutating body overflow', () => {
    document.body.style.overflow = '';
    act(() => {
      root.render(
        <Modal open title="Testmodal" onClose={() => {}}>
          <p>Innhold</p>
        </Modal>
      );
    });
    const dialog = document.body.querySelector('dialog');
    expect(dialog).not.toBeNull();
    expect(dialog?.getAttribute('aria-labelledby')).toBeTruthy();
    expect(document.body.style.overflow).toBe('');
  });

  it('shows exercise notes and auto-fills ghost values on one-tap set completion', () => {
    const ex: Exercise = {
      id: 'pullup',
      userId: 'u1',
      name: 'Pull-ups',
      type: 'strength',
      strengthKind: 'base',
      bodyPart: 'back',
      notes: 'Full ekstensjon i bunn',
      updatedAt: '2026-12-01T00:00:00Z',
      deleted: false,
      dirty: 0
    };
    const prevSession: Session = {
      id: 'prev',
      userId: 'u1',
      date: '2026-12-20',
      type: 'strength',
      workoutId: null,
      name: 'Rygg',
      items: [
        {
          kind: 'exercise',
          uid: 'pi1',
          entry: {
            uid: 'pe1',
            exerciseId: 'pullup',
            setRows: [{ uid: 'ps1', reps: 8, weightKg: 10, completed: true }]
          }
        }
      ],
      rating: 8,
      comment: '',
      updatedAt: '2026-12-20T10:00:00Z',
      deleted: false,
      dirty: 0
    };

    let currentItems: LogItem[] = [
      {
        kind: 'exercise',
        uid: 'i1',
        entry: {
          uid: 'e1',
          exerciseId: 'pullup',
          setRows: [{ uid: 's1', reps: null, weightKg: null, completed: false }]
        }
      }
    ];
    const onSetCompleted = vi.fn();

    act(() => {
      root.render(
        <StrengthLogEditor
          items={currentItems}
          exercises={[ex]}
          sessions={[prevSession]}
          sessionDate="2026-12-28"
          onChange={(next) => {
            currentItems = next;
          }}
          onCreateExercise={async () => ex}
          onSetCompleted={onSetCompleted}
        />
      );
    });

    expect(container.textContent).toContain('Full ekstensjon i bunn');
    expect(container.textContent).toContain('0/1 sett');

    const checkBtn = container.querySelector('button[aria-label="Merk sett 1 som fullført"]') as HTMLButtonElement;
    act(() => {
      checkBtn.click();
    });

    expect(onSetCompleted).toHaveBeenCalledTimes(1);
    const updatedEntry = currentItems[0].kind === 'exercise' ? currentItems[0].entry : null;
    expect(updatedEntry?.setRows?.[0].completed).toBe(true);
    expect(updatedEntry?.setRows?.[0].weightKg).toBe(10);
    expect(updatedEntry?.setRows?.[0].reps).toBe(8);
  });
});
