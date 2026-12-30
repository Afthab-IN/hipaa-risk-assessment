import { useId, useState } from 'react';
import { EVENT_BY_ID, SOURCE_BY_ID, VULN_BY_ID } from '../../domain/library';
import {
  LEVEL_NAMES,
  METHODS,
  matrixGrid,
  overallImpact,
  overallLikelihood,
  scoreScenario,
} from '../../domain/risk';
import { LEVELS, type ImpactRating, type Level, type Rating, type RiskScenario } from '../../domain/types';
import { Matrix } from '../../ui/charts';
import { Field, IssuePanel, LevelFlag, Seg, TextInput } from '../../ui/kit';
import { Record, StepHead, errorRefs } from './common';
import type { StepProps } from './Wizard';

const LEVEL_OPTS = LEVELS.map((l) => ({ value: l, label: LEVEL_NAMES[l] }));
const IMPACT_OPTS: { value: Level | 0; label: string }[] = [
  { value: 0, label: 'Not affected' },
  ...LEVEL_OPTS,
];

function RatingForm({
  s,
  a,
  readOnly,
  edit,
}: {
  s: RiskScenario;
  a: StepProps['a'];
  readOnly: boolean;
  edit: StepProps['edit'];
}) {
  const uid = useId();
  const r: Rating = s.rating ?? { initiation: 3, adverse: 3, impact: { c: 0, i: 0, a: 0 }, rationale: '' };
  const set = (patch: Partial<Rating>) =>
    edit((d) => {
      const x = d.scenarios.find((y) => y.id === s.id);
      if (x) x.rating = { ...r, ...(x.rating ?? {}), ...patch };
    });
  const setImpact = (k: keyof ImpactRating, v: Level | 0) =>
    set({ impact: { ...(s.rating?.impact ?? r.impact), [k]: v } });
  const scored = scoreScenario(a.method, s);
  const adversarial = SOURCE_BY_ID.get(s.sourceId)?.type === 'adversarial';
  const L = s.rating ? overallLikelihood(s.rating.initiation, s.rating.adverse) : null;
  const I = s.rating ? overallImpact(s.rating.impact) : null;

  return (
    <div className="rating">
      <div className="stack">
        <Seg
          legend={
            adversarial ? 'Likelihood the threat event is initiated' : 'Likelihood the threat event occurs'
          }
          value={s.rating ? s.rating.initiation : null}
          options={LEVEL_OPTS}
          disabled={readOnly}
          onChange={(v) => set({ initiation: v })}
        />
        <Seg
          legend="Likelihood it causes harm, given current controls"
          value={s.rating ? s.rating.adverse : null}
          options={LEVEL_OPTS}
          disabled={readOnly}
          onChange={(v) => set({ adverse: v })}
        />
        <fieldset>
          <legend>Impact on ePHI</legend>
          <div className="cia">
            {(
              [
                ['c', 'Confidentiality'],
                ['i', 'Integrity'],
                ['a', 'Availability'],
              ] as const
            ).map(([k, label]) => (
              <div key={k} className="mrow">
                <span className="small">{label}</span>
                <Seg
                  legend={`${label} impact`}
                  hideLegend
                  value={s.rating ? s.rating.impact[k] : null}
                  options={IMPACT_OPTS}
                  disabled={readOnly}
                  onChange={(v) => setImpact(k, v)}
                />
              </div>
            ))}
          </div>
        </fieldset>
        <Field
          label="Rationale"
          htmlFor={`${uid}-r`}
          hint={
            scored && scored.level >= 4
              ? 'Required for High and Very high risks.'
              : 'What evidence supports these ratings?'
          }
        >
          <TextInput
            id={`${uid}-r`}
            multiline
            value={s.rating?.rationale ?? ''}
            disabled={readOnly || !s.rating}
            invalid={!!scored && scored.level >= 4 && !s.rating?.rationale.trim()}
            onCommit={(v) => set({ rationale: v })}
          />
        </Field>
      </div>
      <div className="rating-result" aria-live="polite">
        <div className="btn-row between">
          <strong>Level of risk</strong>
          <LevelFlag level={scored?.level} />
        </div>
        <dl className="derive">
          <dt>Overall likelihood</dt>
          <dd>{L ? `${LEVEL_NAMES[L]} (Table G-5)` : 'Rate both likelihoods'}</dd>
          <dt>Impact</dt>
          <dd>{I ? `${LEVEL_NAMES[I]} (highest of C, I, A)` : 'Rate at least one of C, I, A'}</dd>
          <dt>Score</dt>
          <dd className="num">
            {scored ? `${scored.likelihood} x ${scored.impact} = ${scored.score}` : 'n/a'}
          </dd>
          <dt>Method</dt>
          <dd>{METHODS[a.method].short}</dd>
        </dl>
        <Matrix
          levels={matrixGrid(a.method)}
          highlight={scored ? [scored.likelihood, scored.impact] : null}
          caption={`Risk matrix, ${METHODS[a.method].short}`}
        />
      </div>
    </div>
  );
}

type Filter = 'all' | 'unrated' | 'high';

export function RatingStep({ a, result, readOnly, edit }: StepProps) {
  const bad = errorRefs(result.issues);
  const [filter, setFilter] = useState<Filter>('all');
  const rows = a.scenarios.map((s) => ({ s, scored: scoreScenario(a.method, s) }));
  const shown = rows.filter(({ scored }) =>
    filter === 'all' ? true : filter === 'unrated' ? !scored : !!scored && scored.level >= 4,
  );
  const rated = rows.filter((r) => r.scored).length;

  return (
    <>
      <StepHead title="Likelihood and impact" cites={['NIST SP 800-30 Rev. 1, App. G to I']}>
        For each scenario, rate how likely the threat event is to start, how likely it is to cause harm with
        today&apos;s controls, and the harm to confidentiality, integrity and availability of ePHI. Overall
        likelihood and the level of risk are worked out for you, and you can see exactly how.
      </StepHead>
      <IssuePanel result={result} doneText="Every scenario is rated." />
      <section className="sheet" aria-labelledby="rt-h">
        <div className="sheet-h">
          <div>
            <h3 id="rt-h">Ratings</h3>
            <p className="small muted">
              {rated} of {a.scenarios.length} rated
            </p>
          </div>
          <div className="filters" role="group" aria-label="Filter scenarios">
            {(
              [
                ['all', 'All'],
                ['unrated', 'Not rated'],
                ['high', 'High and above'],
              ] as const
            ).map(([v, l]) => (
              <button
                key={v}
                type="button"
                className="chip"
                aria-pressed={filter === v}
                onClick={() => setFilter(v)}
              >
                {l}
              </button>
            ))}
          </div>
        </div>
        <div className="records">
          {shown.length === 0 && <p className="sheet-b muted">No scenarios match this filter.</p>}
          {shown.map(({ s, scored }) => (
            <Record
              key={s.id}
              id={s.id}
              hasError={bad.has(s.id)}
              title={
                <>
                  <span className="num muted small">{s.id}</span>{' '}
                  {EVENT_BY_ID.get(s.threatEventId)?.name ?? 'Unnamed scenario'}
                </>
              }
              sub={VULN_BY_ID.get(s.vulnerabilityId)?.name}
              meta={
                <>
                  {scored && <span className="num small muted">{scored.score}</span>}
                  <LevelFlag level={scored?.level} />
                </>
              }
            >
              <RatingForm s={s} a={a} readOnly={readOnly} edit={edit} />
            </Record>
          ))}
        </div>
      </section>
    </>
  );
}
