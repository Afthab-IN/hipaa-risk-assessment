import { ArrowDownIcon, ArrowUpIcon, DownloadSimpleIcon } from '@phosphor-icons/react';
import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CHANGE_NAMES, compareAssessments, type Change } from '../../domain/compare';
import { EVENT_BY_ID, VULN_BY_ID } from '../../domain/library';
import { riskRegisterCsv } from '../../domain/lifecycle';
import { findings } from '../../domain/report';
import { LEVEL_NAMES, METHODS, heatMap, levelCounts, matrixGrid } from '../../domain/risk';
import { DECISION_NAMES } from '../../domain/treatment';
import type { Level, MatrixId } from '../../domain/types';
import { Matrix } from '../../ui/charts';
import { Empty, Field, IssuePanel, LevelFlag, Seg, TextInput, download } from '../../ui/kit';
import { StepHead } from './common';
import type { StepProps } from './Wizard';

function ChangeCell({
  change,
  levelDelta,
  scoreDelta,
}: {
  change: Change;
  levelDelta: number;
  scoreDelta: number;
}) {
  if (change === 'up')
    return (
      <span className="trend-up">
        <ArrowUpIcon size={14} weight="bold" aria-hidden />{' '}
        {levelDelta ? `${levelDelta > 0 ? '+' : ''}${levelDelta} level` : `score +${scoreDelta}`}
      </span>
    );
  if (change === 'down')
    return (
      <span className="trend-down">
        <ArrowDownIcon size={14} weight="bold" aria-hidden />{' '}
        {levelDelta ? `${levelDelta} level` : `score ${scoreDelta}`}
      </span>
    );
  return <span className="muted">{CHANGE_NAMES[change]}</span>;
}

