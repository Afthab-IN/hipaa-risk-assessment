import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  FloppyDiskIcon,
  LockSimpleIcon,
} from '@phosphor-icons/react';
import { useCallback, useEffect, useMemo, type ComponentType } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { usePrior, useStore } from '../../app/store';
import * as repo from '../../data/repo';
import { formatDate, toISODate } from '../../domain/dates';
import { STEPS, type Assessment, type StepId } from '../../domain/types';
import { STEP_NAMES, overallProgress, validateAll, type StepResult } from '../../domain/validation';
import { Meter } from '../../ui/kit';
import { AssetsStep } from './AssetsStep';
import { ControlsStep } from './ControlsStep';
import { DeterminationStep } from './DeterminationStep';
import { RatingStep } from './RatingStep';
import { ReportStep } from './ReportStep';
import { ScopeStep } from './ScopeStep';
import { ThreatsStep } from './ThreatsStep';
import { TreatmentStep } from './TreatmentStep';

export type Edit = (fn: (draft: Assessment) => void) => void;

export interface StepProps {
  a: Assessment;
  prior: Assessment | null;
  results: Record<StepId, StepResult>;
  result: StepResult;
  readOnly: boolean;
  edit: Edit;
}

const COMPONENTS: Record<StepId, ComponentType<StepProps>> = {
  scope: ScopeStep,
  assets: AssetsStep,
  threats: ThreatsStep,
  controls: ControlsStep,
  rating: RatingStep,
  determination: DeterminationStep,
  treatment: TreatmentStep,
  report: ReportStep,
};

function savedAt(iso: string, today: string) {
  const d = new Date(iso);
  const day = toISODate(d);
  const time = d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return day === today ? `at ${time}` : `${formatDate(day)}, ${time}`;
}

