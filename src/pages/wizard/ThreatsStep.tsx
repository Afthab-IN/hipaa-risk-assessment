import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { useId } from 'react';
import { Link } from 'react-router-dom';
import {
  EVENT_BY_ID,
  SOURCE_BY_ID,
  SOURCE_TYPE_NAMES,
  THREAT_EVENTS,
  THREAT_SOURCES,
  VULNERABILITIES,
  VULN_BY_ID,
} from '../../domain/library';
import type { RiskScenario } from '../../domain/types';
import { ConfirmButton, Field, IssuePanel, newId } from '../../ui/kit';
import { Record, StepHead, errorRefs } from './common';
import type { StepProps } from './Wizard';

function ScenarioForm({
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
  const set = (patch: Partial<RiskScenario>) =>
    edit((d) => {
      const i = d.scenarios.findIndex((x) => x.id === s.id);
      if (i >= 0) d.scenarios[i] = { ...d.scenarios[i]!, ...patch };
    });
  const event = EVENT_BY_ID.get(s.threatEventId);
  const vuln = VULN_BY_ID.get(s.vulnerabilityId);
  const sources = event ? THREAT_SOURCES.filter((x) => event.sources.includes(x.id)) : THREAT_SOURCES;
  return (
    <div className="form-grid">
      <Field label="Threat event" htmlFor={`${uid}-e`} hint={event?.description}>
        <select
          id={`${uid}-e`}
          value={s.threatEventId}
          disabled={readOnly}
          aria-invalid={!event || undefined}
          onChange={(e) => {
            const ev = EVENT_BY_ID.get(e.target.value);
            set({
              threatEventId: e.target.value,
              sourceId: ev && !ev.sources.includes(s.sourceId) ? ev.sources[0]! : s.sourceId,
            });
          }}
        >
          <option value="">Choose a threat event</option>
          {THREAT_EVENTS.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Threat source" htmlFor={`${uid}-s`} hint={SOURCE_BY_ID.get(s.sourceId)?.description}>
        <select
          id={`${uid}-s`}
          value={s.sourceId}
          disabled={readOnly}
          onChange={(e) => set({ sourceId: e.target.value })}
        >
          <option value="">Choose a source</option>
          {(['adversarial', 'accidental', 'structural', 'environmental'] as const).map((type) => {
            const opts = sources.filter((x) => x.type === type);
            return opts.length ? (
              <optgroup key={type} label={SOURCE_TYPE_NAMES[type]}>
                {opts.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </optgroup>
            ) : null;
          })}
        </select>
      </Field>
      <Field
        label="Vulnerability or predisposing condition"
        htmlFor={`${uid}-v`}
        hint={vuln?.description}
        className="full"
      >
        <select
          id={`${uid}-v`}
          value={s.vulnerabilityId}
          disabled={readOnly}
          aria-invalid={!vuln || undefined}
          onChange={(e) => set({ vulnerabilityId: e.target.value })}
        >
          <option value="">Choose what the threat would exploit</option>
          <optgroup label="Vulnerabilities">
            {VULNERABILITIES.filter((v) => v.kind === 'vulnerability').map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Predisposing conditions">
            {VULNERABILITIES.filter((v) => v.kind === 'predisposing').map((v) => (
              <option key={v.id} value={v.id}>
                {v.name}
              </option>
            ))}
          </optgroup>
        </select>
      </Field>
      <fieldset className="full">
        <legend>Assets affected</legend>
        <div className="checks">
          {a.assets.map((as) => (
            <label key={as.id} className="check">
              <input
                type="checkbox"
                disabled={readOnly}
                checked={s.assetIds.includes(as.id)}
                onChange={(e) =>
                  set({
                    assetIds: e.target.checked
                      ? a.assets.map((x) => x.id).filter((id) => id === as.id || s.assetIds.includes(id))
                      : s.assetIds.filter((id) => id !== as.id),
                  })
                }
              />
              {as.name || as.id}
            </label>
          ))}
        </div>
      </fieldset>
      {!readOnly && (
        <div className="full">
          <ConfirmButton
            label={
              <>
                <TrashIcon size={16} aria-hidden /> Remove scenario
              </>
            }
            confirmLabel="Remove it and its treatment"
            onConfirm={() =>
              edit((d) => {
                d.scenarios = d.scenarios.filter((x) => x.id !== s.id);
                delete d.treatments[s.id];
              })
            }
          />
        </div>
      )}
    </div>
  );
}

export function ThreatsStep({ a, result, readOnly, edit }: StepProps) {
  const bad = errorRefs(result.issues);
  const add = () =>
    edit((d) => {
      const id = newId('RS', d.scenarios);
      d.scenarios.push({
        id,
        threatEventId: '',
        sourceId: '',
        vulnerabilityId: '',
        assetIds: [],
        controlIds: [],
        noControlNote: '',
        rating: null,
      });
      window.setTimeout(() => {
        const el = document.getElementById(`rec-${id}`) as HTMLDetailsElement | null;
        if (el) {
          el.open = true;
          el.querySelector('select')?.focus();
        }
      }, 80);
    });

  return (
    <>
      <StepHead title="Threats and vulnerabilities" cites={['NIST SP 800-30 Rev. 1, App. D to F']}>
        Each risk scenario pairs a threat event, started by a threat source, with the vulnerability or
        predisposing condition it would exploit, and the assets it would hit. Pick from the{' '}
        <Link to="/library">library</Link>, which follows the NIST SP 800-30 taxonomy.
      </StepHead>
      <IssuePanel result={result} doneText="Every scenario is a complete threat and vulnerability pair." />
      <section className="sheet" aria-labelledby="sc-h">
        <div className="sheet-h">
          <div>
            <h3 id="sc-h">Risk scenarios</h3>
            <p className="small muted">{a.scenarios.length} threat and vulnerability pairs</p>
          </div>
          {!readOnly && (
            <button type="button" className="btn btn-mint btn-sm" onClick={add}>
              <PlusIcon size={16} aria-hidden /> Add scenario
            </button>
          )}
        </div>
        <div className="records">
          {a.scenarios.length === 0 && (
            <p className="sheet-b muted">No scenarios yet. Add the first threat and vulnerability pair.</p>
          )}
          {a.scenarios.map((s) => {
            const src = SOURCE_BY_ID.get(s.sourceId);
            return (
              <Record
                key={s.id}
                id={s.id}
                hasError={bad.has(s.id)}
                title={
                  <>
                    <span className="num muted small">{s.id}</span>{' '}
                    {EVENT_BY_ID.get(s.threatEventId)?.name ?? 'New scenario'}
                  </>
                }
                sub={VULN_BY_ID.get(s.vulnerabilityId)?.name ?? 'Vulnerability not chosen'}
                meta={
                  <>
                    {src && <span className="badge">{SOURCE_TYPE_NAMES[src.type]}</span>}
                    <span className="small muted">
                      {s.assetIds.length} asset{s.assetIds.length === 1 ? '' : 's'}
                    </span>
                  </>
                }
              >
                <ScenarioForm s={s} a={a} readOnly={readOnly} edit={edit} />
              </Record>
            );
          })}
        </div>
      </section>
    </>
  );
}
