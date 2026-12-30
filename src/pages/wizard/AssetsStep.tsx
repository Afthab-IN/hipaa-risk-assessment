import { PlusIcon, TrashIcon } from '@phosphor-icons/react';
import { useId, useState } from 'react';
import { LOCATIONS } from '../../domain/library';
import type { Asset, AssetType, Criticality } from '../../domain/types';
import { ConfirmButton, Field, IssuePanel, Seg, TextInput, newId } from '../../ui/kit';
import { Record, StepHead, errorRefs } from './common';
import type { StepProps } from './Wizard';

export const ASSET_TYPES: { value: AssetType; label: string }[] = [
  { value: 'application', label: 'Application' },
  { value: 'cloud-service', label: 'Cloud service' },
  { value: 'server', label: 'Server' },
  { value: 'endpoint', label: 'Endpoint' },
  { value: 'mobile', label: 'Mobile device' },
  { value: 'network', label: 'Network' },
  { value: 'medical-device', label: 'Medical device' },
  { value: 'backup', label: 'Backup' },
  { value: 'paper', label: 'Paper records' },
];
const TYPE_NAME = Object.fromEntries(ASSET_TYPES.map((t) => [t.value, t.label])) as Record<AssetType, string>;

const CRIT: { value: Criticality; label: string }[] = [
  { value: 'low', label: 'Low' },
  { value: 'moderate', label: 'Moderate' },
  { value: 'high', label: 'High' },
];

function AssetForm({
  asset,
  a,
  readOnly,
  edit,
}: {
  asset: Asset;
  a: StepProps['a'];
  readOnly: boolean;
  edit: StepProps['edit'];
}) {
  const uid = useId();
  const set = (patch: Partial<Asset>) =>
    edit((d) => {
      const i = d.assets.findIndex((x) => x.id === asset.id);
      if (i >= 0) d.assets[i] = { ...d.assets[i]!, ...patch };
    });
  const used = a.scenarios.filter((s) => s.assetIds.includes(asset.id)).length;
  return (
    <div className="form-grid">
      <Field label="Asset name" htmlFor={`${uid}-n`}>
        <TextInput
          id={`${uid}-n`}
          value={asset.name}
          disabled={readOnly}
          invalid={!asset.name.trim()}
          onCommit={(v) => set({ name: v })}
        />
      </Field>
      <Field label="Owner" htmlFor={`${uid}-o`}>
        <TextInput
          id={`${uid}-o`}
          value={asset.owner}
          disabled={readOnly}
          invalid={!asset.owner.trim()}
          onCommit={(v) => set({ owner: v })}
        />
      </Field>
      <Field label="Type" htmlFor={`${uid}-t`}>
        <select
          id={`${uid}-t`}
          value={asset.type}
          disabled={readOnly}
          onChange={(e) => set({ type: e.target.value as AssetType })}
        >
          {ASSET_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Part of system" htmlFor={`${uid}-s`}>
        <select
          id={`${uid}-s`}
          value={asset.systemId}
          disabled={readOnly}
          onChange={(e) => set({ systemId: e.target.value })}
        >
          <option value="">Supporting infrastructure (no single system)</option>
          {a.scope.systems.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name || s.id}
            </option>
          ))}
        </select>
      </Field>
      <fieldset className="full">
        <legend>Where it is used</legend>
        <div className="checks">
          {LOCATIONS.map((l) => (
            <label key={l.code} className="check">
              <input
                type="checkbox"
                disabled={readOnly}
                checked={asset.locations.includes(l.code)}
                onChange={(e) =>
                  set({
                    locations: e.target.checked
                      ? LOCATIONS.map((x) => x.code).filter(
                          (c) => c === l.code || asset.locations.includes(c),
                        )
                      : asset.locations.filter((c) => c !== l.code),
                  })
                }
              />
              {l.name}
            </label>
          ))}
        </div>
      </fieldset>
      <label className="check">
        <input
          type="checkbox"
          disabled={readOnly}
          checked={asset.handlesEphi}
          onChange={(e) =>
            set({ handlesEphi: e.target.checked, records: e.target.checked ? asset.records : 0 })
          }
        />
        Stores, processes or transmits ePHI
      </label>
      <Field label="Patient records held or reachable (estimate)" htmlFor={`${uid}-r`}>
        <TextInput
          id={`${uid}-r`}
          type="number"
          min={0}
          value={String(asset.records)}
          disabled={readOnly || !asset.handlesEphi}
          onCommit={(v) => set({ records: Math.max(0, Math.round(Number(v) || 0)) })}
        />
      </Field>
      <Seg
        legend="Criticality"
        value={asset.criticality}
        options={CRIT}
        disabled={readOnly}
        onChange={(v) => set({ criticality: v })}
      />
      {!readOnly && (
        <div className="full btn-row">
          <ConfirmButton
            label={
              <>
                <TrashIcon size={16} aria-hidden /> Remove asset
              </>
            }
            confirmLabel={
              used
                ? `Remove it and unlink from ${used} scenario${used === 1 ? '' : 's'}`
                : 'Remove this asset'
            }
            onConfirm={() =>
              edit((d) => {
                d.assets = d.assets.filter((x) => x.id !== asset.id);
                d.scenarios = d.scenarios.map((s) => ({
                  ...s,
                  assetIds: s.assetIds.filter((id) => id !== asset.id),
                }));
              })
            }
          />
          {used > 0 && (
            <span className="small muted">
              Used in {used} risk scenario{used === 1 ? '' : 's'}.
            </span>
          )}
        </div>
      )}
    </div>
  );
}

