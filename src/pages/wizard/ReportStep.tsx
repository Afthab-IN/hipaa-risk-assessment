import { DownloadSimpleIcon, PrinterIcon, SealCheckIcon } from '@phosphor-icons/react';
import { useId, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useStore } from '../../app/store';
import * as repo from '../../data/repo';
import { formatDate } from '../../domain/dates';
import { riskRegisterCsv, treatmentPlanCsv } from '../../domain/lifecycle';
import { buildReport } from '../../domain/report';
import { STEPS, type SignRole } from '../../domain/types';
import { SIGN_ROLES, STEP_NAMES, canFinalize } from '../../domain/validation';
import { ReportDocument } from '../../report/ReportDocument';
import { ConfirmButton, IssuePanel, download } from '../../ui/kit';
import { StepHead } from './common';
import type { StepProps } from './Wizard';

function SignBlock({
  role,
  label,
  a,
  ready,
}: {
  role: SignRole;
  label: string;
  a: StepProps['a'];
  ready: boolean;
}) {
  const uid = useId();
  const { run } = useStore();
  const signed = a.signOffs.find((s) => s.role === role);
  const [name, setName] = useState(role === 'security-officer' ? a.scope.securityOfficer : '');
  const [title, setTitle] = useState(role === 'security-officer' ? 'Security Official' : '');
  const [attest, setAttest] = useState(false);

  if (signed) {
    return (
      <div className="sign sign-done" data-testid={`signed-${role}`}>
        <span className="label">{label}</span>
        <span className="signature">{signed.name}</span>
        <span className="small">
          {signed.title || label}, signed {formatDate(signed.signedOn)}
        </span>
        {a.status === 'draft' && (
          <div>
            <ConfirmButton
              label="Remove signature"
              confirmLabel="Remove it"
              onConfirm={() =>
                void run((db, now) => repo.removeSignature(db, a.id, role, now), 'Signature removed.')
              }
            />
          </div>
        )}
      </div>
    );
  }
  return (
    <form
      className="sign"
      aria-labelledby={`${uid}-h`}
      onSubmit={(e) => {
        e.preventDefault();
        void run((db, now) => repo.signOff(db, a.id, role, name, title, now), `${label} signed.`);
      }}
    >
      <span className="label" id={`${uid}-h`}>
        {label}
      </span>
      <div className="field">
        <label htmlFor={`${uid}-n`}>Full name</label>
        <input
          id={`${uid}-n`}
          type="text"
          value={name}
          onChange={(e) => setName(e.target.value)}
          disabled={!ready}
        />
      </div>
      <div className="field">
        <label htmlFor={`${uid}-t`}>Title</label>
        <input
          id={`${uid}-t`}
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          disabled={!ready}
        />
      </div>
      <label className="check">
        <input
          type="checkbox"
          checked={attest}
          onChange={(e) => setAttest(e.target.checked)}
          disabled={!ready}
        />
        I have reviewed this assessment and its treatment plan.
      </label>
      <div>
        <button type="submit" className="btn btn-primary" disabled={!ready || !attest || !name.trim()}>
          Sign as {label.toLowerCase()}
        </button>
      </div>
    </form>
  );
}

export function ReportStep({ a, prior, results, result }: StepProps) {
  const { run, today, assessments } = useStore();
  const navigate = useNavigate();
  const report = useMemo(() => buildReport(a, prior, today), [a, prior, today]);
  const openSteps = STEPS.filter((s) => s !== 'report' && !results[s].complete);
  const ready = openSteps.length === 0 && a.status === 'draft';
  const successor = assessments.find((x) => x.priorId === a.id);

  return (
    <>
      <div className="no-print stack-lg">
        <StepHead title="Report and sign-off" cites={['164.316(b)(1)', '164.316(b)(2)(i)']}>
          The Security Rule requires the assessment to be documented and kept for six years. Review the report
          below, sign it as the security official and an executive sponsor, then finalize it so it becomes the
          record.
        </StepHead>
        <IssuePanel
          result={result}
          doneText={a.status === 'final' ? 'This assessment is final.' : 'Ready to finalize.'}
        />

        <section className="sheet" aria-labelledby="sign-h">
          <div className="sheet-h">
            <h3 id="sign-h">Sign-off</h3>
            {a.status === 'final' && (
              <span className="badge badge-ok">
                <SealCheckIcon size={14} aria-hidden /> Final {formatDate(a.finalizedOn)}
              </span>
            )}
          </div>
          <div className="sheet-b stack">
            {openSteps.length > 0 && a.status === 'draft' && (
              <p className="inline-alert">
                Signing opens once these steps are complete: {openSteps.map((s) => STEP_NAMES[s]).join(', ')}.
              </p>
            )}
            <div className="signs">
              {SIGN_ROLES.map(({ role, label }) => (
                <SignBlock key={role} role={role} label={label} a={a} ready={ready} />
              ))}
            </div>
            <div className="btn-row">
              {a.status === 'draft' ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={!canFinalize(results)}
                  onClick={() =>
                    void run(
                      (db, now) => repo.finalizeAssessment(db, a.id, now),
                      'Assessment finalized. It is now read-only.',
                    )
                  }
                >
                  <SealCheckIcon size={18} aria-hidden /> Finalize assessment
                </button>
              ) : (
                <>
                  {!successor && (
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={async () => {
                        const next = await run(
                          (db, now) => repo.startNext(db, a.id, now),
                          'Started the next assessment from this one.',
                        );
                        if (next) navigate(`/a/${next.id}/scope`);
                      }}
                    >
                      Start next year&apos;s assessment
                    </button>
                  )}
                  {!successor && (
                    <ConfirmButton
                      className="btn"
                      label="Reopen as draft"
                      confirmLabel="Reopen and remove signatures"
                      onConfirm={() =>
                        void run(
                          (db, now) => repo.reopenAssessment(db, a.id, now),
                          'Reopened as a draft. Signatures removed.',
                        )
                      }
                    />
                  )}
                </>
              )}
            </div>
          </div>
        </section>

        <div className="btn-row">
          <button type="button" className="btn btn-mint" onClick={() => window.print()}>
            <PrinterIcon size={18} aria-hidden /> Print or save as PDF
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => download(`${a.id}-risk-register.csv`, riskRegisterCsv(a))}
          >
            <DownloadSimpleIcon size={16} aria-hidden /> Risk register CSV
          </button>
          <button
            type="button"
            className="btn"
            onClick={() => download(`${a.id}-treatment-plan.csv`, treatmentPlanCsv(a, today))}
          >
            <DownloadSimpleIcon size={16} aria-hidden /> Treatment plan CSV
          </button>
          <button
            type="button"
            className="btn"
            onClick={() =>
              download(
                `${a.id}.json`,
                JSON.stringify({ format: 'cedarline-sra/1', assessment: a }, null, 2),
                'application/json',
              )
            }
          >
            <DownloadSimpleIcon size={16} aria-hidden /> Full record JSON
          </button>
        </div>
      </div>
      <ReportDocument report={report} />
    </>
  );
}