export function DeterminationStep({ a, prior, result, readOnly, edit }: StepProps) {
  const [params, setParams] = useSearchParams();
  const view = params.get('view') === 'compare' ? 'compare' : 'register';
  const [cell, setCell] = useState<[Level, Level] | null>(null);
  const { rows, unrated } = useMemo(() => findings(a), [a]);
  const counts = levelCounts(rows.map((r) => r.scored.level));
  const comparison = useMemo(() => (prior ? compareAssessments(prior, a) : null), [prior, a]);
  const shown = cell
    ? rows.filter((r) => r.scored.likelihood === cell[0] && r.scored.impact === cell[1])
    : rows;

  return (
    <>
      <StepHead
        title="Risk determination"
        cites={['NIST SP 800-30 Rev. 1, Table I-2', '164.308(a)(1)(ii)(A)']}
      >
        Choose how likelihood and impact combine into a level of risk, record leadership&apos;s risk
        tolerance, and review the register. Risks at or above the threshold go to the treatment plan.
      </StepHead>
      <IssuePanel result={result} doneText="Every risk has a level and the tolerance is recorded." />

      <section className="sheet" aria-labelledby="m-h">
        <div className="sheet-h">
          <h3 id="m-h">Method and tolerance</h3>
        </div>
        <div className="sheet-b form-grid">
          <div className="stack">
            <Seg<MatrixId>
              legend="Risk matrix"
              value={a.method}
              disabled={readOnly}
              options={[
                { value: 'nist-800-30', label: 'NIST 800-30 matrix' },
                { value: 'score-bands', label: 'Score bands' },
              ]}
              onChange={(v) => edit((d) => void (d.method = v))}
            />
            <p className="small muted">{METHODS[a.method].description}</p>
            <Seg<Level>
              legend="Treat risks at or above"
              value={a.threshold}
              disabled={readOnly}
              options={([2, 3, 4] as Level[]).map((l) => ({ value: l, label: LEVEL_NAMES[l] }))}
              onChange={(v) => edit((d) => void (d.threshold = v))}
            />
          </div>
          <Field
            label="Risk tolerance statement"
            htmlFor="tol"
            hint="Approved by leadership. It goes into the report methodology."
          >
            <TextInput
              id="tol"
              multiline
              rows={5}
              value={a.tolerance}
              disabled={readOnly}
              invalid={!a.tolerance.trim()}
              onCommit={(v) => edit((d) => void (d.tolerance = v))}
            />
          </Field>
        </div>
      </section>

      <div className="filters" role="group" aria-label="View">
        <button
          type="button"
          className="chip"
          aria-pressed={view === 'register'}
          onClick={() => setParams({}, { replace: true })}
        >
          Risk register
        </button>
        <button
          type="button"
          className="chip"
          aria-pressed={view === 'compare'}
          onClick={() => setParams({ view: 'compare' }, { replace: true })}
        >
          {comparison ? `Change since ${comparison.priorYear}` : 'Change since last year'}
        </button>
      </div>

      {view === 'register' ? (
        <section className="sheet" aria-labelledby="reg-h">
          <div className="sheet-h">
            <div>
              <h3 id="reg-h">Risk register</h3>
              <p className="small muted">
                {rows.length} rated{unrated.length ? `, ${unrated.length} not rated` : ''}. Click a heat map
                cell to filter.
              </p>
            </div>
            <button
              type="button"
              className="btn btn-sm"
              onClick={() => download(`${a.id}-risk-register.csv`, riskRegisterCsv(a))}
            >
              <DownloadSimpleIcon size={16} aria-hidden /> Risk register CSV
            </button>
          </div>
          <div className="sheet-b reg-top">
            <Matrix
              levels={matrixGrid(a.method)}
              counts={heatMap(rows.map((r) => r.scored))}
              selected={cell}
              onSelect={setCell}
              caption="Heat map of rated risks"
              testId="heatmap"
            />
            <div className="stack">
              {([5, 4, 3, 2, 1] as Level[]).map((l) => (
                <div key={l} className="btn-row between">
                  <LevelFlag level={l} />
                  <span className="num">{counts[l]}</span>
                </div>
              ))}
              {cell && (
                <button type="button" className="btn btn-sm" onClick={() => setCell(null)}>
                  Show all risks
                </button>
              )}
            </div>
          </div>
          <div className="tbl-wrap">
            <table className="tbl tbl-stack" data-testid="register">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Threat event and vulnerability</th>
                  <th>Likelihood</th>
                  <th>Impact</th>
                  <th className="r">Score</th>
                  <th>Level</th>
                  <th>Decision</th>
                </tr>
              </thead>
              <tbody>
                {shown.length === 0 && (
                  <tr>
                    <td colSpan={7}>
                      <Empty title="No rated risks yet">
                        Rate scenarios in the Likelihood and impact step.
                      </Empty>
                    </td>
                  </tr>
                )}
                {shown.map((r) => (
                  <tr key={r.id}>
                    <td className="id">{r.id}</td>
                    <td>
                      {r.event}
                      <span className="sub">{r.vulnerability}</span>
                    </td>
                    <td>{LEVEL_NAMES[r.scored.likelihood]}</td>
                    <td>
                      {LEVEL_NAMES[r.scored.impact]} <span className="small muted">{r.cia}</span>
                    </td>
                    <td className="r num">{r.scored.score}</td>
                    <td>
                      <LevelFlag level={r.scored.level} />
                    </td>
                    <td>
                      {r.scored.level < a.threshold ? (
                        <span className="small muted">Monitor</span>
                      ) : r.decision ? (
                        DECISION_NAMES[r.decision]
                      ) : (
                        <span className="badge badge-bad">Needs decision</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : comparison ? (
        <section className="sheet" aria-labelledby="cmp-h">
          <div className="sheet-h">
            <div>
              <h3 id="cmp-h">Change since the {comparison.priorYear} assessment</h3>
              <p className="small muted">
                Pairs are matched by threat event and vulnerability. {comparison.counts.up} up,{' '}
                {comparison.counts.down} down, {comparison.counts.new} new, {comparison.counts.same}{' '}
                unchanged, {comparison.counts.closed} no longer assessed.
              </p>
            </div>
          </div>
          <div className="sheet-b cmp-levels">
            {([5, 4, 3, 2, 1] as Level[]).map((l) => {
              const d = comparison.currentLevels[l] - comparison.priorLevels[l];
              return (
                <div key={l} className="cmp-level">
                  <LevelFlag level={l} />
                  <span className="num">
                    {comparison.priorLevels[l]} to {comparison.currentLevels[l]}
                  </span>
                  <span className={`small ${d === 0 ? 'muted' : ''}`}>
                    {d === 0 ? 'no change' : `${d > 0 ? '+' : ''}${d}`}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="tbl-wrap">
            <table className="tbl tbl-stack" data-testid="comparison">
              <thead>
                <tr>
                  <th>Threat event and vulnerability</th>
                  <th>{comparison.priorYear}</th>
                  <th>{comparison.currentYear}</th>
                  <th>Change</th>
                </tr>
              </thead>
              <tbody>
                {comparison.rows.map((r) => (
                  <tr key={r.key}>
                    <td>
                      {EVENT_BY_ID.get(r.threatEventId)?.name}
                      <span className="sub">{VULN_BY_ID.get(r.vulnerabilityId)?.name}</span>
                    </td>
                    <td>
                      {r.prior ? (
                        <LevelFlag level={r.prior.level} />
                      ) : (
                        <span className="muted small">Not assessed</span>
                      )}
                    </td>
                    <td>
                      {r.current ? (
                        <LevelFlag level={r.current.level} />
                      ) : (
                        <span className="muted small">
                          {r.change === 'closed' ? 'Not assessed' : 'Not rated'}
                        </span>
                      )}
                    </td>
                    <td>
                      <ChangeCell change={r.change} levelDelta={r.levelDelta} scoreDelta={r.scoreDelta} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      ) : (
        <section className="sheet">
          <Empty title="No earlier assessment to compare with">
            This is the first assessment on record. Next year&apos;s assessment, started from this one, will
            show what moved.
          </Empty>
        </section>
      )}
    </>
  );
}
