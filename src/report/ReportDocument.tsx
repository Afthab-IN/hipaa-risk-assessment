import { Fragment, type ReactNode } from 'react';
import { CHANGE_NAMES } from '../domain/compare';
import { formatDate } from '../domain/dates';
import { eventName, vulnName } from '../domain/library';
import { LEVEL_NAMES } from '../domain/risk';
import { DECISION_NAMES, STATUS_NAMES } from '../domain/treatment';
import type { Report, SectionId } from '../domain/report';
import type { Level } from '../domain/types';
import { Matrix } from '../ui/charts';
import { LevelFlag } from '../ui/kit';

function Section({ id, report, children }: { id: SectionId; report: Report; children: ReactNode }) {
  const s = report.sections.find((x) => x.id === id);
  if (!s) return null;
  return (
    <section
      className={`rpt-sec ${s.number === 1 ? 'keep' : ''}`}
      id={`rpt-${id}`}
      data-section={id}
      aria-labelledby={`rpt-${id}-h`}
    >
      <h2 id={`rpt-${id}-h`}>
        <span className="n">{s.number}</span> {s.title}
      </h2>
      {children}
    </section>
  );
}

export function ReportDocument({ report: r }: { report: Report }) {
  const m = r.meta;
  return (
    <article
      className={`report ${m.status === 'Draft' ? 'report-draft' : ''}`}
      data-testid="report"
      aria-label="Assessment report"
    >
      <header className="rpt-cover">
        <span className="org">{m.organization}</span>
        <h1>{m.title}</h1>
        <dl className="rpt-meta">
          <div>
            <dt>Assessment period</dt>
            <dd>{m.period}</dd>
          </div>
          <div>
            <dt>Prepared by</dt>
            <dd>{m.assessor}</dd>
          </div>
          <div>
            <dt>Security official</dt>
            <dd>{m.securityOfficer}</dd>
          </div>
          <div>
            <dt>Status</dt>
            <dd data-testid="report-status">{m.status}</dd>
          </div>
          <div>
            <dt>{m.status === 'Final' ? 'Finalized' : 'Generated'}</dt>
            <dd>{m.preparedOn}</dd>
          </div>
          <div>
            <dt>Method</dt>
            <dd>{m.method}</dd>
          </div>
        </dl>
      </header>

      <nav aria-label="Report contents">
        <ol className="rpt-toc">
          {r.sections.map((s) => (
            <li key={s.id}>
              <a href={`#rpt-${s.id}`}>
                <span className="num">{s.number}.</span> {s.title}
              </a>
            </li>
          ))}
        </ol>
      </nav>

      <Section id="summary" report={r}>
        {r.summary.paragraphs.map((p, i) => (
          <p key={i}>{p}</p>
        ))}
        <div className="rpt-figs">
          {r.summary.figures.map((f) => (
            <div key={f.label}>
              <strong>{f.value}</strong>
              <span>{f.label}</span>
            </div>
          ))}
        </div>
        {r.summary.topRisks.length > 0 && (
          <>
            <h3>Highest risks</h3>
            <div className="tbl-wrap">
              <table className="tbl">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Risk</th>
                    <th>Level</th>
                    <th>Decision</th>
                  </tr>
                </thead>
                <tbody>
                  {r.summary.topRisks.map((f) => (
                    <tr key={f.id}>
                      <td className="id">{f.id}</td>
                      <td>
                        {f.event}
                        <span className="sub">{f.vulnerability}</span>
                      </td>
                      <td>
                        <LevelFlag level={f.scored.level} />
                      </td>
                      <td>{f.decision ? DECISION_NAMES[f.decision] : 'Not decided'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Section>

      <Section id="scope" report={r}>
        <p>
          <strong>Locations ({r.scope.locations.length}):</strong> {r.scope.locations.join('; ')}.
        </p>
        {r.scope.notes && <p>{r.scope.notes}</p>}
        <h3>Systems that create, receive, maintain or transmit ePHI</h3>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>System</th>
                <th>ePHI</th>
                <th>Hosting</th>
                <th>Owner</th>
                <th>Vendor</th>
              </tr>
            </thead>
            <tbody>
              {r.scope.systems.map((s) => (
                <tr key={s.name}>
                  <td>
                    {s.name}
                    <span className="sub">{s.purpose}</span>
                  </td>
                  <td>{s.ephi}</td>
                  <td>{s.hosting}</td>
                  <td>{s.owner}</td>
                  <td>{s.vendor || 'Internal'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <h3>ePHI data flows</h3>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>From</th>
                <th>To</th>
                <th>Data</th>
                <th>Channel</th>
                <th>Encrypted</th>
                <th>BAA</th>
              </tr>
            </thead>
            <tbody>
              {r.scope.flows.map((f, i) => (
                <tr key={i}>
                  <td>{f.from}</td>
                  <td>{f.to}</td>
                  <td>{f.data}</td>
                  <td>{f.channel}</td>
                  <td>{f.encrypted}</td>
                  <td>{f.baa}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="methodology" report={r}>
        <p>
          The assessment follows the risk assessment process in NIST SP 800-30 Rev. 1, applied to the HIPAA
          Security Rule as described in NIST SP 800-66 Rev. 2.
        </p>
        <ol>
          {r.methodology.process.map((p) => (
            <li key={p}>{p}</li>
          ))}
        </ol>
        <h3>{r.methodology.method}</h3>
        <p>{r.methodology.methodDescription}</p>
        <div className="rpt-two">
          <div>
            <p className="small muted">
              Overall likelihood (Table G-5): initiation or occurrence by likelihood of adverse impact.
            </p>
            <Matrix
              levels={r.methodology.likelihoodGrid}
              caption="Overall likelihood table"
              rowLabel="Initiation"
              colLabel="Adverse impact"
            />
          </div>
          <div>
            <p className="small muted">Level of risk: overall likelihood by level of impact.</p>
            <Matrix levels={r.methodology.riskGrid} caption="Level of risk table" />
          </div>
        </div>
        <h3>Risk tolerance</h3>
        <p>
          Risks rated {LEVEL_NAMES[r.methodology.threshold]} or higher require a treatment decision.{' '}
          {r.methodology.tolerance}
        </p>
        <h3>References</h3>
        <ul>
          {r.methodology.references.map((x) => (
            <li key={x}>{x}</li>
          ))}
        </ul>
        <p className="legal">
          This report documents an internal risk analysis. It is not legal advice and is not a certification
          of HIPAA compliance.
        </p>
      </Section>

      <Section id="assets" report={r}>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Asset</th>
                <th>Type</th>
                <th>Locations</th>
                <th>ePHI</th>
                <th className="r">Records</th>
                <th>Owner</th>
                <th>Criticality</th>
              </tr>
            </thead>
            <tbody>
              {r.assets.map((x) => (
                <tr key={x.name}>
                  <td>{x.name}</td>
                  <td>{x.type}</td>
                  <td>{x.locations}</td>
                  <td>{x.ephi}</td>
                  <td className="r num">{x.records ? x.records.toLocaleString('en-US') : ''}</td>
                  <td>{x.owner}</td>
                  <td>{x.criticality}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="findings" report={r}>
        <p>
          {r.findings.length} risk scenarios, ranked by level and then by likelihood x impact score.
          {r.unrated.length > 0 && ` Not yet rated: ${r.unrated.join(', ')}.`}
        </p>
        <div className="tbl-wrap">
          <table className="tbl" data-testid="report-findings">
            <thead>
              <tr>
                <th>#</th>
                <th>ID</th>
                <th>Threat event, source and vulnerability</th>
                <th>Current controls</th>
                <th>L</th>
                <th>I</th>
                <th>Level</th>
              </tr>
            </thead>
            <tbody>
              {r.findings.map((f) => (
                <tr key={f.id}>
                  <td className="num">{f.rank}</td>
                  <td className="id">{f.id}</td>
                  <td>
                    {f.event}
                    <span className="sub">
                      {f.source}. {f.vulnerability}. Assets: {f.assets.join(', ')}.
                    </span>
                    {f.rationale && <span className="sub">{f.rationale}</span>}
                  </td>
                  <td className="small">{f.controls.join('; ') || 'None'}</td>
                  <td className="num">{f.scored.likelihood}</td>
                  <td className="num nowrap">
                    {f.scored.impact} <span className="small muted">{f.cia}</span>
                  </td>
                  <td>
                    <LevelFlag level={f.scored.level} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="heatmap" report={r}>
        <p>
          Each cell shows how many risks share that likelihood and impact. Colours show the level of risk for
          the cell.
        </p>
        <div className="rpt-two">
          <Matrix
            levels={r.methodology.riskGrid}
            counts={r.heatmap}
            caption="Heat map of rated risks"
            testId="report-heatmap"
          />
          <div className="stack">
            {([5, 4, 3, 2, 1] as Level[]).map((l) => (
              <div key={l} className="btn-row between">
                <LevelFlag level={l} />
                <span className="num">{r.findings.filter((f) => f.scored.level === l).length}</span>
              </div>
            ))}
          </div>
        </div>
      </Section>

      {r.comparison && (
        <Section id="comparison" report={r}>
          <p>
            Compared with the {r.comparison.priorYear} assessment: {r.comparison.counts.up} up,{' '}
            {r.comparison.counts.down} down, {r.comparison.counts.new} new, {r.comparison.counts.same}{' '}
            unchanged and {r.comparison.counts.closed} no longer assessed.
          </p>
          <div className="tbl-wrap">
            <table className="tbl">
              <thead>
                <tr>
                  <th>Risk</th>
                  <th>{r.comparison.priorYear}</th>
                  <th>{r.comparison.currentYear}</th>
                  <th>Change</th>
                </tr>
              </thead>
              <tbody>
                {r.comparison.rows
                  .filter((x) => x.change !== 'same')
                  .map((x) => (
                    <tr key={x.key}>
                      <td>
                        {eventName(x.threatEventId)}
                        <span className="sub">{vulnName(x.vulnerabilityId)}</span>
                      </td>
                      <td>{x.prior ? LEVEL_NAMES[x.prior.level] : 'Not assessed'}</td>
                      <td>{x.current ? LEVEL_NAMES[x.current.level] : 'Not assessed'}</td>
                      <td>{CHANGE_NAMES[x.change]}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </Section>
      )}

      <Section id="controls" report={r}>
        <p>
          {r.controls.coverage.length - r.controls.gaps} of {r.controls.coverage.length} Security Rule
          specifications in scope have a fully implemented control. Gaps in addressable specifications carry
          the documented decision required by 164.306(d)(3).
        </p>
        <div className="tbl-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Citation</th>
                <th>Specification</th>
                <th>Type</th>
                <th>Status</th>
                <th>Decision</th>
              </tr>
            </thead>
            <tbody>
              {r.controls.coverage.map((c) => (
                <tr key={c.cite}>
                  <td className="id">{c.cite}</td>
                  <td>{c.name}</td>
                  <td>{c.kind}</td>
                  <td>{c.state}</td>
                  <td className="small">{c.state === 'Implemented' ? '' : c.note || 'In treatment plan'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="treatment" report={r}>
        <p>
          {r.treatment.summary.required} risks need treatment. {r.treatment.summary.overdue} items are past
          due, {r.treatment.summary.byStatus.blocked} blocked and {r.treatment.summary.byStatus.done} done.
        </p>
        <div className="tbl-wrap">
          <table className="tbl" data-testid="report-treatment">
            <thead>
              <tr>
                <th>ID</th>
                <th>Risk</th>
                <th>Decision and action</th>
                <th>Owner</th>
                <th>Due</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {r.treatment.rows.map((t) => (
                <tr key={t.id}>
                  <td className="id">{t.id}</td>
                  <td>
                    {t.event}
                    <span className="sub">
                      <LevelFlag level={t.level} />
                    </span>
                  </td>
                  <td>
                    <strong>{t.decision ? DECISION_NAMES[t.decision] : 'Not decided'}</strong>
                    <span className="sub">{t.action}</span>
                  </td>
                  <td>{t.owner}</td>
                  <td className="num">{t.dueDate ? formatDate(t.dueDate) : ''}</td>
                  <td>
                    {t.status ? STATUS_NAMES[t.status] : t.decision === 'accept' ? 'Accepted' : ''}
                    {t.timing === 'overdue' && <span className="sub">{t.daysOverdue} days overdue</span>}
                    {t.carriedFrom && <span className="sub">From {t.carriedFrom}</span>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="signoff" report={r}>
        <p>{r.signoff.statement}</p>
        <div className="rpt-sign">
          {r.signoff.signatures.map((s) => (
            <Fragment key={s.label}>
              <div>
                <div className="line">{s.name}</div>
                <p className="small">
                  {s.label}
                  {s.title ? `, ${s.title}` : ''}
                  <br />
                  {s.signedOn ? `Signed ${s.signedOn}` : 'Not signed'}
                </p>
              </div>
            </Fragment>
          ))}
        </div>
      </Section>

      {r.openIssues.length > 0 && (
        <aside className="rpt-issues" aria-label="Open items">
          <strong>
            Draft: {r.openIssues.length} open item{r.openIssues.length === 1 ? '' : 's'} before this report
            can be final
          </strong>
          <ul>
            {r.openIssues.slice(0, 12).map((i, k) => (
              <li key={k}>{i.message}</li>
            ))}
          </ul>
        </aside>
      )}
      <footer className="rpt-foot">
        {m.organization} is a fictional organization; all names and figures are invented for demonstration.
        Generated in the browser; no data left this device.
      </footer>
    </article>
  );
}
