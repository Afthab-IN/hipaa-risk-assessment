import { isISODate } from './dates';
import { CONTROLS, EVENT_BY_ID, HIPAA_SPECS, SOURCE_BY_ID, VULN_BY_ID, pairKey } from './library';
import { LEVEL_NAMES, scoreScenario } from './risk';
import { needsWork, requiringTreatment } from './treatment';
import type { Assessment, Issue, StepId } from './types';
import { STEPS } from './types';

export const STEP_NAMES: Record<StepId, string> = {
  scope: 'Scope',
  assets: 'Asset inventory',
  threats: 'Threats and vulnerabilities',
  controls: 'Current controls',
  rating: 'Likelihood and impact',
  determination: 'Risk determination',
  treatment: 'Treatment plan',
  report: 'Report and sign-off',
};

export interface StepResult {
  step: StepId;
  issues: Issue[];
  /** Units of work in this step (systems, assets, scenarios, controls...) and how many are clean. */
  total: number;
  done: number;
  complete: boolean;
}

/** Collects issues per unit of work so a step can report "12 of 15 done" as well as what is missing. */
class Checker {
  issues: Issue[] = [];
  total = 0;
  done = 0;
  constructor(readonly step: StepId) {}

  /** Runs the checks for one unit. The unit is done when none of its checks raised an error. */
  unit(ref: string | undefined, fn: (err: (m: string) => void, warn: (m: string) => void) => void): void {
    let failed = false;
    const err = (message: string) => {
      failed = true;
      this.issues.push({ step: this.step, ref, message, severity: 'error' });
    };
    const warn = (message: string) =>
      this.issues.push({ step: this.step, ref, message, severity: 'warning' });
    fn(err, warn);
    this.total += 1;
    if (!failed) this.done += 1;
  }

  result(): StepResult {
    return {
      step: this.step,
      issues: this.issues,
      total: this.total,
      done: this.done,
      complete: !this.issues.some((i) => i.severity === 'error'),
    };
  }
}

const blank = (s: string) => !s || !s.trim();

export function validateScope(a: Assessment): StepResult {
  const c = new Checker('scope');
  const s = a.scope;
  c.unit('organization', (err) => {
    if (blank(s.organization)) err('Name the organization being assessed.');
  });
  c.unit('period', (err) => {
    if (!isISODate(s.periodStart) || !isISODate(s.periodEnd))
      err('Enter the assessment period start and end dates.');
    else if (s.periodStart > s.periodEnd) err('The assessment period ends before it starts.');
  });
  c.unit('people', (err) => {
    if (blank(s.assessor)) err('Name the person leading the assessment.');
    if (blank(s.securityOfficer)) err('Name the security official (164.308(a)(2)).');
  });
  c.unit('locations', (err) => {
    if (s.locations.length === 0) err('Select at least one location in scope.');
  });
  c.unit('systems', (err) => {
    if (s.systems.length === 0)
      err('List at least one system that creates, receives, maintains or transmits ePHI.');
  });
  for (const sys of s.systems) {
    c.unit(sys.id, (err) => {
      const label = sys.name.trim() || 'A system';
      if (blank(sys.name)) err('A system has no name.');
      if (blank(sys.owner)) err(`${label} has no owner.`);
      if (sys.ephi.length === 0)
        err(`${label}: say whether it creates, receives, maintains or transmits ePHI.`);
    });
  }
  c.unit('flows', (err) => {
    if (s.flows.length === 0) err('Map at least one ePHI data flow.');
  });
  for (const f of s.flows) {
    c.unit(f.id, (err, warn) => {
      const label = f.from && f.to ? `${f.from} to ${f.to}` : 'A data flow';
      if (blank(f.from) || blank(f.to)) err('A data flow is missing its source or destination.');
      if (blank(f.data)) err(`${label}: describe the ePHI that moves.`);
      if (blank(f.channel)) err(`${label}: name the channel (for example SFTP, HTTPS API, fax).`);
      if (f.encrypted === 'unknown') err(`${label}: confirm whether the flow is encrypted in transit.`);
      if (f.encrypted === 'no')
        warn(`${label} is not encrypted in transit. Make sure a risk scenario covers it.`);
      if (f.baa === 'no') warn(`${label}: the receiving party has no BAA on file.`);
    });
  }
  return c.result();
}

