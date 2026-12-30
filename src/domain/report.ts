import { compareAssessments, type Comparison } from './compare';
import { formatDate } from './dates';
import {
  CONTROL_BY_ID,
  EVENT_BY_ID,
  HIPAA_SPECS,
  LOCATION_BY_CODE,
  SOURCE_BY_ID,
  VULN_BY_ID,
  locationName,
} from './library';
import {
  LEVEL_NAMES,
  METHODS,
  OVERALL_LIKELIHOOD,
  compareScored,
  heatMap,
  levelCounts,
  matrixGrid,
  scoreScenario,
  type ScoredRisk,
} from './risk';
import {
  DECISION_NAMES,
  planSummary,
  requiringTreatment,
  timing,
  type PlanSummary,
  type Timing,
} from './treatment';
import type { Assessment, Decision, ISODate, Issue, Level, TreatmentStatus } from './types';
import { SIGN_ROLES, specCoverage, validateAll } from './validation';

export type SectionId =
  | 'summary'
  | 'scope'
  | 'methodology'
  | 'assets'
  | 'findings'
  | 'heatmap'
  | 'comparison'
  | 'controls'
  | 'treatment'
  | 'signoff';

export const SECTION_TITLES: Record<SectionId, string> = {
  summary: 'Executive summary',
  scope: 'Scope',
  methodology: 'Methodology',
  assets: 'Asset inventory',
  findings: 'Findings',
  heatmap: 'Risk heat map',
  comparison: 'Change since the last assessment',
  controls: 'Security Rule coverage',
  treatment: 'Risk treatment plan',
  signoff: 'Sign-off',
};

const SECTION_ORDER: SectionId[] = [
  'summary',
  'scope',
  'methodology',
  'assets',
  'findings',
  'heatmap',
  'comparison',
  'controls',
  'treatment',
  'signoff',
];

export interface FindingRow {
  id: string;
  rank: number;
  event: string;
  source: string;
  vulnerability: string;
  assets: string[];
  controls: string[];
  cia: string;
  scored: ScoredRisk;
  rationale: string;
  decision: Decision | null;
}

export interface TreatmentRow {
  id: string;
  event: string;
  level: Level;
  decision: Decision | null;
  action: string;
  owner: string;
  dueDate: ISODate | '';
  status: TreatmentStatus | null;
  timing: Timing | null;
  daysOverdue: number;
  targetLevel: Level | null;
  carriedFrom: string;
}

export interface Report {
  meta: {
    title: string;
    organization: string;
    period: string;
    assessor: string;
    securityOfficer: string;
    status: 'Draft' | 'Final';
    preparedOn: string;
    method: string;
  };
  sections: { id: SectionId; number: number; title: string }[];
  summary: { paragraphs: string[]; figures: { label: string; value: string }[]; topRisks: FindingRow[] };
  scope: {
    locations: string[];
    systems: {
      name: string;
      purpose: string;
      ephi: string;
      hosting: string;
      owner: string;
      vendor: string;
    }[];
    flows: { from: string; to: string; data: string; channel: string; encrypted: string; baa: string }[];
    notes: string;
  };
  methodology: {
    process: string[];
    method: string;
    methodDescription: string;
    likelihoodGrid: Level[][];
    riskGrid: Level[][];
    threshold: Level;
    tolerance: string;
    references: string[];
  };
  assets: {
    name: string;
    type: string;
    locations: string;
    ephi: string;
    records: number;
    owner: string;
    criticality: string;
  }[];
  findings: FindingRow[];
  unrated: string[];
  heatmap: number[][];
  comparison: Comparison | null;
  controls: {
    coverage: { cite: string; name: string; kind: string; state: string; controls: string[]; note: string }[];
    gaps: number;
  };
  treatment: { rows: TreatmentRow[]; summary: PlanSummary };
  signoff: {
    statement: string;
    signatures: { label: string; name: string; title: string; signedOn: string }[];
  };
  /** Errors that keep this report a draft. Empty when final. */
  openIssues: Issue[];
}

