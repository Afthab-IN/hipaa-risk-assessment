import { DownloadSimpleIcon, TrashIcon } from '@phosphor-icons/react';
import { Link, useNavigate } from 'react-router-dom';
import { useStore } from '../app/store';
import * as repo from '../data/repo';
import { formatDate } from '../domain/dates';
import { levelCounts, scoreScenario } from '../domain/risk';
import { overallProgress, validateAll } from '../domain/validation';
import { ConfirmButton, Empty, Meter, download } from '../ui/kit';

export default function Assessments() {
  const { assessments, run, status } = useStore();
  const navigate = useNavigate();
  const latestFinal = assessments.find((a) => a.status === 'final');
  const canStart = latestFinal && !assessments.some((a) => a.priorId === latestFinal.id);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>All assessments</h1>
          <p>
            One assessment per year. Each new one starts from the last final assessment: scope, assets,
            scenarios and controls carry forward to be checked again, ratings start blank, and open treatment
            items move across.
          </p>
        </div>
        {canStart && (
          <button
            type="button"
            className="btn btn-primary"
            onClick={async () => {
              const next = await run(
                (db, now) => repo.startNext(db, latestFinal.id, now),
                'New assessment started.',
              );
              if (next) navigate(`/a/${next.id}/scope`);
            }}
          >
            Start {latestFinal.year + 1} from {latestFinal.year}
          </button>
        )}
      </div>
      <section className="sheet" aria-label="Assessments">
        {status === 'ready' && assessments.length === 0 && (
          <Empty title="No assessments">
            Use Reset demo data in the header to load the sample assessments again.
          </Empty>
        )}
        <div className="tbl-wrap">
          <table className="tbl tbl-stack">
            <thead>
              <tr>
                <th>Record</th>
                <th>Assessment</th>
                <th>Status</th>
                <th>Progress</th>
                <th>Risks</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {assessments.map((a) => {
                const results = validateAll(a);
                const p = overallProgress(results);
                const c = levelCounts(
                  a.scenarios.map((s) => scoreScenario(a.method, s)?.level).filter((l) => l !== undefined),
                );
                return (
                  <tr key={a.id}>
                    <td className="id">{a.id}</td>
                    <td>
                      <Link to={`/a/${a.id}/${a.status === 'final' ? 'report' : a.currentStep}`}>
                        {a.title}
                      </Link>
                      <span className="sub">
                        {formatDate(a.scope.periodStart)} to {formatDate(a.scope.periodEnd)}
                        {a.priorId ? `. Compared with ${a.priorId}` : ''}
                      </span>
                    </td>
                    <td>
                      {a.status === 'final' ? (
                        <span className="badge badge-ok">Final {formatDate(a.finalizedOn)}</span>
                      ) : (
                        <span className="badge badge-warn">Draft</span>
                      )}
                    </td>
                    <td className="progress-cell">
                      <span className="num small">{p}%</span>
                      <Meter value={p} label={`${a.id} progress`} />
                    </td>
                    <td className="small">
                      {a.scenarios.length} scenarios, {c[5] + c[4]} High or above
                    </td>
                    <td>
                      <div className="btn-row">
                        <button
                          type="button"
                          className="btn btn-sm"
                          onClick={() =>
                            download(
                              `${a.id}.json`,
                              JSON.stringify({ format: 'cedarline-sra/1', assessment: a }, null, 2),
                              'application/json',
                            )
                          }
                        >
                          <DownloadSimpleIcon size={16} aria-hidden /> JSON
                        </button>
                        {a.status === 'draft' && (
                          <ConfirmButton
                            label={
                              <>
                                <TrashIcon size={16} aria-hidden /> Delete draft
                              </>
                            }
                            confirmLabel="Delete for good"
                            onConfirm={() => void run((db) => repo.deleteDraft(db, a.id), `${a.id} deleted.`)}
                          />
                        )}
                      </div>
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
