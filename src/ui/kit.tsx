import { CheckCircleIcon, WarningCircleIcon, WarningIcon } from '@phosphor-icons/react';
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { LEVEL_NAMES, LEVEL_SHORT } from '../domain/risk';
import type { Level } from '../domain/types';
import type { StepResult } from '../domain/validation';

export function LevelFlag({ level, short = false }: { level: Level | null | undefined; short?: boolean }) {
  if (!level) return <span className="flag flag-none">Not rated</span>;
  return (
    <span className={`flag flag-${level}`} title={LEVEL_NAMES[level]}>
      {short ? LEVEL_SHORT[level] : LEVEL_NAMES[level]}
    </span>
  );
}

export function Field({
  label,
  hint,
  children,
  className = '',
  htmlFor,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
  className?: string;
  htmlFor?: string;
}) {
  return (
    <div className={`field ${className}`}>
      <label htmlFor={htmlFor}>{label}</label>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </div>
  );
}

/**
 * A text input that keeps typing local and saves 400 ms after the last keystroke, and on blur.
 * It re-syncs from the stored value whenever it is not focused, so edits from another tab show up.
 */
export function TextInput({
  value,
  onCommit,
  multiline = false,
  type = 'text',
  invalid = false,
  ...rest
}: {
  value: string;
  onCommit: (v: string) => void;
  multiline?: boolean;
  type?: 'text' | 'date' | 'number';
  invalid?: boolean;
  id?: string;
  disabled?: boolean;
  rows?: number;
  'aria-label'?: string;
  'aria-describedby'?: string;
  min?: number;
}) {
  const [local, setLocal] = useState(value);
  const focused = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const latest = useRef(value);

  useEffect(() => {
    latest.current = value;
    if (!focused.current) setLocal(value);
  }, [value]);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  const commit = (v: string) => {
    window.clearTimeout(timer.current);
    if (v !== latest.current) onCommit(v);
  };
  const change = (v: string) => {
    setLocal(v);
    window.clearTimeout(timer.current);
    // Date pickers commit at once; typing waits for a pause.
    if (type === 'date') commit(v);
    else timer.current = window.setTimeout(() => commit(v), 400);
  };
  const common = {
    value: local,
    'aria-invalid': invalid || undefined,
    onFocus: () => (focused.current = true),
    onBlur: () => {
      focused.current = false;
      commit(local);
    },
    ...rest,
  };
  return multiline ? (
    <textarea {...common} onChange={(e) => change(e.target.value)} />
  ) : (
    <input {...common} type={type} onChange={(e) => change(e.target.value)} />
  );
}

export function Seg<T extends string | number>({
  legend,
  value,
  options,
  onChange,
  disabled,
  hideLegend = false,
}: {
  legend: string;
  value: T | null;
  options: readonly { value: T; label: string }[];
  onChange: (v: T) => void;
  disabled?: boolean;
  hideLegend?: boolean;
}) {
  const name = useId();
  return (
    <fieldset>
      <legend className={hideLegend ? 'visually-hidden' : undefined}>{legend}</legend>
      <div className="seg">
        {options.map((o) => (
          <label key={String(o.value)}>
            <input
              type="radio"
              name={name}
              value={String(o.value)}
              checked={value === o.value}
              disabled={disabled}
              onChange={() => onChange(o.value)}
            />
            <span>{o.label}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function Meter({ value, label }: { value: number; label: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div
      className="meter"
      role="progressbar"
      aria-valuenow={v}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-label={label}
    >
      <span style={{ width: `${v}%` }} />
    </div>
  );
}

/** Opens and scrolls to the record an issue points at. */
export function revealRecord(ref: string) {
  const el = document.getElementById(`rec-${ref}`);
  if (!el) return;
  if (el instanceof HTMLDetailsElement) el.open = true;
  el.scrollIntoView({
    block: 'center',
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
  });
  const focusable = el.querySelector<HTMLElement>('summary, input, select, textarea, button');
  focusable?.focus({ preventScroll: true });
}

export function IssuePanel({ result, doneText }: { result: StepResult; doneText: string }) {
  const errors = result.issues.filter((i) => i.severity === 'error');
  const warnings = result.issues.filter((i) => i.severity === 'warning');
  if (!errors.length && !warnings.length) {
    return (
      <div className="sheet sheet-pad issues ok" data-testid="step-status">
        <div className="btn-row">
          <CheckCircleIcon size={20} weight="fill" color="var(--mint-700)" aria-hidden />
          <strong>{doneText}</strong>
        </div>
      </div>
    );
  }
  const item = (i: (typeof result.issues)[number], k: number) => (
    <li key={k} className={i.severity === 'error' ? 'issue-err' : 'issue-warn'}>
      {i.severity === 'error' ? (
        <WarningCircleIcon size={16} weight="fill" aria-label="Needs fixing" />
      ) : (
        <WarningIcon size={16} weight="fill" aria-label="Warning" />
      )}
      <span>
        {i.ref && /^[A-Z]/.test(i.ref) ? (
          <button type="button" className="btn btn-link" onClick={() => revealRecord(i.ref!)}>
            {i.message}
          </button>
        ) : (
          i.message
        )}
      </span>
    </li>
  );
  return (
    <div className={`sheet sheet-pad issues ${errors.length ? '' : 'ok'}`} data-testid="step-status">
      <strong>
        {errors.length
          ? `${errors.length} item${errors.length === 1 ? '' : 's'} to finish before this step is complete`
          : doneText}
      </strong>
      <ul>
        {errors.slice(0, 8).map(item)}
        {warnings.slice(0, 6).map((w, k) => item(w, k + 100))}
      </ul>
      {errors.length > 8 && <p className="small muted">and {errors.length - 8} more.</p>}
    </div>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <strong>{title}</strong>
      {children}
    </div>
  );
}

/** Two-step confirmation in place, instead of a browser dialog. */
export function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  className = 'btn btn-danger btn-sm',
  disabled,
}: {
  label: ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  className?: string;
  disabled?: boolean;
}) {
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <button type="button" className={className} onClick={() => setAsking(true)} disabled={disabled}>
        {label}
      </button>
    );
  }
  return (
    <span className="btn-row" role="group" aria-label="Confirm">
      <button
        type="button"
        className="btn btn-danger btn-sm"
        autoFocus
        onClick={() => {
          setAsking(false);
          onConfirm();
        }}
      >
        {confirmLabel}
      </button>
      <button type="button" className="btn btn-sm" onClick={() => setAsking(false)}>
        Cancel
      </button>
    </span>
  );
}

export function download(filename: string, text: string, mime = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function newId(prefix: string, existing: readonly { id: string }[]): string {
  const nums = existing.map((x) => Number(x.id.replace(/^\D+-?/, ''))).filter((n) => Number.isFinite(n));
  const next = (nums.length ? Math.max(...nums) : 0) + 1;
  return `${prefix}-${String(next).padStart(2, '0')}`;
}