export function validateAssets(a: Assessment): StepResult {
  const c = new Checker('assets');
  c.unit('assets', (err) => {
    if (a.assets.length === 0) err('Add the assets that hold or touch ePHI.');
  });
  for (const sys of a.scope.systems) {
    c.unit(sys.id, (err) => {
      if (!a.assets.some((as) => as.systemId === sys.id)) {
        err(`${sys.name || 'A scoped system'} has no asset in the inventory.`);
      }
    });
  }
  const systemIds = new Set(a.scope.systems.map((s) => s.id));
  for (const as of a.assets) {
    c.unit(as.id, (err, warn) => {
      const label = as.name.trim() || 'An asset';
      if (blank(as.name)) err('An asset has no name.');
      if (blank(as.owner)) err(`${label} has no owner.`);
      if (as.locations.length === 0) err(`${label}: pick where it is used.`);
      if (as.systemId && !systemIds.has(as.systemId))
        err(`${label} points to a system that is no longer in scope.`);
      const outside = as.locations.filter((l) => !a.scope.locations.includes(l));
      if (outside.length) warn(`${label} is used at ${outside.join(', ')}, which is not in scope.`);
      if (as.handlesEphi && as.records <= 0)
        warn(`${label}: estimate how many patient records it holds or reaches.`);
    });
  }
  return c.result();
}

export function validateThreats(a: Assessment): StepResult {
  const c = new Checker('threats');
  c.unit('scenarios', (err) => {
    if (a.scenarios.length === 0) err('Add at least one threat and vulnerability pair.');
  });
  const assetIds = new Set(a.assets.map((x) => x.id));
  const seen = new Map<string, string>();
  for (const s of a.scenarios) {
    c.unit(s.id, (err) => {
      const event = EVENT_BY_ID.get(s.threatEventId);
      if (!event) err('A scenario has no threat event.');
      if (!SOURCE_BY_ID.get(s.sourceId)) err(`${event?.name ?? 'A scenario'}: pick the threat source.`);
      if (!VULN_BY_ID.get(s.vulnerabilityId)) err(`${event?.name ?? 'A scenario'}: pick the vulnerability.`);
      if (s.assetIds.length === 0) err(`${event?.name ?? 'A scenario'}: select the assets it affects.`);
      if (s.assetIds.some((id) => !assetIds.has(id)))
        err(`${event?.name ?? 'A scenario'} lists an asset that was removed.`);
      const key = pairKey(s);
      if (seen.has(key))
        err(`${event?.name ?? 'A scenario'} pairs the same threat and vulnerability twice. Merge them.`);
      seen.set(key, s.id);
    });
  }
  const covered = new Set(a.scenarios.flatMap((s) => s.assetIds));
  for (const as of a.assets) {
    if (as.handlesEphi && as.criticality === 'high' && !covered.has(as.id)) {
      c.issues.push({
        step: 'threats',
        ref: as.id,
        message: `${as.name} is a high-criticality ePHI asset with no risk scenario.`,
        severity: 'warning',
      });
    }
  }
  return c.result();
}

export interface SpecCoverage {
  specId: string;
  controls: string[];
  /** Best status among mapped controls. */
  state: 'covered' | 'partial' | 'gap';
}

export function specCoverage(a: Assessment): SpecCoverage[] {
  return HIPAA_SPECS.map((spec) => {
    const mapped = CONTROLS.filter((c) => c.specs.includes(spec.id)).map((c) => c.id);
    const statuses = mapped.map((id) => a.controls[id]?.status ?? null);
    const state = statuses.includes('implemented')
      ? 'covered'
      : statuses.includes('partial')
        ? 'partial'
        : 'gap';
    return { specId: spec.id, controls: mapped, state };
  });
}

export function validateControls(a: Assessment): StepResult {
  const c = new Checker('controls');
  for (const def of CONTROLS) {
    c.unit(def.id, (err) => {
      const st = a.controls[def.id];
      if (!st || !st.status) {
        err(`${def.name}: record its current status.`);
        return;
      }
      if ((st.status === 'implemented' || st.status === 'partial') && blank(st.evidence)) {
        err(`${def.name}: note the evidence (policy, report, screenshot) that shows it is in place.`);
      }
    });
  }
  for (const s of a.scenarios) {
    c.unit(s.id, (err) => {
      if (s.controlIds.length === 0 && blank(s.noControlNote)) {
        err(
          `${EVENT_BY_ID.get(s.threatEventId)?.name ?? 'A scenario'}: link the current controls, or note that none apply.`,
        );
      }
    });
  }
  for (const cov of specCoverage(a)) {
    const spec = HIPAA_SPECS.find((x) => x.id === cov.specId)!;
    if (cov.state === 'covered') continue;
    if (spec.kind === 'addressable') {
      c.unit(spec.id, (err) => {
        if (blank(a.addressable[spec.id] ?? '')) {
          err(
            `${spec.cite} ${spec.name} is addressable and not fully implemented: document whether it is reasonable and appropriate, or what equivalent measure is used (164.306(d)(3)).`,
          );
        }
      });
    } else {
      c.issues.push({
        step: 'controls',
        ref: spec.id,
        message: `${spec.cite} ${spec.name} is ${spec.kind === 'required' ? 'required' : 'a standard'} and has no fully implemented control. It should appear in the treatment plan.`,
        severity: 'warning',
      });
    }
  }
  return c.result();
}

