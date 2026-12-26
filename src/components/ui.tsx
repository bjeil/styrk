import React, { useEffect } from 'react';
import { createPortal } from 'react-dom';

export function Card({
  children,
  className = ''
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={`card p-4 ${className}`}>{children}</div>;
}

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
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || typeof document === 'undefined') return null;
  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 backdrop-blur-[2px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-app-surface border border-app-border/15 shadow-2xl p-4 pb-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2 mb-3">
          <h2 className="text-base font-bold text-app-text">{title}</h2>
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
    </div>,
    document.body
  );
}

export function NumberInput({
  value,
  onChange,
  placeholder,
  label,
  step = 'any',
  min = 0,
  id,
  className = ''
}: {
  value: number | null | undefined;
  onChange: (val: number | null) => void;
  placeholder?: string;
  label?: string;
  step?: string | number;
  min?: number;
  id?: string;
  className?: string;
}) {
  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="block text-[11px] font-medium text-app-muted mb-1">
          {label}
        </label>
      )}
      <input
        id={id}
        type="number"
        inputMode="decimal"
        step={step}
        min={min}
        value={value ?? ''}
        placeholder={placeholder}
        onChange={(e) => {
          const raw = e.target.value;
          if (raw === '') {
            onChange(null);
            return;
          }
          const num = Number(raw);
          onChange(Number.isFinite(num) ? num : null);
        }}
        className="input-field text-center tabular-nums px-2 py-1.5"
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
