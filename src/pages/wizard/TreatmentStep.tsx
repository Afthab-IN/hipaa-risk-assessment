import { DownloadSimpleIcon, PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { useId, useMemo, useState } from 'react';
import { useStore } from '../../app/store';
import { formatDate } from '../../domain/dates';
import { EVENT_BY_ID, VULN_BY_ID } from '../../domain/library';
import { treatmentPlanCsv } from '../../domain/lifecycle';
import { LEVEL_NAMES } from '../../domain/risk';
import {
  DECISION_HELP,
  DECISION_NAMES,
  STATUS_NAMES,
  TransitionError,
  emptyTreatment,
  planSummary,
  requiringTreatment,
  suggestedDueDate,
  timing,
  transition,
  type PlanRow,
  type TreatmentTiming,
} from '../../domain/treatment';
import {
  DECISIONS,
  TREATMENT_STATUSES,
  type Level,
  type Treatment,
  type TreatmentStatus,
} from '../../domain/types';
import { Field, IssuePanel, LevelFlag, Seg, TextInput, download } from '../../ui/kit';
import { Record, StepHead, errorRefs } from './common';
import type { StepProps } from './Wizard';

export function TimingBadge({ t, tm }: { t: Treatment; tm: TreatmentTiming }) {
  if (t.decision === 'accept') return <span className="badge">Accepted</span>;
  if (tm.timing === 'done') return <span className="badge badge-ok">Done {formatDate(t.completedOn)}</span>;
  if (tm.timing === 'overdue') return <span className="badge badge-bad">{tm.daysOverdue} days overdue</span>;
  if (t.status === 'blocked') return <span className="badge badge-warn">Blocked</span>;
  if (tm.timing === 'due-soon') return <span className="badge badge-warn">Due in {tm.daysLeft} days</span>;
  if (tm.timing === 'on-track') return <span className="badge">Due {formatDate(t.dueDate)}</span>;
  return <span className="badge badge-bad">No due date</span>;
}

function TreatmentForm({
  row,
  readOnly,
  edit,
}: {
  row: PlanRow;
  readOnly: boolean;
  edit: StepProps['edit'];
}) {
  const uid = useId();
  const { today } = useStore();
  const [problem, setProblem] = useState('');
  const [blockReason, setBlockReason] = useState('');
  const [askBlock, setAskBlock] = useState(false);
  const [milestone, setMilestone] = useState('');
  const id = row.scenario.id;
  const t = row.treatment ?? emptyTreatment(id);

  const save = (next: Treatment) => edit((d) => void (d.treatments[id] = next));
  const set = (patch: Partial<Treatment>) =>
    edit((d) => {
      d.treatments[id] = { ...(d.treatments[id] ?? emptyTreatment(id)), ...patch };
    });
  const move = (to: TreatmentStatus, reason = '') => {
    try {
      save(transition(t, to, today, reason));
      setProblem('');
      setAskBlock(false);
      setBlockReason('');
    } catch (e) {
      setProblem(e instanceof TransitionError ? e.message : String(e));
    }
  };

  return (
    <div className="form-grid">
      <div className="full stack">
        <Seg
          legend="Decision"
          value={t.decision}
          disabled={readOnly}
          options={DECISIONS.map((d) => ({ value: d, label: DECISION_NAMES[d] }))}
          onChange={(v) => set({ decision: v })}
        />
        {t.decision && <p className="small muted">{DECISION_HELP[t.decision]}</p>}
        {t.decision === 'accept' && row.scored.level === 5 && (
          <p className="inline-alert">
            Cedarline policy does not allow accepting a Very high risk. Choose another decision.
          </p>
        )}
      </div>

      {t.decision === 'accept' && (
        <>
          <Field label="Why accepting this risk is reasonable" htmlFor={`${uid}-j`} className="full">
            <TextInput
              id={`${uid}-j`}
              multiline
              value={t.justification}
              disabled={readOnly}
              invalid={!t.justification.trim()}
              onCommit={(v) => set({ justification: v })}
            />
          </Field>
          <Field
            label="Accepted by"
            htmlFor={`${uid}-a`}
            hint="A leader allowed to accept risk under the tolerance statement."
          >
            <TextInput
              id={`${uid}-a`}
              value={t.approver}
              disabled={readOnly}
              invalid={!t.approver.trim()}
              onCommit={(v) => set({ approver: v })}
            />
          </Field>
        </>
      )}

      {t.decision && t.decision !== 'accept' && (
        <>
          <Field label="Planned action" htmlFor={`${uid}-p`} className="full">
            <TextInput
              id={`${uid}-p`}
              multiline
              value={t.plan}
              disabled={readOnly}
              invalid={!t.plan.trim()}
              onCommit={(v) => set({ plan: v })}
            />
          </Field>
          <Field label="Owner" htmlFor={`${uid}-o`}>
            <TextInput
              id={`${uid}-o`}
              value={t.owner}
              disabled={readOnly}
              invalid={!t.owner.trim()}
              onCommit={(v) => set({ owner: v })}
            />
          </Field>
          <div className="field">
            <label htmlFor={`${uid}-d`}>Due date</label>
            <div className="add-row">
              <TextInput
                id={`${uid}-d`}
                type="date"
                value={t.dueDate}
                disabled={readOnly}
                invalid={!t.dueDate}
                onCommit={(v) => set({ dueDate: v })}
              />
              {!readOnly && (
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => set({ dueDate: suggestedDueDate(row.scored.level, today) })}
                >
                  Suggest
                </button>
              )}
            </div>
            <span className="hint">Suggested by level: Very high 30 days, High 60, Moderate 120.</span>
          </div>
          <div className="full stack">
            <Seg
              legend="Status"
              value={askBlock ? 'blocked' : t.status}
              disabled={readOnly}
              options={TREATMENT_STATUSES.map((s) => ({ value: s, label: STATUS_NAMES[s] }))}
              onChange={(v) => (v === 'blocked' ? (setAskBlock(true), setProblem('')) : move(v))}
            />
            {t.status === 'blocked' && !askBlock && <p className="small">Blocked: {t.blockedReason}</p>}
            {askBlock && (
              <div className="field">
                <label htmlFor={`${uid}-b`}>What is blocking it?</label>
                <div className="add-row">
                  <input
                    id={`${uid}-b`}
                    type="text"
                    value={blockReason}
                    onChange={(e) => setBlockReason(e.target.value)}
                  />
                  <span className="btn-row">
                    <button
                      type="button"
                      className="btn btn-sm btn-primary"
                      onClick={() => move('blocked', blockReason)}
                    >
                      Mark blocked
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => (setAskBlock(false), setProblem(''))}
                    >
                      Cancel
                    </button>
                  </span>
                </div>
              </div>
            )}
            {problem && (
              <p className="inline-alert" role="alert">
                {problem}
              </p>
            )}
          </div>
          <fieldset className="full">
            <legend>Milestones</legend>
            <ul className="milestones">
              {t.milestones.length === 0 && (
                <li className="small muted">No milestones. Add the steps that prove progress.</li>
              )}
              {t.milestones.map((m) => (
                <li key={m.id}>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={m.done}
                      disabled={readOnly}
                      onChange={(e) =>
                        set({
                          milestones: t.milestones.map((x) =>
                            x.id === m.id ? { ...x, done: e.target.checked } : x,
                          ),
                        })
                      }
                    />
                    {m.text}
                  </label>
                  {!readOnly && (
                    <button
                      type="button"
                      className="btn btn-link"
                      aria-label={`Remove milestone ${m.text}`}
                      onClick={() => set({ milestones: t.milestones.filter((x) => x.id !== m.id) })}
                    >
                      <TrashIcon size={16} aria-hidden />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {!readOnly && (
              <form
                className="add-row mt-sm"
                onSubmit={(e) => {
                  e.preventDefault();
                  const text = milestone.trim();
                  if (!text) return;
                  const n =
                    t.milestones.reduce((mx, m) => Math.max(mx, Number(m.id.split('-m').pop()) || 0), 0) + 1;
                  set({ milestones: [...t.milestones, { id: `${id}-m${n}`, text, done: false }] });
                  setMilestone('');
                }}
              >
                <label className="visually-hidden" htmlFor={`${uid}-m`}>
                  New milestone
                </label>
                <input
                  id={`${uid}-m`}
                  type="text"
                  value={milestone}
                  onChange={(e) => setMilestone(e.target.value)}
                  placeholder="For example: policy approved"
                />
                <button type="submit" className="btn btn-sm">
                  <PlusIcon size={16} aria-hidden /> Add
                </button>
              </form>
            )}
          </fieldset>
          <Field label="Target level once done" htmlFor={`${uid}-tl`}>
            <select
              id={`${uid}-tl`}
              value={t.targetLevel ?? ''}
              disabled={readOnly}
              onChange={(e) =>
                set({ targetLevel: e.target.value ? (Number(e.target.value) as Level) : null })
              }
            >
              <option value="">Not set</option>
              {([1, 2, 3, 4, 5] as Level[]).map((l) => (
                <option key={l} value={l}>
                  {LEVEL_NAMES[l]}
                </option>
              ))}
            </select>
          </Field>
        </>
      )}
    </div>
  );
}

type Filter = 'all' | 'undecided' | 'overdue' | 'due-soon' | 'blocked' | 'accepted' | 'done';

export function TreatmentStep({ a, result, readOnly, edit }: StepProps) {
  const { today } = useStore();
  const bad = errorRefs(result.issues);
  const [filter, setFilter] = useState<Filter>('all');
  const rows = useMemo(
    () =>
      requiringTreatment(a).map((r) => ({
        ...r,
        tm: r.treatment && r.treatment.decision ? timing(r.treatment, today) : null,
      })),
    [a, today],
  );
  const plan = planSummary(a, today);
  const match = (r: (typeof rows)[number]): boolean => {
    const t = r.treatment;
    switch (filter) {
      case 'all':
        return true;
      case 'undecided':
        return !t?.decision;
      case 'overdue':
        return r.tm?.timing === 'overdue';
      case 'due-soon':
        return r.tm?.timing === 'due-soon';
      case 'blocked':
        return t?.status === 'blocked' && t.decision !== 'accept';
      case 'accepted':
        return t?.decision === 'accept';
      case 'done':
        return r.tm?.timing === 'done';
    }
  };
  const shown = rows.filter(match);
  const chips: [Filter, string][] = [
    ['all', `All ${plan.required}`],
    ['undecided', `Needs decision ${plan.required - plan.decided}`],
    ['overdue', `Overdue ${plan.overdue}`],
    ['due-soon', `Due soon ${plan.dueSoon}`],
    ['blocked', `Blocked ${plan.byStatus.blocked}`],
    ['accepted', `Accepted ${plan.byDecision.accept}`],
    ['done', `Done ${plan.byStatus.done}`],
  ];

  return (
    <>
      <StepHead title="Treatment plan" cites={['164.308(a)(1)(ii)(B)', 'NIST SP 800-66 Rev. 2, Sec. 4']}>
        Risk management means reducing risks to a reasonable and appropriate level. Every risk at or above{' '}
        {LEVEL_NAMES[a.threshold]} needs a decision. Mitigation needs a plan, an owner and a date; acceptance
        needs a reason and a leader who accepts it.
      </StepHead>
      <IssuePanel
        result={result}
        doneText="Every risk above the threshold has a complete treatment decision."
      />
      <section className="sheet" aria-labelledby="tp-h">
        <div className="sheet-h">
          <div>
            <h3 id="tp-h">Risks needing treatment</h3>
            <p className="small muted">
              {plan.decided} of {plan.required} decided. {plan.carried} carried over from last year.
            </p>
          </div>
          <button
            type="button"
            className="btn btn-sm"
            onClick={() => download(`${a.id}-treatment-plan.csv`, treatmentPlanCsv(a, today))}
          >
            <DownloadSimpleIcon size={16} aria-hidden /> Treatment plan CSV
          </button>
        </div>
        <div className="sheet-b">
          <div className="filters" role="group" aria-label="Filter treatment items">
            {chips.map(([v, l]) => (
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
          {rows.length === 0 && (
            <p className="sheet-b muted">
              No risk is at or above the threshold, so there is nothing to treat.
            </p>
          )}
          {rows.length > 0 && shown.length === 0 && (
            <p className="sheet-b muted">Nothing matches this filter.</p>
          )}
          {shown.map((r) => {
            const t = r.treatment;
            return (
              <Record
                key={r.scenario.id}
                id={r.scenario.id}
                hasError={bad.has(r.scenario.id)}
                title={
                  <>
                    <span className="num muted small">{r.scenario.id}</span>{' '}
                    {EVENT_BY_ID.get(r.scenario.threatEventId)?.name}
                  </>
                }
                sub={
                  <>
                    {VULN_BY_ID.get(r.scenario.vulnerabilityId)?.name}
                    {t?.decision && t.decision !== 'accept' && `. Owner ${t.owner || 'not set'}`}
                    {t?.carriedFrom && `. Carried from ${t.carriedFrom}`}
                  </>
                }
                meta={
                  <>
                    <LevelFlag level={r.scored.level} />
                    {t?.decision ? (
                      <>
                        <span className="badge badge-navy">{DECISION_NAMES[t.decision]}</span>
                        {r.tm && <TimingBadge t={t} tm={r.tm} />}
                      </>
                    ) : (
                      <span className="badge badge-bad">Needs decision</span>
                    )}
                  </>
                }
              >
                <TreatmentForm row={r} readOnly={readOnly} edit={edit} />
              </Record>
            );
          })}
        </div>
      </section>
    </>
  );
}
