import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { useId } from 'react';
import { LOCATIONS } from '../../domain/library';
import { EPHI_USES, type DataFlow, type Hosting, type ScopedSystem } from '../../domain/types';
import { ConfirmButton, Field, IssuePanel, Seg, TextInput, newId } from '../../ui/kit';
import { Record, StepHead, errorRefs } from './common';
import type { StepProps } from './Wizard';

const HOSTING: { value: Hosting; label: string }[] = [
  { value: 'on-premises', label: 'On premises' },
  { value: 'cloud', label: 'Cloud' },
  { value: 'vendor-hosted', label: 'Vendor hosted' },
  { value: 'hybrid', label: 'Hybrid' },
];

function SystemForm({ s, readOnly, edit }: { s: ScopedSystem; readOnly: boolean; edit: StepProps['edit'] }) {
  const uid = useId();
  const set = (patch: Partial<ScopedSystem>) =>
    edit((d) => {
      const i = d.scope.systems.findIndex((x) => x.id === s.id);
      if (i >= 0) d.scope.systems[i] = { ...d.scope.systems[i]!, ...patch };
    });
  return (
    <div className="form-grid">
      <Field label="System name" htmlFor={`${uid}-n`}>
        <TextInput
          id={`${uid}-n`}
          value={s.name}
          onCommit={(v) => set({ name: v })}
          disabled={readOnly}
          invalid={!s.name.trim()}
        />
      </Field>
      <Field label="Owner" htmlFor={`${uid}-o`}>
        <TextInput
          id={`${uid}-o`}
          value={s.owner}
          onCommit={(v) => set({ owner: v })}
          disabled={readOnly}
          invalid={!s.owner.trim()}
        />
      </Field>
      <Field label="What it is used for" htmlFor={`${uid}-p`} className="full">
        <TextInput
          id={`${uid}-p`}
          value={s.purpose}
          onCommit={(v) => set({ purpose: v })}
          disabled={readOnly}
        />
      </Field>
      <fieldset className="full">
        <legend>What it does with ePHI</legend>
        <div className="checks">
          {EPHI_USES.map((u) => (
            <label key={u} className="check">
              <input
                type="checkbox"
                checked={s.ephi.includes(u)}
                disabled={readOnly}
                onChange={(e) =>
                  set({
                    ephi: e.target.checked
                      ? EPHI_USES.filter((x) => x === u || s.ephi.includes(x))
                      : s.ephi.filter((x) => x !== u),
                  })
                }
              />
              {u[0]!.toUpperCase() + u.slice(1)}
            </label>
          ))}
        </div>
      </fieldset>
      <Field label="Hosting" htmlFor={`${uid}-h`}>
        <select
          id={`${uid}-h`}
          value={s.hosting}
          disabled={readOnly}
          onChange={(e) => set({ hosting: e.target.value as Hosting })}
        >
          {HOSTING.map((h) => (
            <option key={h.value} value={h.value}>
              {h.label}
            </option>
          ))}
        </select>
      </Field>
      <Field
        label="Vendor or business associate"
        htmlFor={`${uid}-v`}
        hint="Leave empty for systems Cedarline runs itself."
      >
        <TextInput
          id={`${uid}-v`}
          value={s.vendor}
          onCommit={(v) => set({ vendor: v })}
          disabled={readOnly}
        />
      </Field>
      {!readOnly && (
        <div className="full">
          <ConfirmButton
            label={
              <>
                <TrashIcon size={16} aria-hidden /> Remove system
              </>
            }
            confirmLabel="Remove this system"
            onConfirm={() =>
              edit((d) => void (d.scope.systems = d.scope.systems.filter((x) => x.id !== s.id)))
            }
          />
        </div>
      )}
    </div>
  );
}