export function validateRating(a: Assessment): StepResult {
  const c = new Checker('rating');
  for (const s of a.scenarios) {
    c.unit(s.id, (err) => {
      const name = EVENT_BY_ID.get(s.threatEventId)?.name ?? 'A scenario';
      if (!s.rating) {
        err(`${name}: rate likelihood and impact.`);
        return;
      }
      const scored = scoreScenario(a.method, s);
      if (!scored) {
        err(`${name}: rate the impact on at least one of confidentiality, integrity or availability.`);
        return;
      }
      if (scored.level >= 4 && blank(s.rating.rationale)) {
        err(`${name} is ${LEVEL_NAMES[scored.level]}: write down why, so the rating can be defended.`);
      }
    });
  }
  return c.result();
}

export function validateDetermination(a: Assessment): StepResult {
  const c = new Checker('determination');
  c.unit('ratings', (err) => {
    const unrated = a.scenarios.filter((s) => !scoreScenario(a.method, s)).length;
    if (a.scenarios.length === 0) err('There are no risk scenarios to determine.');
    else if (unrated) err(`${unrated} scenario${unrated === 1 ? ' is' : 's are'} not rated yet.`);
  });
  c.unit('tolerance', (err) => {
    if (blank(a.tolerance))
      err("Record leadership's risk tolerance: which levels must be treated and who can accept risk.");
  });
  return c.result();
}

export function validateTreatment(a: Assessment): StepResult {
  const c = new Checker('treatment');
  for (const row of requiringTreatment(a)) {
    const name = EVENT_BY_ID.get(row.scenario.threatEventId)?.name ?? 'A risk';
    c.unit(row.scenario.id, (err, warn) => {
      const t = row.treatment;
      if (!t || !t.decision) {
        err(`${name} (${LEVEL_NAMES[row.scored.level]}): choose mitigate, transfer, avoid or accept.`);
        return;
      }
      if (t.decision === 'accept') {
        if (row.scored.level === 5)
          err(`${name}: Very high risks cannot be accepted under Cedarline policy.`);
        if (blank(t.justification)) err(`${name}: explain why accepting this risk is reasonable.`);
        if (blank(t.approver)) err(`${name}: name the leader who accepted the risk.`);
        return;
      }
      if (blank(t.plan)) err(`${name}: describe the planned action.`);
      if (blank(t.owner)) err(`${name}: assign an owner.`);
      if (!t.dueDate || !isISODate(t.dueDate)) err(`${name}: set a due date.`);
      if (t.status === 'blocked' && blank(t.blockedReason)) err(`${name}: say what is blocking it.`);
      if (t.status === 'done' && !t.completedOn) err(`${name}: record when it was completed.`);
      if (t.targetLevel !== null && t.targetLevel >= row.scored.level && needsWork(t)) {
        warn(`${name}: the target level is not lower than the current ${LEVEL_NAMES[row.scored.level]}.`);
      }
    });
  }
  return c.result();
}

export const SIGN_ROLES = [
  { role: 'security-officer', label: 'Security official' },
  { role: 'executive', label: 'Executive sponsor' },
] as const;

export function validateReport(a: Assessment, earlier: StepResult[]): StepResult {
  const c = new Checker('report');
  c.unit('steps', (err) => {
    const open = earlier.filter((r) => !r.complete).map((r) => STEP_NAMES[r.step]);
    if (open.length) err(`Finish these steps before sign-off: ${open.join(', ')}.`);
  });
  for (const { role, label } of SIGN_ROLES) {
    c.unit(role, (err) => {
      const s = a.signOffs.find((x) => x.role === role);
      if (!s || blank(s.name)) err(`${label} has not signed.`);
      else if (!isISODate(s.signedOn)) err(`${label}: the signature date is not valid.`);
    });
  }
  return c.result();
}

export function validateAll(a: Assessment): Record<StepId, StepResult> {
  const earlier = [
    validateScope(a),
    validateAssets(a),
    validateThreats(a),
    validateControls(a),
    validateRating(a),
    validateDetermination(a),
    validateTreatment(a),
  ];
  const report = validateReport(a, earlier);
  const all = [...earlier, report];
  return Object.fromEntries(STEPS.map((s, i) => [s, all[i]!])) as Record<StepId, StepResult>;
}

/** Overall completion, 0 to 100, weighting every step equally. */
export function overallProgress(results: Record<StepId, StepResult>): number {
  const parts = STEPS.map((s) => {
    const r = results[s];
    if (r.complete) return 1;
    return r.total === 0 ? 0 : Math.min(r.done / r.total, 0.99);
  });
  return Math.floor((parts.reduce((x, y) => x + y, 0) / STEPS.length) * 100);
}

/** The step to resume at: the first incomplete one, or the report when everything is done. */
export function resumeStep(results: Record<StepId, StepResult>): StepId {
  return STEPS.find((s) => !results[s].complete) ?? 'report';
}

/** Ready to finalize: every step complete, including both signatures. */
export function canFinalize(results: Record<StepId, StepResult>): boolean {
  return STEPS.every((s) => results[s].complete);
}
