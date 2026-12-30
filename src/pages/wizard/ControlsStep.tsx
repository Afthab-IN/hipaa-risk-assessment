import { XIcon } from '@phosphor-icons/react';
import { useId, useMemo, useState } from 'react';
import { CONTROLS, CONTROL_BY_ID, EVENT_BY_ID, SPEC_BY_ID, VULN_BY_ID } from '../../domain/library';
import {
  CONTROL_STATUSES,
  type ControlDef,
  type ControlState,
  type ControlStatus,
  type SafeguardType,
} from '../../domain/types';
import { specCoverage } from '../../domain/validation';
import { Field, IssuePanel, Seg, TextInput } from '../../ui/kit';
import { Record, StepHead, errorRefs } from './common';
import type { StepProps } from './Wizard';

export const STATUS_LABEL: Record<ControlStatus, string> = {
  implemented: 'Implemented',
  partial: 'Partial',
  planned: 'Planned',
  'not-implemented': 'Not implemented',
  'not-applicable': 'Not applicable',
};

export function statusBadge(status: ControlStatus | null) {
  if (!status) return <span className="badge badge-bad">No status</span>;
  const cls =
    status === 'implemented'
      ? 'badge-ok'
      : status === 'partial' || status === 'planned'
        ? 'badge-warn'
        : status === 'not-implemented'
          ? 'badge-bad'
          : '';
  return <span className={`badge ${cls}`}>{STATUS_LABEL[status]}</span>;
}

function ControlForm({
  def,
  st,
  readOnly,
  edit,
}: {
  def: ControlDef;
  st: ControlState;
  readOnly: boolean;
  edit: StepProps['edit'];
}) {
  const uid = useId();
  const set = (patch: Partial<ControlState>) =>
    edit((d) => {
      d.controls[def.id] = { ...(d.controls[def.id] ?? { status: null, evidence: '', owner: '' }), ...patch };
    });
  const needsEvidence = (st.status === 'implemented' || st.status === 'partial') && !st.evidence.trim();
  return (
    <div className="form-grid">
      <p className="full small muted">
        {def.description} Maps to {def.specs.map((s) => SPEC_BY_ID.get(s)?.cite).join(', ')}.
      </p>
      <div className="full">
        <Seg
          legend="Current status"
          value={st.status}
          disabled={readOnly}
          options={CONTROL_STATUSES.map((s) => ({ value: s, label: STATUS_LABEL[s] }))}
          onChange={(v) => set({ status: v })}
        />
      </div>
      <Field
        label="Evidence"
        htmlFor={`${uid}-e`}
        hint="Policy, report or screenshot that shows the control works."
        className="full"
      >
        <TextInput
          id={`${uid}-e`}
          multiline
          value={st.evidence}
          disabled={readOnly}
          invalid={needsEvidence}
          onCommit={(v) => set({ evidence: v })}
        />
      </Field>
      <Field label="Control owner" htmlFor={`${uid}-o`}>
        <TextInput id={`${uid}-o`} value={st.owner} disabled={readOnly} onCommit={(v) => set({ owner: v })} />
      </Field>
    </div>
  );
}

const SAFEGUARDS: { value: SafeguardType | 'all' | 'attention'; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'administrative', label: 'Administrative' },
  { value: 'physical', label: 'Physical' },
  { value: 'technical', label: 'Technical' },
  { value: 'attention', label: 'Needs attention' },
];