function FlowForm({ f, readOnly, edit }: { f: DataFlow; readOnly: boolean; edit: StepProps['edit'] }) {
  const uid = useId();
  const set = (patch: Partial<DataFlow>) =>
    edit((d) => {
      const i = d.scope.flows.findIndex((x) => x.id === f.id);
      if (i >= 0) d.scope.flows[i] = { ...d.scope.flows[i]!, ...patch };
    });
  return (
    <div className="form-grid">
      <Field label="From" htmlFor={`${uid}-f`}>
        <TextInput
          id={`${uid}-f`}
          value={f.from}
          onCommit={(v) => set({ from: v })}
          disabled={readOnly}
          invalid={!f.from.trim()}
        />
      </Field>
      <Field label="To" htmlFor={`${uid}-t`}>
        <TextInput
          id={`${uid}-t`}
          value={f.to}
          onCommit={(v) => set({ to: v })}
          disabled={readOnly}
          invalid={!f.to.trim()}
        />
      </Field>
      <Field label="ePHI that moves" htmlFor={`${uid}-d`}>
        <TextInput
          id={`${uid}-d`}
          value={f.data}
          onCommit={(v) => set({ data: v })}
          disabled={readOnly}
          invalid={!f.data.trim()}
        />
      </Field>
      <Field label="Channel" htmlFor={`${uid}-c`} hint="For example SFTP, HTTPS API, e-fax, email.">
        <TextInput
          id={`${uid}-c`}
          value={f.channel}
          onCommit={(v) => set({ channel: v })}
          disabled={readOnly}
          invalid={!f.channel.trim()}
        />
      </Field>
      <Seg
        legend="Encrypted in transit"
        value={f.encrypted}
        disabled={readOnly}
        options={[
          { value: 'yes', label: 'Yes' },
          { value: 'no', label: 'No' },
          { value: 'unknown', label: 'Not checked' },
        ]}
        onChange={(v) => set({ encrypted: v })}
      />
      <Seg
        legend="BAA with the receiving party"
        value={f.baa}
        disabled={readOnly}
        options={[
          { value: 'yes', label: 'Yes' },
          { value: 'no', label: 'No' },
          { value: 'n/a', label: 'Internal or not a BA' },
        ]}
        onChange={(v) => set({ baa: v })}
      />
      {!readOnly && (
        <div className="full">
          <ConfirmButton
            label={
              <>
                <TrashIcon size={16} aria-hidden /> Remove flow
              </>
            }
            confirmLabel="Remove this flow"
            onConfirm={() => edit((d) => void (d.scope.flows = d.scope.flows.filter((x) => x.id !== f.id)))}
          />
        </div>
      )}
    </div>
  );
}

