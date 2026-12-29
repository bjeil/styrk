import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

export function Badge({
  children,
  tone = 'neutral',
  className = ''
}: {
  children: React.ReactNode;
  tone?: 'neutral' | 'strength' | 'cardio' | 'danger' | 'success';
  className?: string;
}) {
  const styles: Record<string, string> = {
    neutral: 'border-app-border/20 bg-app-surface-2/60 text-app-text',
    strength: 'border-app-strength/40 bg-app-strength/15 text-app-strength',
    cardio: 'border-app-cardio/40 bg-app-cardio/15 text-app-cardio',
    danger: 'border-app-danger/40 bg-app-danger/15 text-app-danger',
    success: 'border-app-success/40 bg-app-success/15 text-app-success'
  };
  return <span className={`chip ${styles[tone]} ${className}`}>{children}</span>;
}

/**
 * Native modal `<dialog>` med `showModal()`, `closedby="any"` (+ Safari pointer-outside fallback)
 * og CSS `overscroll-behavior: contain` — ingen `body overflow: hidden` scroll-lock.
 */
export function Modal({
  open,
  title,
  onClose,
  children
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open) {
      if (!dialog.open) {
        if (typeof dialog.showModal === 'function') {
          try {
            dialog.showModal();
          } catch {
            dialog.setAttribute('open', '');
          }
        } else {
          dialog.setAttribute('open', '');
        }
      }
    } else if (dialog.open) {
      if (typeof dialog.close === 'function') {
        dialog.close();
      } else {
        dialog.removeAttribute('open');
      }
    }
  }, [open]);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      if (typeof dialog.returnValue === 'string') {
        dialog.returnValue = '';
      }
      onCloseRef.current();
    };
    const handleCancel = (e: Event) => {
      e.preventDefault();
      onCloseRef.current();
    };
    dialog.addEventListener('close', handleClose);
    dialog.addEventListener('cancel', handleCancel);

    // Fallback for nettlesere uten `closedby="any"` (f.eks. eldre Safari)
    let cleanupPointer: (() => void) | undefined;
    const hasClosedBy =
      typeof HTMLDialogElement !== 'undefined' && 'closedBy' in HTMLDialogElement.prototype;
    if (!hasClosedBy) {
      const outside = (e: PointerEvent) => {
        const panel = dialog.firstElementChild;
        if (!panel) return false;
        const r = panel.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      const onDown = (e: PointerEvent) => {
        if (dialog.open) pressedOutside = outside(e);
      };
      const onUp = (e: PointerEvent) => {
        if (dialog.open && pressedOutside && outside(e)) {
          onCloseRef.current();
        }
        pressedOutside = false;
      };
      dialog.addEventListener('pointerdown', onDown);
      dialog.addEventListener('pointerup', onUp);
      cleanupPointer = () => {
        dialog.removeEventListener('pointerdown', onDown);
        dialog.removeEventListener('pointerup', onUp);
      };
    }

    return () => {
      dialog.removeEventListener('close', handleClose);
      dialog.removeEventListener('cancel', handleCancel);
      cleanupPointer?.();
    };
  }, []);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="w-full max-w-md bg-transparent p-0"
      {...({ closedby: 'any' } as Record<string, string>)}
    >
      <div className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-app-surface border border-app-border/15 shadow-2xl p-4 pb-6 text-app-text">
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 id={titleId} className="text-base font-bold text-app-text">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Lukk"
            className="rounded-lg px-2 py-1 text-app-muted hover:bg-app-hover/10 hover:text-app-text"
          >
            ✕
          </button>
        </div>
        {children}
      </div>
    </dialog>,
    document.body
  );
}

/** Parser norsk/internasjonal desimaltekst (støtter både `,` og `.`). */
export function parseLocaleNumber(raw: string): number | null {
  const cleaned = raw.trim().replace(/\s+/g, '').replace(',', '.');
  if (cleaned === '' || cleaned === '.' || cleaned === '-') return null;
  const num = Number(cleaned);
  return Number.isFinite(num) ? num : null;
}

function formatInputValue(value: number | null | undefined, useComma: boolean): string {
  if (value == null || !Number.isFinite(value)) return '';
  const s = String(value);
  return useComma ? s.replace('.', ',') : s;
}

/**
 * Mobilvennlig tallfelt med automatisk `useId()`-kobling for `<label>` og full
 * støtte for norsk desimalkomma (`,`) og punktum (`.`).
 */
export function NumberInput({
  value,
  onChange,
  placeholder,
  label,
  min = 0,
  max,
  integer = false,
  id,
  ariaLabel,
  className = '',
  inputClassName = ''
}: {
  value: number | null | undefined;
  onChange: (val: number | null) => void;
  placeholder?: string;
  label?: string;
  step?: string | number;
  min?: number;
  max?: number;
  integer?: boolean;
  id?: string;
  ariaLabel?: string;
  className?: string;
  inputClassName?: string;
}) {
  const autoId = useId();
  const inputId = id ?? autoId;
  const [text, setText] = useState<string>(() => formatInputValue(value, !integer));
  const [focused, setFocused] = useState(false);

  useEffect(() => {
    if (!focused) {
      setText(formatInputValue(value, !integer));
    }
  }, [value, focused, integer]);

  return (
    <div className={className}>
      {label && (
        <label htmlFor={inputId} className="block text-[11px] font-medium text-app-muted mb-1">
          {label}
        </label>
      )}
      <input
        id={inputId}
        type="text"
        inputMode={integer ? 'numeric' : 'decimal'}
        aria-label={ariaLabel}
        value={text}
        placeholder={placeholder}
        onFocus={() => setFocused(true)}
        onBlur={() => {
          setFocused(false);
          const parsed = parseLocaleNumber(text);
          if (parsed == null) {
            setText('');
            return;
          }
          let clamped = parsed;
          if (integer) clamped = Math.round(clamped);
          if (min != null && clamped < min) clamped = min;
          if (max != null && clamped > max) clamped = max;
          if (clamped !== value) onChange(clamped);
          setText(formatInputValue(clamped, !integer));
        }}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === '') {
            setText('');
            onChange(null);
            return;
          }
          const allowed = integer ? /^\d*$/ : /^\d*[.,]?\d*$/;
          if (!allowed.test(raw)) return;
          setText(raw);
          const parsed = parseLocaleNumber(raw);
          if (parsed != null) {
            let next = integer ? Math.round(parsed) : parsed;
            if (min != null && next < min) next = min;
            if (max != null && next > max) next = max;
            onChange(next);
          }
        }}
        className={`input-field text-center tabular-nums px-2 py-1.5 ${inputClassName}`}
      />
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="card p-6 text-center space-y-2">
      <p className="font-semibold text-app-text">{title}</p>
      <p className="text-sm text-app-muted">{description}</p>
      {action && <div className="pt-2">{action}</div>}
    </div>
  );
}
