import { ArrowRightIcon, CheckCircleIcon, CircleIcon } from '@phosphor-icons/react';
import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useCurrent, usePrior, useStore } from '../app/store';
import * as repo from '../data/repo';
import { compareAssessments } from '../domain/compare';
import { formatDate } from '../domain/dates';
import { EVENT_BY_ID } from '../domain/library';
import { LEVEL_NAMES, heatMap, levelCounts, matrixGrid, scoreScenario } from '../domain/risk';
import { STATUS_NAMES, planSummary, requiringTreatment, timing } from '../domain/treatment';
import { STEPS, type Level } from '../domain/types';
import { STEP_NAMES, overallProgress, resumeStep, validateAll } from '../domain/validation';
import { Matrix } from '../ui/charts';
import { LevelFlag, Meter } from '../ui/kit';

function StartHere({ resumeHref, year }: { resumeHref: string; year: number }) {
  const { run } = useStore();
  return (
    <section className="sheet start" aria-labelledby="start-h">
      <div className="start-copy">
        <h2 id="start-h">Start here</h2>
        <p>
          HIPAA requires every healthcare provider to assess, in writing, the risks to the electronic patient
          data it holds (the Security Rule&apos;s risk analysis, 45 CFR 164.308(a)(1)(ii)(A)) and to reduce
          them to a reasonable level (risk management, 164.308(a)(1)(ii)(B)). A missing or incomplete risk
          analysis is one of the most common findings in HHS enforcement actions.
        </p>
        <p>
          This tool walks the IT team at Cedarline Health, a fictional group of nine clinics, through that
          assessment step by step, using the NIST SP 800-30 method, and writes the report leadership signs.
          Last year&apos;s signed assessment is loaded so you can see what changed.
        </p>
        <div className="btn-row mt">
          <Link className="btn btn-primary" to={resumeHref}>
            Continue the {year} assessment <ArrowRightIcon size={16} aria-hidden />
          </Link>
          <button
            type="button"
            className="btn"
            onClick={() => void run((db) => repo.setStartHereHidden(db, true))}
          >
            Hide this panel
          </button>
        </div>
        <p className="legal">
          Not legal advice. This is a portfolio demonstration of the process; it does not certify HIPAA
          compliance.
        </p>
      </div>
      <ol className="start-steps">
        <li>
          <span>
            <strong>Walk the eight steps</strong> on the left of the assessment: scope, assets, threats,
            controls, ratings, risk levels, treatment and sign-off.
          </span>
        </li>
        <li>
          <span>
            <strong>Close the two open gaps</strong> in this year&apos;s treatment plan. Every step tells you
            exactly what is missing.
          </span>
        </li>
        <li>
          <span>
            <strong>Sign it</strong> as the security official and the executive sponsor, then finalize.
          </span>
        </li>
        <li>
          <span>
            <strong>Print the report</strong> or compare risk levels with last year. Everything saves in this
            browser as you type.
          </span>
        </li>
      </ol>
    </section>
  );
}

