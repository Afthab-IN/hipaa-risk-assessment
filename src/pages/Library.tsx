import {
  CONTROLS,
  HIPAA_SPECS,
  SOURCE_TYPE_NAMES,
  SPEC_BY_ID,
  THREAT_EVENTS,
  THREAT_SOURCES,
  VULNERABILITIES,
} from '../domain/library';
import { LEVEL_NAMES, METHODS, OVERALL_LIKELIHOOD, matrixGrid } from '../domain/risk';
import type { Level } from '../domain/types';
import { Matrix } from '../ui/charts';

export default function Library() {
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Library</h1>
          <p>
            The threat sources, threat events, vulnerabilities and controls the assessment draws on, following
            the NIST SP 800-30 Rev. 1 taxonomy, and the HIPAA Security Rule specifications each control
            supports.
          </p>
        </div>
      </div>
      <div className="lib-grid">
        <div className="stack-lg">
          <section className="sheet" aria-labelledby="ts-h">
            <div className="sheet-h">
              <h2 id="ts-h">Threat sources</h2>
              <span className="cite">800-30 Table D-2</span>
            </div>
            <ul className="deflist">
              {THREAT_SOURCES.map((s) => (
                <li key={s.id}>
                  <span className="id">{s.id}</span>{' '}
                  <span className="badge">{SOURCE_TYPE_NAMES[s.type]}</span>
                  <strong className="block">{s.name}</strong>
                  <span className="small muted">{s.description}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="sheet" aria-labelledby="te-h">
            <div className="sheet-h">
              <h2 id="te-h">Threat events</h2>
              <span className="cite">800-30 App. E</span>
            </div>
            <ul className="deflist">
              {THREAT_EVENTS.map((e) => (
                <li key={e.id}>
                  <span className="id">{e.id}</span>
                  <strong className="block">{e.name}</strong>
                  <span className="small muted">{e.description}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="sheet" aria-labelledby="sc-h">
            <div className="sheet-h">
              <h2 id="sc-h">Scales</h2>
            </div>
            <div className="sheet-b stack">
              <p className="small">
                Five qualitative levels: {([1, 2, 3, 4, 5] as Level[]).map((l) => LEVEL_NAMES[l]).join(', ')}.
              </p>
              <h3>Overall likelihood (Table G-5)</h3>
              <Matrix
                levels={OVERALL_LIKELIHOOD.map((r) => [...r])}
                caption="Overall likelihood"
                rowLabel="Initiation"
                colLabel="Adverse impact"
              />
              <h3>{METHODS['nist-800-30'].name}</h3>
              <Matrix levels={matrixGrid('nist-800-30')} caption="NIST level of risk" />
              <h3>{METHODS['score-bands'].name}</h3>
              <p className="small muted">{METHODS['score-bands'].description}</p>
              <Matrix levels={matrixGrid('score-bands')} caption="Score bands level of risk" />
            </div>
          </section>
        </div>
        <div className="stack-lg">
          <section className="sheet" aria-labelledby="v-h">
            <div className="sheet-h">
              <h2 id="v-h">Vulnerabilities and predisposing conditions</h2>
              <span className="cite">800-30 App. F</span>
            </div>
            <ul className="deflist">
              {VULNERABILITIES.map((v) => (
                <li key={v.id}>
                  <span className="id">{v.id}</span>{' '}
                  <span className="badge">
                    {v.kind === 'predisposing' ? 'Predisposing condition' : 'Vulnerability'}
                  </span>
                  <strong className="block">{v.name}</strong>
                  <span className="small muted">{v.description}</span>
                </li>
              ))}
            </ul>
          </section>
          <section className="sheet" aria-labelledby="c-h">
            <div className="sheet-h">
              <h2 id="c-h">Controls and HIPAA mapping</h2>
            </div>
            <ul className="deflist">
              {CONTROLS.map((c) => (
                <li key={c.id}>
                  <span className="id">{c.id}</span>
                  <strong className="block">{c.name}</strong>
                  <span className="small muted block">{c.description}</span>
                  <span className="btn-row mt-sm">
                    {c.specs.map((s) => (
                      <span key={s} className="cite" title={SPEC_BY_ID.get(s)?.name}>
                        {SPEC_BY_ID.get(s)?.cite}
                      </span>
                    ))}
                  </span>
                </li>
              ))}
            </ul>
          </section>
          <p className="small muted">
            {HIPAA_SPECS.length} Security Rule standards and implementation specifications are mapped.
            Citations are to 45 CFR Part 164, Subpart C, as currently codified.
          </p>
        </div>
      </div>
    </>
  );
}