export function ControlsStep({ a, result, readOnly, edit }: StepProps) {
  const bad = errorRefs(result.issues);
  const [filter, setFilter] = useState<(typeof SAFEGUARDS)[number]['value']>('all');
  const coverage = useMemo(() => specCoverage(a), [a]);
  const shown = CONTROLS.filter((c) =>
    filter === 'all' ? true : filter === 'attention' ? bad.has(c.id) : c.safeguard === filter,
  );
  const counts = CONTROL_STATUSES.map(
    (s) => [s, CONTROLS.filter((c) => a.controls[c.id]?.status === s).length] as const,
  );

  return (
    <>
      <StepHead title="Current controls" cites={['164.308', '164.310', '164.312', '164.306(d)(3)']}>
        Record which safeguards are in place today and the evidence for each, link them to the risk scenarios
        they reduce, and document a decision for every addressable specification that is not fully
        implemented.
      </StepHead>
      <IssuePanel
        result={result}
        doneText="Controls are recorded, linked and every addressable gap is documented."
      />

      <section className="sheet" aria-labelledby="ctl-h">
        <div className="sheet-h">
          <div>
            <h3 id="ctl-h">Control register</h3>
            <p className="small muted">
              {counts
                .filter(([, n]) => n)
                .map(([s, n]) => `${n} ${STATUS_LABEL[s].toLowerCase()}`)
                .join(', ')}
            </p>
          </div>
          <div className="filters" role="group" aria-label="Filter controls">
            {SAFEGUARDS.map((f) => (
              <button
                key={f.value}
                type="button"
                className="chip"
                aria-pressed={filter === f.value}
                onClick={() => setFilter(f.value)}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        <div className="records">
          {shown.length === 0 && <p className="sheet-b muted">Nothing needs attention here.</p>}
          {shown.map((def) => {
            const st = a.controls[def.id] ?? { status: null, evidence: '', owner: '' };
            return (
              <Record
                key={def.id}
                id={def.id}
                hasError={bad.has(def.id)}
                title={def.name}
                sub={st.evidence || def.description}
                meta={statusBadge(st.status)}
              >
                <ControlForm def={def} st={st} readOnly={readOnly} edit={edit} />
              </Record>
            );
          })}
        </div>
      </section>

      <section className="sheet" aria-labelledby="link-h">
        <div className="sheet-h">
          <div>
            <h3 id="link-h">Controls on each scenario</h3>
            <p className="small muted">
              The ratings in the next step assume these controls, as they work today.
            </p>
          </div>
        </div>
        <div className="records">
          {a.scenarios.map((s) => (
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
                <span className="small muted">
                  {s.controlIds.length
                    ? `${s.controlIds.length} control${s.controlIds.length === 1 ? '' : 's'}`
                    : s.noControlNote
                      ? 'None apply'
                      : 'Not linked'}
                </span>
              }
            >
              <div className="stack pt">
                <ul className="btn-row unstyled" aria-label="Linked controls">
                  {s.controlIds.map((cid) => (
                    <li key={cid} className="badge">
                      {CONTROL_BY_ID.get(cid)?.name ?? cid} {statusBadge(a.controls[cid]?.status ?? null)}
                      {!readOnly && (
                        <button
                          type="button"
                          className="btn btn-link"
                          aria-label={`Unlink ${CONTROL_BY_ID.get(cid)?.name}`}
                          onClick={() =>
                            edit((d) => {
                              const x = d.scenarios.find((y) => y.id === s.id)!;
                              x.controlIds = x.controlIds.filter((c) => c !== cid);
                            })
                          }
                        >
                          <XIcon size={14} aria-hidden />
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
                {!readOnly && (
                  <Field label="Link a control" htmlFor={`link-${s.id}`}>
                    <select
                      id={`link-${s.id}`}
                      value=""
                      onChange={(e) => {
                        const cid = e.target.value;
                        if (!cid) return;
                        edit((d) => {
                          const x = d.scenarios.find((y) => y.id === s.id)!;
                          if (!x.controlIds.includes(cid)) x.controlIds.push(cid);
                        });
                      }}
                    >
                      <option value="">Choose a control to link</option>
                      {CONTROLS.filter((c) => !s.controlIds.includes(c.id)).map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </Field>
                )}
                {s.controlIds.length === 0 && (
                  <Field label="Why no current control applies" htmlFor={`none-${s.id}`}>
                    <TextInput
                      id={`none-${s.id}`}
                      value={s.noControlNote}
                      disabled={readOnly}
                      invalid={!s.noControlNote.trim()}
                      onCommit={(v) =>
                        edit((d) => {
                          d.scenarios.find((y) => y.id === s.id)!.noControlNote = v;
                        })
                      }
                    />
                  </Field>
                )}
              </div>
            </Record>
          ))}
        </div>
      </section>

      <section className="sheet" aria-labelledby="cov-h">
        <div className="sheet-h">
          <div>
            <h3 id="cov-h">Security Rule coverage</h3>
            <p className="small muted">
              {coverage.filter((c) => c.state === 'covered').length} of {coverage.length} specifications have
              an implemented control. Addressable does not mean optional: each gap needs a documented
              decision.
            </p>
          </div>
        </div>
        <div className="tbl-wrap">
          <table className="tbl tbl-stack">
            <thead>
              <tr>
                <th>Citation</th>
                <th>Standard or specification</th>
                <th>Type</th>
                <th>Status</th>
                <th>Documented decision</th>
              </tr>
            </thead>
            <tbody>
              {coverage.map((cv) => {
                const spec = SPEC_BY_ID.get(cv.specId)!;
                const needsNote = cv.state !== 'covered' && spec.kind === 'addressable';
                return (
                  <tr key={spec.id} id={`rec-${spec.id}`}>
                    <td className="id">{spec.cite}</td>
                    <td>
                      {spec.name}
                      <span className="sub">
                        {cv.controls.map((c) => CONTROL_BY_ID.get(c)?.name).join('; ')}
                      </span>
                    </td>
                    <td>{spec.kind[0]!.toUpperCase() + spec.kind.slice(1)}</td>
                    <td>
                      <span
                        className={`badge ${cv.state === 'covered' ? 'badge-ok' : cv.state === 'partial' ? 'badge-warn' : 'badge-bad'}`}
                      >
                        {cv.state === 'covered' ? 'Implemented' : cv.state === 'partial' ? 'Partial' : 'Gap'}
                      </span>
                    </td>
                    <td className="min-260">
                      {needsNote ? (
                        <TextInput
                          multiline
                          rows={2}
                          aria-label={`Documented decision for ${spec.cite} ${spec.name}`}
                          value={a.addressable[spec.id] ?? ''}
                          disabled={readOnly}
                          invalid={!(a.addressable[spec.id] ?? '').trim()}
                          onCommit={(v) => edit((d) => void (d.addressable[spec.id] = v))}
                        />
                      ) : cv.state !== 'covered' ? (
                        <span className="small muted">Goes in the treatment plan</span>
                      ) : (
                        <span className="small muted">Not needed</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