export const REFERENCES = [
  '45 CFR 164.308(a)(1)(ii)(A), risk analysis, and 164.308(a)(1)(ii)(B), risk management',
  '45 CFR 164.306, security standards: general rules, including addressable specifications',
  'NIST SP 800-30 Rev. 1, Guide for Conducting Risk Assessments (2012)',
  'NIST SP 800-66 Rev. 2, Implementing the HIPAA Security Rule: A Cybersecurity Resource Guide (2024)',
  'HHS Office for Civil Rights, Guidance on Risk Analysis Requirements under the HIPAA Security Rule (2010)',
];

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** "a, b and c" */
export function listJoin(items: string[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

const ASSET_TYPE_NAMES: Record<string, string> = {
  application: 'Application',
  server: 'Server',
  endpoint: 'Endpoint',
  mobile: 'Mobile',
  network: 'Network',
  'cloud-service': 'Cloud service',
  'medical-device': 'Medical device',
  backup: 'Backup',
  paper: 'Paper',
};

const CIA = (r: { c: number; i: number; a: number }) =>
  [r.c ? 'C' : '', r.i ? 'I' : '', r.a ? 'A' : ''].filter(Boolean).join(' ');

export function findings(a: Assessment): { rows: FindingRow[]; unrated: string[] } {
  const assetName = new Map(a.assets.map((x) => [x.id, x.name]));
  const scored = a.scenarios
    .map((s) => ({ s, sc: scoreScenario(a.method, s) }))
    .filter((x): x is { s: (typeof a.scenarios)[number]; sc: ScoredRisk } => x.sc !== null)
    .sort((x, y) => compareScored(x.sc, y.sc) || x.s.id.localeCompare(y.s.id));
  const rows = scored.map(({ s, sc }, i) => ({
    id: s.id,
    rank: i + 1,
    event: EVENT_BY_ID.get(s.threatEventId)?.name ?? s.threatEventId,
    source: SOURCE_BY_ID.get(s.sourceId)?.name ?? s.sourceId,
    vulnerability: VULN_BY_ID.get(s.vulnerabilityId)?.name ?? s.vulnerabilityId,
    assets: s.assetIds.map((id) => assetName.get(id) ?? id),
    controls: s.controlIds.map((id) => CONTROL_BY_ID.get(id)?.name ?? id),
    cia: CIA(s.rating!.impact),
    scored: sc,
    rationale: s.rating!.rationale,
    decision: sc.level >= a.threshold ? (a.treatments[s.id]?.decision ?? null) : null,
  }));
  const unrated = a.scenarios.filter((s) => !scoreScenario(a.method, s)).map((s) => s.id);
  return { rows, unrated };
}

function summaryParagraphs(
  a: Assessment,
  rows: FindingRow[],
  unrated: number,
  comparison: Comparison | null,
  plan: PlanSummary,
): string[] {
  const s = a.scope;
  const out: string[] = [];
  out.push(
    `${s.organization} assessed the risks to the confidentiality, integrity and availability of electronic protected health information (ePHI) across ${plural(s.locations.length, 'location')}, ${plural(s.systems.length, 'system')} and ${plural(a.assets.length, 'asset')}, as required by 45 CFR 164.308(a)(1)(ii)(A). The assessment covered ${formatDate(s.periodStart)} to ${formatDate(s.periodEnd)}.`,
  );
  const counts = levelCounts(rows.map((r) => r.scored.level));
  const parts = ([5, 4, 3, 2, 1] as Level[]).map(
    (l) => `${counts[l]} ${counts[l] === 1 ? 'is' : 'are'} ${LEVEL_NAMES[l]}`,
  );
  // Only the first verb carries "is/are"; the rest read as a list.
  const levelList = listJoin(parts.map((p, i) => (i === 0 ? p : p.replace(/ (is|are) /, ' '))));
  out.push(
    rows.length
      ? `Of ${plural(rows.length, 'rated risk scenario')}, ${levelList}.${unrated ? ` ${plural(unrated, 'scenario')} ${unrated === 1 ? 'is' : 'are'} not rated yet.` : ''}`
      : 'No risk scenarios have been rated yet.',
  );
  if (comparison) {
    const c = comparison.counts;
    const before = comparison.priorLevels[4] + comparison.priorLevels[5];
    const after = comparison.currentLevels[4] + comparison.currentLevels[5];
    out.push(
      `Compared with the ${comparison.priorYear} assessment, ${c.up} went up, ${c.down} went down, ${c.new} ${c.new === 1 ? 'is' : 'are'} new and ${c.closed} ${c.closed === 1 ? 'is' : 'are'} no longer assessed. Risks rated High or Very high went from ${before} to ${after}.`,
    );
  }
  const undecided = plan.required - plan.decided;
  const d = plan.byDecision;
  let treat = `${plural(plan.required, 'risk')} at or above ${LEVEL_NAMES[a.threshold]} need a treatment decision.`;
  if (plan.required === 1) treat = treat.replace(' need ', ' needs ');
  if (plan.decided) {
    treat += ` ${d.mitigate} will be mitigated, ${d.transfer} transferred, ${d.avoid} avoided and ${d.accept} accepted by leadership.`;
  }
  if (undecided) treat += ` ${undecided} still ${undecided === 1 ? 'has' : 'have'} no decision.`;
  treat +=
    plan.overdue > 0
      ? ` ${plural(plan.overdue, 'treatment item')} ${plan.overdue === 1 ? 'is' : 'are'} past due.`
      : ' No treatment item is past due.';
  out.push(treat);
  return out;
}

export function buildReport(a: Assessment, prior: Assessment | null, today: ISODate): Report {
  const results = validateAll(a);
  const final = a.status === 'final';
  const { rows, unrated } = findings(a);
  const comparison = prior ? compareAssessments(prior, a) : null;
  const plan = planSummary(a, today);
  const coverage = specCoverage(a);
  const sections = SECTION_ORDER.filter((id) => id !== 'comparison' || comparison).map((id, i) => ({
    id,
    number: i + 1,
    title: SECTION_TITLES[id],
  }));

  const findingById = new Map(rows.map((r) => [r.id, r]));
  const treatmentRows: TreatmentRow[] = requiringTreatment(a).map(({ scenario, scored, treatment: t }) => {
    const tm = t && t.decision ? timing(t, today) : null;
    return {
      id: scenario.id,
      event: findingById.get(scenario.id)?.event ?? scenario.threatEventId,
      level: scored.level,
      decision: t?.decision ?? null,
      action: t ? (t.decision === 'accept' ? t.justification : t.plan) : '',
      owner: t ? (t.decision === 'accept' ? t.approver : t.owner) : '',
      dueDate: t && t.decision !== 'accept' ? t.dueDate : '',
      status: t && t.decision && t.decision !== 'accept' ? t.status : null,
      timing: tm && tm.timing !== 'not-applicable' ? tm.timing : null,
      daysOverdue: tm?.daysOverdue ?? 0,
      targetLevel: t?.targetLevel ?? null,
      carriedFrom: t?.carriedFrom ?? '',
    };
  });

  return {
    meta: {
      title: a.title,
      organization: a.scope.organization,
      period: `${formatDate(a.scope.periodStart)} to ${formatDate(a.scope.periodEnd)}`,
      assessor: a.scope.assessor,
      securityOfficer: a.scope.securityOfficer,
      status: final ? 'Final' : 'Draft',
      preparedOn: formatDate(final && a.finalizedOn ? a.finalizedOn : today),
      method: METHODS[a.method].name,
    },
    sections,
    summary: {
      paragraphs: summaryParagraphs(a, rows, unrated.length, comparison, plan),
      figures: [
        { label: 'Risk scenarios', value: String(a.scenarios.length) },
        { label: 'High or Very high', value: String(rows.filter((r) => r.scored.level >= 4).length) },
        { label: 'Need treatment', value: String(plan.required) },
        { label: 'Items past due', value: String(plan.overdue) },
      ],
      topRisks: rows.filter((r) => r.scored.level >= 4).slice(0, 5),
    },
    scope: {
      locations: a.scope.locations.map((c) => {
        const l = LOCATION_BY_CODE.get(c);
        return l ? `${locationName(c)}, ${l.state}` : c;
      }),
      systems: a.scope.systems.map((s) => ({
        name: s.name,
        purpose: s.purpose,
        ephi: listJoin(s.ephi),
        hosting: s.hosting,
        owner: s.owner,
        vendor: s.vendor,
      })),
      flows: a.scope.flows.map((f) => ({
        from: f.from,
        to: f.to,
        data: f.data,
        channel: f.channel,
        encrypted: f.encrypted === 'yes' ? 'Yes' : f.encrypted === 'no' ? 'No' : 'Unknown',
        baa: f.baa === 'yes' ? 'Yes' : f.baa === 'no' ? 'No' : 'Internal',
      })),
      notes: a.scope.notes,
    },
    methodology: {
      process: [
        'Define the scope: locations, systems that create, receive, maintain or transmit ePHI, and how ePHI flows.',
        'Inventory the assets that store, process or transmit ePHI, with owners and criticality.',
        'Identify threat sources and threat events (NIST SP 800-30 Rev. 1, Appendices D and E) and the vulnerabilities and predisposing conditions they could exploit (Appendix F).',
        'Record the current security controls and map them to the HIPAA Security Rule specifications.',
        'Rate, for each threat and vulnerability pair, the likelihood of initiation or occurrence, the likelihood of adverse impact given current controls, and the impact on confidentiality, integrity and availability.',
        'Determine the level of risk and compare it with the previous assessment.',
        'Decide how to treat each risk at or above the threshold, with an owner and a due date (164.308(a)(1)(ii)(B)).',
      ],
      method: METHODS[a.method].name,
      methodDescription: METHODS[a.method].description,
      likelihoodGrid: OVERALL_LIKELIHOOD.map((r) => [...r]),
      riskGrid: matrixGrid(a.method),
      threshold: a.threshold,
      tolerance: a.tolerance,
      references: REFERENCES,
    },
    assets: a.assets.map((x) => ({
      name: x.name,
      type: ASSET_TYPE_NAMES[x.type] ?? x.type,
      locations: x.locations.length === LOCATION_BY_CODE.size ? 'All locations' : x.locations.join(', '),
      ephi: x.handlesEphi ? 'Yes' : 'No',
      records: x.records,
      owner: x.owner,
      criticality: x.criticality[0]!.toUpperCase() + x.criticality.slice(1),
    })),
    findings: rows,
    unrated,
    heatmap: heatMap(rows.map((r) => r.scored)),
    comparison,
    controls: {
      coverage: coverage.map((cv) => {
        const spec = HIPAA_SPECS.find((s) => s.id === cv.specId)!;
        return {
          cite: spec.cite,
          name: spec.name,
          kind: spec.kind[0]!.toUpperCase() + spec.kind.slice(1),
          state: cv.state === 'covered' ? 'Implemented' : cv.state === 'partial' ? 'Partial' : 'Gap',
          controls: cv.controls.map((id) => CONTROL_BY_ID.get(id)?.name ?? id),
          note: a.addressable[spec.id] ?? '',
        };
      }),
      gaps: coverage.filter((c) => c.state !== 'covered').length,
    },
    treatment: { rows: treatmentRows, summary: plan },
    signoff: {
      statement: `We have reviewed this security risk assessment and its risk treatment plan. Risks marked as accepted in the plan are accepted on behalf of ${a.scope.organization}. The assessment will be reviewed again within twelve months, or sooner after a significant change to the environment.`,
      signatures: SIGN_ROLES.map(({ role, label }) => {
        const s = a.signOffs.find((x) => x.role === role);
        return {
          label,
          name: s?.name ?? '',
          title: s?.title ?? '',
          signedOn: s ? formatDate(s.signedOn) : '',
        };
      }),
    },
    openIssues: final
      ? []
      : Object.values(results)
          .flatMap((r) => r.issues)
          .filter((i) => i.severity === 'error'),
  };
}

export { DECISION_NAMES };