export default function Wizard() {
  const { id, step } = useParams();
  const { get, status, edit: storeEdit, run, pending, today } = useStore();
  const navigate = useNavigate();
  const a = get(id);
  const prior = usePrior(a);
  const stepId = (STEPS as readonly string[]).includes(step ?? '') ? (step as StepId) : null;

  const results = useMemo(() => (a ? validateAll(a) : null), [a]);
  const readOnly = a?.status === 'final';

  const edit: Edit = useCallback(
    (fn) => {
      if (!a) return;
      void storeEdit(a.id, (d) => {
        fn(d);
        return d;
      });
    },
    [a, storeEdit],
  );

  // Remember the step so "Resume" brings the user back here, in this tab or another.
  useEffect(() => {
    if (a && stepId && a.currentStep !== stepId) void run((db) => repo.setStep(db, a.id, stepId));
  }, [a, stepId, run]);

  useEffect(() => {
    if (stepId) document.title = `${STEP_NAMES[stepId]} | ${a?.title ?? 'Assessment'} | Cedarline Health`;
  }, [stepId, a?.title]);

  // Deep links such as #rec-RS-10 open and scroll to that record once it has rendered.
  useEffect(() => {
    const hash = window.location.hash.slice(1);
    if (!hash) return;
    const t = window.setTimeout(() => {
      const el = document.getElementById(hash);
      if (el instanceof HTMLDetailsElement) el.open = true;
      el?.scrollIntoView({ block: 'start' });
    }, 50);
    return () => window.clearTimeout(t);
  }, [stepId]);

  if (status === 'loading') {
    return (
      <div aria-busy="true" aria-label="Loading">
        <div className="skeleton skel-head" />
        <div className="skeleton skel-body" />
      </div>
    );
  }
  if (!a || !results || !stepId) {
    return (
      <div className="sheet sheet-pad stack narrow">
        <h1>Assessment not found</h1>
        <p className="muted">
          There is no {a ? 'such step' : `assessment called ${id}`}. It may have been deleted, or the demo
          data was reset.
        </p>
        <div className="btn-row">
          <Link className="btn btn-primary" to="/assessments">
            All assessments
          </Link>
        </div>
      </div>
    );
  }

  const idx = STEPS.indexOf(stepId);
  const Step = COMPONENTS[stepId];
  const progress = overallProgress(results);
  const go = (s: StepId) => navigate(`/a/${a.id}/${s}`);

  return (
    <>
      <header className="sheet chart-head" aria-label="Assessment record">
        <div className="chart-id">
          <span className="label">Record {a.id}</span>
          <h1>{a.title}</h1>
        </div>
        <dl className="chart-fields">
          <div>
            <dt>Organization</dt>
            <dd>{a.scope.organization}</dd>
          </div>
          <div>
            <dt>Period</dt>
            <dd>
              {formatDate(a.scope.periodStart)} to {formatDate(a.scope.periodEnd)}
            </dd>
          </div>
          <div>
            <dt>Assessor</dt>
            <dd>{a.scope.assessor || 'Not set'}</dd>
          </div>
          <div>
            <dt>Compared with</dt>
            <dd>
              {prior
                ? prior.title.replace(' HIPAA Security Risk Assessment', ' assessment')
                : 'None (first year)'}
            </dd>
          </div>
        </dl>
        <div className="chart-status">
          <span className={`badge ${readOnly ? 'badge-ok' : 'badge-warn'}`}>
            {readOnly ? (
              <>
                <LockSimpleIcon size={14} aria-hidden /> Final, signed {formatDate(a.finalizedOn)}
              </>
            ) : (
              'Draft'
            )}
          </span>
          <span className="saved" aria-live="polite" data-testid="saved">
            {pending > 0 ? (
              <>
                <FloppyDiskIcon size={14} aria-hidden /> Saving
              </>
            ) : (
              <>
                <CheckIcon size={14} aria-hidden /> Saved {savedAt(a.updatedAt, today)}
              </>
            )}
          </span>
        </div>
      </header>

      <div className="mobile-steps no-print">
        <label className="visually-hidden" htmlFor="step-select">
          Step
        </label>
        <select id="step-select" value={stepId} onChange={(e) => go(e.target.value as StepId)}>
          {STEPS.map((s, i) => (
            <option key={s} value={s}>
              {i + 1}. {STEP_NAMES[s]} {results[s].complete ? '(complete)' : ''}
            </option>
          ))}
        </select>
        <span className="num small">{progress}%</span>
      </div>

      <div className="wizard">
        <nav className="sheet tabs-wrap no-print" aria-label="Assessment steps">
          <div className="tabs">
            <div className="tabs-progress">
              <div className="btn-row between small">
                <span>Progress</span>
                <span className="num">{progress}%</span>
              </div>
              <Meter value={progress} label="Assessment progress" />
            </div>
            <ol className="steps-list">
              {STEPS.map((s, i) => {
                const r = results[s];
                return (
                  <li key={s}>
                    <Link
                      className="tab"
                      to={`/a/${a.id}/${s}`}
                      aria-current={s === stepId ? 'step' : undefined}
                    >
                      <span className={`tab-n ${r.complete ? 'done' : ''}`} aria-hidden>
                        {r.complete ? <CheckIcon size={14} weight="bold" /> : i + 1}
                      </span>
                      <span>
                        {STEP_NAMES[s]}
                        <span className="visually-hidden">
                          {r.complete ? ', complete' : ', not complete'}
                        </span>
                      </span>
                      <span className="tab-count">
                        {r.total > 0 && !r.complete ? `${r.done}/${r.total}` : ''}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ol>
          </div>
        </nav>

        <div className="stack-lg">
          {readOnly && stepId !== 'report' && (
            <div className="sheet sheet-pad issues ok no-print">
              <strong>This assessment is final and signed, so it is read-only.</strong>{' '}
              <span className="small">Reopen it from the Report and sign-off step to change anything.</span>
            </div>
          )}
          <Step
            a={a}
            prior={prior}
            results={results}
            result={results[stepId]}
            readOnly={readOnly}
            edit={edit}
          />
          <div className="step-foot no-print">
            {idx > 0 ? (
              <button type="button" className="btn" onClick={() => go(STEPS[idx - 1]!)}>
                <ArrowLeftIcon size={16} aria-hidden /> {STEP_NAMES[STEPS[idx - 1]!]}
              </button>
            ) : (
              <span />
            )}
            {idx < STEPS.length - 1 && (
              <button type="button" className="btn btn-primary" onClick={() => go(STEPS[idx + 1]!)}>
                Continue to {STEP_NAMES[STEPS[idx + 1]!]} <ArrowRightIcon size={16} aria-hidden />
              </button>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
