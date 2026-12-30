import { toCsv } from './csv';
import { addDays } from './dates';
import { CONTROLS, EVENT_BY_ID, VULN_BY_ID } from './library';
import { findings } from './report';
import { LEVEL_NAMES } from './risk';
import { DECISION_NAMES, STATUS_NAMES, needsWork, requiringTreatment, timing } from './treatment';
import type { Assessment, ControlState, ISODate, SignRole, Treatment } from './types';
import { STEPS } from './types';
import { STEP_NAMES, canFinalize, validateAll } from './validation';

export class LifecycleError extends Error {}

export function emptyControls(): Record<string, ControlState> {
  return Object.fromEntries(CONTROLS.map((c) => [c.id, { status: null, evidence: '', owner: '' }]));
}

/**
 * Starts next year's assessment from a finished one, the way an annual SRA is really done: scope,
 * assets, scenarios and control records carry forward to be re-verified; every rating is cleared so it
 * must be made again; open treatment items carry forward and remember where they came from; completed
 * and accepted items do not (acceptance has to be renewed each year).
 */
export function startNextAssessment(prior: Assessment, today: ISODate, nowIso: string): Assessment {
  const year = prior.year + 1;
  const treatments: Record<string, Treatment> = {};
  for (const [id, t] of Object.entries(prior.treatments)) {
    if (!needsWork(t) || t.status === 'done') continue;
    if (!prior.scenarios.some((s) => s.id === id)) continue;
    treatments[id] = {
      ...t,
      carriedFrom: t.carriedFrom || prior.id,
      milestones: t.milestones.map((m) => ({ ...m })),
    };
  }
  return {
    ...structuredClone(prior),
    id: `SRA-${year}`,
    year,
    title: `${year} HIPAA Security Risk Assessment`,
    status: 'draft',
    scope: { ...structuredClone(prior.scope), periodStart: today, periodEnd: addDays(today, 60) },
    scenarios: prior.scenarios.map((s) => ({ ...structuredClone(s), rating: null })),
    treatments,
    signOffs: [],
    priorId: prior.id,
    currentStep: 'scope',
    createdAt: nowIso,
    updatedAt: nowIso,
    finalizedOn: '',
  };
}

/** Records a signature. Signing is only possible once every step before the report is complete. */
export function sign(a: Assessment, role: SignRole, name: string, title: string, today: ISODate): Assessment {
  if (a.status === 'final')
    throw new LifecycleError('This assessment is final. Reopen it to change signatures.');
  if (!name.trim()) throw new LifecycleError("Type the signer's full name.");
  const results = validateAll(a);
  const open = STEPS.filter((s) => s !== 'report' && !results[s].complete);
  if (open.length) {
    throw new LifecycleError(
      `Finish these steps before sign-off: ${open.map((s) => STEP_NAMES[s]).join(', ')}.`,
    );
  }
  const signOffs = a.signOffs.filter((s) => s.role !== role);
  signOffs.push({ role, name: name.trim(), title: title.trim(), signedOn: today });
  return { ...a, signOffs };
}

export function finalize(a: Assessment, today: ISODate): Assessment {
  if (a.status === 'final') return a;
  if (!canFinalize(validateAll(a))) {
    throw new LifecycleError(
      'Every step must be complete and both signatures recorded before the report is final.',
    );
  }
  return { ...a, status: 'final', finalizedOn: today };
}

/** Reopening a final assessment turns it back into a draft and removes the signatures it carried. */
export function reopen(a: Assessment): Assessment {
  return { ...a, status: 'draft', finalizedOn: '', signOffs: [] };
}

/**
 * Applies an edit to a draft. Final assessments are read-only. Any change to the content of a signed
 * draft removes its signatures, because the signers approved the earlier version.
 */
export function applyEdit(
  a: Assessment,
  edit: (draft: Assessment) => Assessment,
  nowIso: string,
): Assessment {
  if (a.status === 'final')
    throw new LifecycleError('This assessment is final and read-only. Reopen it to edit.');
  const next = edit(structuredClone(a));
  const strip = (x: Assessment) => JSON.stringify({ ...x, signOffs: [], currentStep: '', updatedAt: '' });
  const changed = strip(next) !== strip(a);
  return {
    ...next,
    signOffs: changed && a.signOffs.length ? [] : next.signOffs,
    updatedAt: changed ? nowIso : a.updatedAt,
  };
}

export function riskRegisterCsv(a: Assessment): string {
  const { rows } = findings(a);
  return toCsv(
    [
      'ID',
      'Rank',
      'Threat event',
      'Threat source',
      'Vulnerability',
      'Assets',
      'Current controls',
      'CIA affected',
      'Likelihood',
      'Impact',
      'Score',
      'Risk level',
      'Rationale',
      'Decision',
    ],
    rows.map((r) => [
      r.id,
      r.rank,
      r.event,
      r.source,
      r.vulnerability,
      r.assets.join('; '),
      r.controls.join('; '),
      r.cia,
      LEVEL_NAMES[r.scored.likelihood],
      LEVEL_NAMES[r.scored.impact],
      r.scored.score,
      LEVEL_NAMES[r.scored.level],
      r.rationale,
      r.decision ? DECISION_NAMES[r.decision] : '',
    ]),
  );
}

export function treatmentPlanCsv(a: Assessment, today: ISODate): string {
  return toCsv(
    [
      'ID',
      'Threat event',
      'Vulnerability',
      'Risk level',
      'Decision',
      'Action or justification',
      'Owner or approver',
      'Due',
      'Status',
      'Days overdue',
      'Target level',
      'Carried from',
    ],
    requiringTreatment(a).map(({ scenario: s, scored, treatment: t }) => {
      const tm = t && needsWork(t) ? timing(t, today) : null;
      return [
        s.id,
        EVENT_BY_ID.get(s.threatEventId)?.name ?? s.threatEventId,
        VULN_BY_ID.get(s.vulnerabilityId)?.name ?? s.vulnerabilityId,
        LEVEL_NAMES[scored.level],
        t?.decision ? DECISION_NAMES[t.decision] : '',
        t ? (t.decision === 'accept' ? t.justification : t.plan) : '',
        t ? (t.decision === 'accept' ? t.approver : t.owner) : '',
        t && needsWork(t) ? t.dueDate : '',
        t && needsWork(t) ? STATUS_NAMES[t.status] : '',
        tm?.daysOverdue ?? '',
        t?.targetLevel ? LEVEL_NAMES[t.targetLevel] : '',
        t?.carriedFrom ?? '',
      ];
    }),
  );
}