export function Overview() {
  const { meta, status, today } = useStore();
  const a = useCurrent();
  const prior = usePrior(a);

  const view = useMemo(() => {
    if (!a) return null;
    const results = validateAll(a);
    const scored = a.scenarios.map((s) => scoreScenario(a.method, s)).filter((x) => x !== null);
    const plan = planSummary(a, today);
    const attention = requiringTreatment(a)
      .filter((r) => r.treatment && r.treatment.decision && r.treatment.decision !== 'accept')
      .map((r) => ({ ...r, t: timing(r.treatment!, today) }))
      .filter(
        (r) => r.t.timing === 'overdue' || r.t.timing === 'due-soon' || r.treatment!.status === 'blocked',
      )
      .sort((x, y) => (x.t.daysLeft ?? 0) - (y.t.daysLeft ?? 0));
    return {
      results,
      progress: overallProgress(results),
      resume: resumeStep(results),
      counts: levelCounts(scored.map((s) => s.level)),
      grid: heatMap(scored),
      plan,
      attention,
      comparison: prior ? compareAssessments(prior, a) : null,
      complete: STEPS.filter((s) => results[s].complete).length,
    };
  }, [a, prior, today]);

  if (status === 'loading' || !a || !view) {
    return (
      <div aria-busy="true" aria-label="Loading">
        <div className="skeleton skel-head" />
        <div className="skeleton skel-body" />
      </div>
    );
  }

  const high = view.counts[4] + view.counts[5];
  const resumeHref = `/a/${a.id}/${a.status === 'final' ? 'report' : view.resume}`;
  const c = view.comparison;

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Overview</h1>
          <p>
            {a.title} for {a.scope.organization}.{' '}
            {a.status === 'final' ? 'Final and signed.' : 'Draft in progress.'}
          </p>
        </div>
      </div>

      {!meta.startHereHidden && <StartHere resumeHref={resumeHref} year={a.year} />}

      <div className="ov-grid">
        <div className="stack-lg">
          <section className="sheet" aria-labelledby="cur-h">
            <div className="sheet-h">
              <div>
                <h2 id="cur-h">{a.title}</h2>
                <p className="small muted">
                  Period {formatDate(a.scope.periodStart)} to {formatDate(a.scope.periodEnd)}. Assessor{' '}
                  {a.scope.assessor}.
                </p>
              </div>
              <span className={`badge ${a.status === 'final' ? 'badge-ok' : 'badge-warn'}`}>
                {a.status === 'final' ? 'Final' : 'Draft'}
              </span>
            </div>
            <div className="sheet-b stack">
              <div className="btn-row between">
                <span>
                  <strong className="num">{view.progress}%</strong> complete, {view.complete} of{' '}
                  {STEPS.length} steps
                </span>
                <Link className="btn btn-primary btn-sm" to={resumeHref}>
                  {a.status === 'final' ? 'Open the report' : `Resume at ${STEP_NAMES[view.resume]}`}
                </Link>
              </div>
              <Meter value={view.progress} label="Assessment progress" />
            </div>
            <div className="vitals">
              <div className="vital">
                <div className="vital-v">{a.scenarios.length}</div>
                <div className="vital-l">Risk scenarios</div>
              </div>
              <div className="vital">
                <div className="vital-v">{high}</div>
                <div className="vital-l">
                  High or Very high
                  {c && (
                    <span className={c.highDelta > 0 ? 'trend-up' : c.highDelta < 0 ? 'trend-down' : ''}>
                      {' '}
                      ({c.highDelta > 0 ? '+' : ''}
                      {c.highDelta} vs {c.priorYear})
                    </span>
                  )}
                </div>
              </div>
              <div className="vital">
                <div className={`vital-v ${view.plan.overdue ? 'warn' : ''}`}>{view.plan.overdue}</div>
                <div className="vital-l">Treatment items past due</div>
              </div>
              <div className="vital">
                <div className="vital-v">{view.plan.required - view.plan.decided}</div>
                <div className="vital-l">Risks without a decision</div>
              </div>
            </div>
            <ul className="steps-mini" aria-label="Steps">
              {STEPS.map((s, i) => {
                const r = view.results[s];
                const errs = r.issues.filter((x) => x.severity === 'error').length;
                return (
                  <li key={s}>
                    <Link to={`/a/${a.id}/${s}`}>
                      {r.complete ? (
                        <CheckCircleIcon
                          size={20}
                          weight="fill"
                          color="var(--mint-500)"
                          aria-label="Complete"
                        />
                      ) : (
                        <CircleIcon size={20} color="var(--rule-strong)" aria-label="Not complete" />
                      )}
                      <span>
                        <span className="num muted">{i + 1}.</span> {STEP_NAMES[s]}
                      </span>
                      <span className={`small ${errs ? 'muted' : ''}`}>
                        {r.complete ? 'Complete' : `${errs} to finish`}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>

          <section className="sheet" aria-labelledby="att-h">
            <div className="sheet-h">
              <h2 id="att-h">Treatment plan: needs attention</h2>
              <Link to={`/a/${a.id}/treatment`} className="small">
                Open the plan
              </Link>
            </div>
            {view.attention.length === 0 ? (
              <p className="sheet-b muted">Nothing is overdue, due in the next two weeks or blocked.</p>
            ) : (
              view.attention.map(({ scenario, scored, treatment: t, t: tm }) => (
                <Link key={scenario.id} className="dueline" to={`/a/${a.id}/treatment#rec-${scenario.id}`}>
                  <LevelFlag level={scored.level} short />
                  <span>
                    <strong>{EVENT_BY_ID.get(scenario.threatEventId)?.name}</strong>
                    <span className="small muted block">
                      {t!.owner || 'No owner'}, {STATUS_NAMES[t!.status].toLowerCase()}
                    </span>
                  </span>
                  <span
                    className={`badge ${tm.timing === 'overdue' ? 'badge-bad' : t!.status === 'blocked' ? 'badge-warn' : ''}`}
                  >
                    {tm.timing === 'overdue'
                      ? `${tm.daysOverdue} days overdue`
                      : t!.status === 'blocked'
                        ? 'Blocked'
                        : `Due in ${tm.daysLeft} days`}
                  </span>
                </Link>
              ))
            )}
          </section>
        </div>

        <div className="stack-lg">
          <section className="sheet" aria-labelledby="pic-h">
            <div className="sheet-h">
              <h2 id="pic-h">Risk picture</h2>
              <Link to={`/a/${a.id}/determination`} className="small">
                Risk register
              </Link>
            </div>
            <div className="sheet-b stack">
              <Matrix
                levels={matrixGrid(a.method)}
                counts={view.grid}
                caption="Rated risks by likelihood and impact"
                testId="overview-heatmap"
              />
              <div className="legend">
                {([5, 4, 3, 2, 1] as Level[]).map((l) => (
                  <span key={l} className={`flag flag-${l}`}>
                    {view.counts[l]} {LEVEL_NAMES[l]}
                  </span>
                ))}
              </div>
              {c && (
                <p className="small">
                  Since {c.priorYear}: <span className="trend-up">{c.counts.up} went up</span>,{' '}
                  <span className="trend-down">{c.counts.down} went down</span>, {c.counts.new} new,{' '}
                  {c.counts.closed} no longer assessed.{' '}
                  <Link to={`/a/${a.id}/determination?view=compare`}>See the comparison</Link>
                </p>
              )}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
