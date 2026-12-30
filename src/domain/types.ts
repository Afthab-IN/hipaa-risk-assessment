/**
 * Core types for a HIPAA Security Risk Assessment (SRA).
 *
 * Vocabulary follows NIST SP 800-30 Rev. 1: threat sources initiate threat events, which exploit
 * vulnerabilities or predisposing conditions; likelihood and impact combine into a level of risk.
 */

/** The five-step qualitative scale used throughout NIST SP 800-30 Rev. 1 (Very Low to Very High). */
export type Level = 1 | 2 | 3 | 4 | 5;
export const LEVELS: readonly Level[] = [1, 2, 3, 4, 5];

/** ISO calendar date, YYYY-MM-DD, in the assessor's local time. */
export type ISODate = string;

export type LocationCode = 'AVL' | 'CLT' | 'DUR' | 'GSP' | 'TYS' | 'ROA' | 'CHA' | 'SPA' | 'BOO' | 'RCM';

export interface Location {
  code: LocationCode;
  name: string;
  state: string;
  kind: 'hq' | 'clinic' | 'remote';
}

/** What a system does with ePHI, using the words of 45 CFR 164.306(a)(1). */
export type EphiUse = 'creates' | 'receives' | 'maintains' | 'transmits';
export const EPHI_USES: readonly EphiUse[] = ['creates', 'receives', 'maintains', 'transmits'];

export type Hosting = 'on-premises' | 'cloud' | 'vendor-hosted' | 'hybrid';

export interface ScopedSystem {
  id: string;
  name: string;
  purpose: string;
  ephi: EphiUse[];
  hosting: Hosting;
  owner: string;
  /** Vendor or business associate that runs it, if any. */
  vendor: string;
}

export type YesNoUnknown = 'yes' | 'no' | 'unknown';

export interface DataFlow {
  id: string;
  from: string;
  to: string;
  data: string;
  channel: string;
  encrypted: YesNoUnknown;
  /** Whether a business associate agreement covers the receiving party. 'n/a' for internal flows. */
  baa: 'yes' | 'no' | 'n/a';
}

export interface Scope {
  organization: string;
  periodStart: ISODate;
  periodEnd: ISODate;
  assessor: string;
  securityOfficer: string;
  locations: LocationCode[];
  systems: ScopedSystem[];
  flows: DataFlow[];
  notes: string;
}

export type AssetType =
  | 'application'
  | 'server'
  | 'endpoint'
  | 'mobile'
  | 'network'
  | 'cloud-service'
  | 'medical-device'
  | 'backup'
  | 'paper';

export type Criticality = 'low' | 'moderate' | 'high';

export interface Asset {
  id: string;
  name: string;
  type: AssetType;
  /** The scoped system this asset belongs to, if any. */
  systemId: string;
  locations: LocationCode[];
  handlesEphi: boolean;
  /** Approximate number of patient records stored or reachable. 0 when unknown or none. */
  records: number;
  owner: string;
  criticality: Criticality;
}

export type ThreatSourceType = 'adversarial' | 'accidental' | 'structural' | 'environmental';

export interface ThreatSource {
  id: string;
  type: ThreatSourceType;
  name: string;
  description: string;
}

export interface ThreatEvent {
  id: string;
  name: string;
  description: string;
  /** Threat sources that typically initiate this event. */
  sources: string[];
}

export type VulnerabilityKind = 'vulnerability' | 'predisposing';
export type SafeguardType = 'administrative' | 'physical' | 'technical';

export interface Vulnerability {
  id: string;
  name: string;
  kind: VulnerabilityKind;
  category: SafeguardType | 'environmental';
  description: string;
}

/** HIPAA Security Rule implementation specification or standard (45 CFR Part 164 Subpart C). */
export interface HipaaSpec {
  id: string;
  cite: string;
  name: string;
  safeguard: SafeguardType | 'organizational';
  kind: 'required' | 'addressable' | 'standard';
}