export function AssetsStep({ a, result, readOnly, edit }: StepProps) {
  const bad = errorRefs(result.issues);
  const [type, setType] = useState<AssetType | 'all'>('all');
  const shown = a.assets.filter((x) => type === 'all' || x.type === type);
  const ephiCount = a.assets.filter((x) => x.handlesEphi).length;

  const add = () =>
    edit((d) => {
      const id = newId('A', d.assets);
      d.assets.push({
        id,
        name: '',
        type: 'application',
        systemId: '',
        locations: [],
        handlesEphi: true,
        records: 0,
        owner: '',
        criticality: 'moderate',
      });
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
      <StepHead title="Asset inventory" cites={['164.308(a)(1)(ii)(A)', '164.310(d)(2)(iii)']}>
        List the applications, servers, devices, services and paper that store, process or transmit ePHI, with
        an owner and how critical each is. Every system in scope needs at least one asset.
      </StepHead>
      <IssuePanel result={result} doneText="Every scoped system has assets with owners." />
      <section className="sheet" aria-labelledby="as-h">
        <div className="sheet-h">
          <div>
            <h3 id="as-h">Assets</h3>
            <p className="small muted">
              {a.assets.length} assets, {ephiCount} with ePHI
            </p>
          </div>
          <div className="btn-row">
            <label className="visually-hidden" htmlFor="as-filter">
              Filter by type
            </label>
            <select
              id="as-filter"
              value={type}
              onChange={(e) => setType(e.target.value as AssetType | 'all')}
            >
              <option value="all">All types</option>
              {ASSET_TYPES.map((t) => (
                <option key={t.value} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
            {!readOnly && (
              <button type="button" className="btn btn-mint btn-sm" onClick={add}>
                <PlusIcon size={16} aria-hidden /> Add asset
              </button>
            )}
          </div>
        </div>
        <div className="records">
          {shown.length === 0 && (
            <p className="sheet-b muted">
              {a.assets.length ? 'No assets of this type.' : 'No assets yet. Add one to start.'}
            </p>
          )}
          {shown.map((asset) => (
            <Record
              key={asset.id}
              id={asset.id}
              hasError={bad.has(asset.id)}
              title={
                <>
                  <span className="num muted small">{asset.id}</span> {asset.name || 'New asset'}
                </>
              }
              sub={`${TYPE_NAME[asset.type]}, ${asset.locations.length === LOCATIONS.length ? 'all locations' : asset.locations.join(', ') || 'no location'}. Owner ${asset.owner || 'not set'}`}
              meta={
                <>
                  {asset.handlesEphi && asset.records > 0 && (
                    <span className="small num muted">{asset.records.toLocaleString('en-US')} records</span>
                  )}
                  <span className={`badge ${asset.criticality === 'high' ? 'badge-navy' : ''}`}>
                    {asset.criticality[0]!.toUpperCase() + asset.criticality.slice(1)}
                  </span>
                </>
              }
            >
              <AssetForm asset={asset} a={a} readOnly={readOnly} edit={edit} />
            </Record>
          ))}
        </div>
      </section>
    </>
  );
}
