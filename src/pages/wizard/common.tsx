import { CaretRightIcon } from '@phosphor-icons/react';
import type { ReactNode } from 'react';

export function StepHead({
  title,
  cites,
  children,
}: {
  title: string;
  cites: string[];
  children: ReactNode;
}) {
  return (
    <div className="step-head">
      <div>
        <h2>{title}</h2>
        <p>{children}</p>
      </div>
      <div className="btn-row">
        {cites.map((c) => (
          <span key={c} className="cite">
            {c}
          </span>
        ))}
      </div>
    </div>
  );
}

/** A collapsible record row. The id lets validation messages open and scroll to it. */
export function Record({
  id,
  title,
  sub,
  meta,
  hasError,
  children,
  defaultOpen = false,
}: {
  id: string;
  title: ReactNode;
  sub?: ReactNode;
  meta?: ReactNode;
  hasError?: boolean;
  children: ReactNode;
  defaultOpen?: boolean;
}) {
  return (
    <details
      className={`record ${hasError ? 'record-has-error' : ''}`}
      id={`rec-${id}`}
      open={defaultOpen || undefined}
    >
      <summary>
        <CaretRightIcon className="caret" size={16} aria-hidden />
        <span className="record-title">
          {title}
          {sub && <span className="record-sub block">{sub}</span>}
        </span>
        {meta && <span className="record-meta">{meta}</span>}
      </summary>
      <div className="record-body">{children}</div>
    </details>
  );
}

export function errorRefs(issues: { ref?: string; severity: string }[]): Set<string> {
  return new Set(issues.filter((i) => i.severity === 'error' && i.ref).map((i) => i.ref!));
}