export interface ControlDef {
  id: string;
  name: string;
  safeguard: SafeguardType;
  description: string;
  /** HipaaSpec ids this control helps satisfy. */
  specs: string[];
}

export type ControlStatus = 'implemented' | 'partial' | 'planned' | 'not-implemented' | 'not-applicable';
export const CONTROL_STATUSES: readonly ControlStatus[] = [
  'implemented',
  'partial',
  'planned',
  'not-implemented',
  'not-applicable',
];

export interface ControlState {
  status: ControlStatus | null;
  evidence: string;
  owner: string;
}

/** CIA impact ratings. 0 means the objective is not affected. */
export interface ImpactRating {
  c: Level | 0;
  i: Level | 0;
  a: Level | 0;
}

export interface Rating {
  /** Likelihood of threat event initiation (adversarial) or occurrence (non-adversarial). */
  initiation: Level;
  /** Likelihood the event results in adverse impact, given predisposing conditions and current controls. */
  adverse: Level;
  impact: ImpactRating;
  rationale: string;
}

/** One threat-vulnerability pair applied to a set of assets: a row in the risk register. */
export interface RiskScenario {
  id: string;
  threatEventId: string;
  sourceId: string;
  vulnerabilityId: string;
  assetIds: string[];
  controlIds: string[];
  /** Required when no current control applies, to show that was a decision and not an omission. */
  noControlNote: string;
  rating: Rating | null;
}

export type Decision = 'mitigate' | 'accept' | 'transfer' | 'avoid';
export const DECISIONS: readonly Decision[] = ['mitigate', 'transfer', 'avoid', 'accept'];

export type TreatmentStatus = 'not-started' | 'in-progress' | 'blocked' | 'done';
export const TREATMENT_STATUSES: readonly TreatmentStatus[] = [
  'not-started',
  'in-progress',
  'blocked',
  'done',
];

export interface Milestone {
  id: string;
  text: string;
  done: boolean;
}

export interface Treatment {
  scenarioId: string;
  decision: Decision | null;
  plan: string;
  owner: string;
  dueDate: ISODate | '';
  status: TreatmentStatus;
  milestones: Milestone[];
  /** Expected risk level once the plan is done. */
  targetLevel: Level | null;
  /** Accept only: why the residual risk is tolerable. */
  justification: string;
  /** Accept only: who accepted the risk. */
  approver: string;
  blockedReason: string;
  completedOn: ISODate | '';
  /** Set when this item continues an open item from an earlier assessment. */
  carriedFrom: string;
}

export type SignRole = 'security-officer' | 'executive';

export interface SignOff {
  role: SignRole;
  name: string;
  title: string;
  signedOn: ISODate;
}

export type MatrixId = 'nist-800-30' | 'score-bands';

export const STEPS = [
  'scope',
  'assets',
  'threats',
  'controls',
  'rating',
  'determination',
  'treatment',
  'report',
] as const;
export type StepId = (typeof STEPS)[number];

export interface Assessment {
  id: string;
  year: number;
  title: string;
  status: 'draft' | 'final';
  method: MatrixId;
  /** Risks at or above this level need a treatment decision. */
  threshold: Level;
  /** Leadership's risk tolerance statement, recorded in the methodology. */
  tolerance: string;
  scope: Scope;
  assets: Asset[];
  scenarios: RiskScenario[];
  controls: Record<string, ControlState>;
  /** Documented decision for addressable specifications with no implemented control (164.306(d)(3)). */
  addressable: Record<string, string>;
  treatments: Record<string, Treatment>;
  signOffs: SignOff[];
  priorId: string;
  currentStep: StepId;
  createdAt: string;
  updatedAt: string;
  finalizedOn: ISODate | '';
}

export interface Issue {
  step: StepId;
  /** The record the issue is about (system, asset, scenario, control id), when there is one. */
  ref?: string;
  message: string;
  severity: 'error' | 'warning';
}