export function ScopeStep({ a, result, readOnly, edit }: StepProps) {
  const s = a.scope;
  const bad = errorRefs(result.issues);
  const flowFlag = (f: DataFlow) =>
    f.encrypted === 'no' ? (
      <span className="badge badge-warn">Not encrypted</span>
    ) : f.encrypted === 'unknown' ? (
      <span className="badge badge-bad">Not checked</span>
    ) : (
      <span className="badge badge-ok">Encrypted</span>
    );

  const addSystem = () =>
    edit((d) => {
      const id = newId(
        'SYS',
        d.scope.systems.filter((x) => /^SYS-\d+$/.test(x.id)),
      );
      d.scope.systems.push({ id, name: '', purpose: '', ephi: [], hosting: 'cloud', owner: '', vendor: '' });
      window.setTimeout(() => {
        const el = document.getElementById(`rec-${id}`) as HTMLDetailsElement | null;
        if (el) {
          el.open = true;
          el.querySelector('input')?.focus();
        }
      }, 80);
    });
  const addFlow = () =>
    edit((d) => {
      const id = newId('F', d.scope.flows);
      d.scope.flows.push({ id, from: '', to: '', data: '', channel: '', encrypted: 'unknown', baa: 'n/a' });
      window.setTimeout(() => {
        const el = document.getElementById(`rec-${id}`) as HTMLDetailsElement | null;
        if (el) {
          el.open = true;
          el.querySelector('input')?.focus();
        }
      }, 80);
    });

  return (
    <>
      <StepHead title="Scope" cites={['164.308(a)(1)(ii)(A)', 'NIST SP 800-66 Rev. 2, Sec. 3']}>
        The risk analysis must cover all ePHI the organization creates, receives, maintains or transmits,
        wherever it lives. Name the people accountable, the locations, every system that touches ePHI and how
        ePHI moves between them.
      </StepHead>
      <IssuePanel result={result} doneText="Scope is complete." />

      <section className="sheet" aria-labelledby="det-h">
        <div className="sheet-h">
          <h3 id="det-h">Assessment details</h3>
        </div>
        <div className="sheet-b form-grid">
          <Field label="Organization" htmlFor="sc-org">
            <TextInput
              id="sc-org"
              value={s.organization}
              disabled={readOnly}
              onCommit={(v) => edit((d) => void (d.scope.organization = v))}
            />
          </Field>
          <div className="form-grid">
            <Field label="Period start" htmlFor="sc-start">
              <TextInput
                id="sc-start"
                type="date"
                value={s.periodStart}
                disabled={readOnly}
                onCommit={(v) => edit((d) => void (d.scope.periodStart = v))}
              />
            </Field>
            <Field label="Period end" htmlFor="sc-end">
              <TextInput
                id="sc-end"
                type="date"
                value={s.periodEnd}
                disabled={readOnly}
                onCommit={(v) => edit((d) => void (d.scope.periodEnd = v))}
              />
            </Field>
          </div>
          <Field label="Assessor" htmlFor="sc-assessor" hint="The person who leads the assessment.">
            <TextInput
              id="sc-assessor"
              value={s.assessor}
              disabled={readOnly}
              invalid={!s.assessor.trim()}
              onCommit={(v) => edit((d) => void (d.scope.assessor = v))}
            />
          </Field>
          <Field
            label="Security official"
            htmlFor="sc-so"
            hint="Assigned security responsibility, 164.308(a)(2)."
          >
            <TextInput
              id="sc-so"
              value={s.securityOfficer}
              disabled={readOnly}
              invalid={!s.securityOfficer.trim()}
              onCommit={(v) => edit((d) => void (d.scope.securityOfficer = v))}
            />
          </Field>
          <Field
            label="Scope notes"
            htmlFor="sc-notes"
            className="full"
            hint="What changed since last year, and anything deliberately left out."
          >
            <TextInput
              id="sc-notes"
              multiline
              value={s.notes}
              disabled={readOnly}
              onCommit={(v) => edit((d) => void (d.scope.notes = v))}
            />
          </Field>
        </div>
      </section>

      <section className="sheet" aria-labelledby="loc-h">
        <div className="sheet-h">
          <h3 id="loc-h">Locations in scope</h3>
          <span className="small muted">
            {s.locations.length} of {LOCATIONS.length}
          </span>
        </div>
        <div className="sheet-b">
          <fieldset>
            <legend className="visually-hidden">Locations in scope</legend>
            <div className="checks">
              {LOCATIONS.map((l) => (
                <label key={l.code} className="check">
                  <input
                    type="checkbox"
                    disabled={readOnly}
                    checked={s.locations.includes(l.code)}
                    onChange={(e) =>
                      edit((d) => {
                        d.scope.locations = e.target.checked
                          ? LOCATIONS.map((x) => x.code).filter(
                              (c) => c === l.code || d.scope.locations.includes(c),
                            )
                          : d.scope.locations.filter((c) => c !== l.code);
                      })
                    }
                  />
                  {l.name} <span className="muted small">{l.state}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </div>
      </section>

      <section className="sheet" aria-labelledby="sys-h">
        <div className="sheet-h">
          <h3 id="sys-h">Systems with ePHI</h3>
          {!readOnly && (
            <button type="button" className="btn btn-mint btn-sm" onClick={addSystem}>
              <PlusIcon size={16} aria-hidden /> Add system
            </button>
          )}
        </div>
        <div className="records">
          {s.systems.length === 0 && (
            <p className="sheet-b muted">
              No systems yet. Add the EHR, email, billing and anything else that holds patient data.
            </p>
          )}
          {s.systems.map((sys) => (
            <Record
              key={sys.id}
              id={sys.id}
              hasError={bad.has(sys.id)}
              title={sys.name || 'New system'}
              sub={
                sys.vendor
                  ? `${sys.vendor}. Owner ${sys.owner || 'not set'}`
                  : `Owner ${sys.owner || 'not set'}`
              }
              meta={<span className="small muted">{sys.ephi.join(', ') || 'ePHI use not set'}</span>}
            >
              <SystemForm s={sys} readOnly={readOnly} edit={edit} />
            </Record>
          ))}
        </div>
      </section>

      <section className="sheet" aria-labelledby="flow-h">
        <div className="sheet-h">
          <h3 id="flow-h">ePHI data flows</h3>
          {!readOnly && (
            <button type="button" className="btn btn-mint btn-sm" onClick={addFlow}>
              <PlusIcon size={16} aria-hidden /> Add flow
            </button>
          )}
        </div>
        <div className="records">
          {s.flows.length === 0 && <p className="sheet-b muted">No data flows yet.</p>}
          {s.flows.map((f) => (
            <Record
              key={f.id}
              id={f.id}
              hasError={bad.has(f.id)}
              title={f.from && f.to ? `${f.from} to ${f.to}` : 'New data flow'}
              sub={[f.data, f.channel].filter(Boolean).join(', ')}
              meta={flowFlag(f)}
            >
              <FlowForm f={f} readOnly={readOnly} edit={edit} />
            </Record>
          ))}
        </div>
      </section>
    </>
  );
}
