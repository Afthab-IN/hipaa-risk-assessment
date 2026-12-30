import { describe, expect, it } from 'vitest';
import { makeAssessment, mitigation, rate, scenario } from './fixtures.test-helpers';
import { CONTROLS } from './library';
import type { Assessment } from './types';
import {
  canFinalize,
  overallProgress,
  resumeStep,
  specCoverage,
  validateAll,
  validateAssets,
  validateControls,
  validateDetermination,
  validateRating,
  validateReport,
  validateScope,
  validateThreats,
  validateTreatment,
} from './validation';

const errors = (r: { issues: { severity: string; message: string }[] }) =>
  r.issues.filter((i) => i.severity === 'error').map((i) => i.message);
const warnings = (r: { issues: { severity: string; message: string }[] }) =>
  r.issues.filter((i) => i.severity === 'warning').map((i) => i.message);

describe('the fixture', () => {
  it('is complete up to sign-off', () => {
    const all = validateAll(makeAssessment());
    for (const step of [
      'scope',
      'assets',
      'threats',
      'controls',
      'rating',
      'determination',
      'treatment',
    ] as const) {
      expect(errors(all[step]), step).toEqual([]);
    }
    expect(all.report.complete).toBe(false);
    expect(resumeStep(all)).toBe('report');
    expect(canFinalize(all)).toBe(false);
  });
});

describe('scope', () => {
  it('requires people, a valid period, locations, systems and flows', () => {
    const a = makeAssessment();
    a.scope.assessor = ' ';
    a.scope.periodStart = '2026-12-31';
    a.scope.periodEnd = '2026-01-01';
    a.scope.locations = [];
    a.scope.flows = [];
    const r = validateScope(a);
    expect(errors(r)).toEqual([
      'The assessment period ends before it starts.',
      'Name the person leading the assessment.',
      'Select at least one location in scope.',
      'Map at least one ePHI data flow.',
    ]);
    expect(r.complete).toBe(false);
  });

  it('rejects impossible dates', () => {
    const a = makeAssessment();
    a.scope.periodEnd = '2026-02-30';
    expect(errors(validateScope(a))).toContain('Enter the assessment period start and end dates.');
  });

  it('checks each system and flow, and only warns about unencrypted flows or missing BAAs', () => {
    const a = makeAssessment();
    a.scope.systems[0]!.owner = '';
    a.scope.systems[0]!.ephi = [];
    a.scope.flows.push({
      id: 'F-2',
      from: 'Front desk',
      to: 'Specialist',
      data: 'Referral',
      channel: 'Fax',
      encrypted: 'no',
      baa: 'no',
    });
    a.scope.flows.push({
      id: 'F-3',
      from: 'A',
      to: 'B',
      data: 'X',
      channel: '',
      encrypted: 'unknown',
      baa: 'n/a',
    });
    const r = validateScope(a);
    expect(errors(r)).toEqual([
      'EHR has no owner.',
      'EHR: say whether it creates, receives, maintains or transmits ePHI.',
      'A to B: name the channel (for example SFTP, HTTPS API, fax).',
      'A to B: confirm whether the flow is encrypted in transit.',
    ]);
    expect(warnings(r)).toHaveLength(2);
    // units: organization, period, people, locations, systems, S-1, flows, F-1, F-2, F-3
    expect(r.total).toBe(10);
    expect(r.done).toBe(8);
  });
});

describe('assets', () => {
  it('needs an asset for every scoped system and an owner and location for each asset', () => {
    const a = makeAssessment();
    a.scope.systems.push({ ...a.scope.systems[0]!, id: 'S-2', name: 'Billing' });
    a.assets[0]!.owner = '';
    a.assets[0]!.locations = [];
    expect(errors(validateAssets(a))).toEqual([
      'Billing has no asset in the inventory.',
      'EHR tenant has no owner.',
      'EHR tenant: pick where it is used.',
    ]);
  });

  it('flags assets tied to removed systems and warns about locations outside scope', () => {
    const a = makeAssessment();
    a.assets.push({
      ...a.assets[0]!,
      id: 'A-2',
      name: 'Old app',
      systemId: 'S-9',
      locations: ['CLT'],
      records: 0,
    });
    const r = validateAssets(a);
    expect(errors(r)).toEqual(['Old app points to a system that is no longer in scope.']);
    expect(warnings(r)).toEqual([
      'Old app is used at CLT, which is not in scope.',
      'Old app: estimate how many patient records it holds or reaches.',
    ]);
  });
});

describe('threats and vulnerabilities', () => {
  it('needs complete pairs, no duplicates and no removed assets', () => {
    const a = makeAssessment();
    a.scenarios.push(scenario('RS-03')); // same pair as RS-01
    a.scenarios.push(
      scenario('RS-04', { threatEventId: 'TE-SNOOP', vulnerabilityId: 'V-NOPE', assetIds: ['A-9'] }),
    );
    a.scenarios.push(
      scenario('RS-05', { threatEventId: 'TE-DEVICE', vulnerabilityId: 'V-FDE', assetIds: [] }),
    );
    expect(errors(validateThreats(a))).toEqual([
      'Phishing leads to a compromised mailbox pairs the same threat and vulnerability twice. Merge them.',
      'Records viewed without a job need: pick the vulnerability.',
      'Records viewed without a job need lists an asset that was removed.',
      'Laptop or phone with ePHI is lost or stolen: select the assets it affects.',
    ]);
  });

  it('warns when a high-criticality ePHI asset has no scenario', () => {
    const a = makeAssessment();
    a.assets.push({ ...a.assets[0]!, id: 'A-2', name: 'Portal' });
    expect(warnings(validateThreats(a))).toEqual([
      'Portal is a high-criticality ePHI asset with no risk scenario.',
    ]);
  });
});

describe('current controls', () => {
  it('needs a status for every control and evidence for implemented or partial ones', () => {
    const a = makeAssessment();
    a.controls['CTL-MFA'] = { status: null, evidence: '', owner: '' };
    a.controls['CTL-EDR'] = { status: 'partial', evidence: ' ', owner: '' };
    a.controls['CTL-ENVMON'] = { status: 'not-implemented', evidence: '', owner: '' };
    const r = validateControls(a);
    expect(errors(r)).toEqual([
      'Endpoint detection and response: note the evidence (policy, report, screenshot) that shows it is in place.',
      'Multi-factor authentication: record its current status.',
      // MFA is the only control mapped to log-in monitoring, so the addressable spec now needs a decision too.
      '164.308(a)(5)(ii)(C) Log-in monitoring is addressable and not fully implemented: document whether it is reasonable and appropriate, or what equivalent measure is used (164.306(d)(3)).',
    ]);
  });

  it('needs linked controls or a note for every scenario', () => {
    const a = makeAssessment();
    a.scenarios[0]!.controlIds = [];
    expect(errors(validateControls(a))).toEqual([
      'Phishing leads to a compromised mailbox: link the current controls, or note that none apply.',
    ]);
    a.scenarios[0]!.noControlNote = 'No safeguard exists today; see treatment plan.';
    expect(errors(validateControls(a))).toEqual([]);
  });

  it('requires a documented decision for addressable specs that are not implemented (164.306(d)(3))', () => {
    const a = makeAssessment();
    a.controls['CTL-FDE'] = { status: 'partial', evidence: '41 of 46', owner: '' };
    a.controls['CTL-MDM'] = { status: 'planned', evidence: '', owner: '' };
    const cov = specCoverage(a).find((c) => c.specId === 'ENCREST')!;
    expect(cov).toEqual({ specId: 'ENCREST', controls: ['CTL-FDE', 'CTL-MDM'], state: 'partial' });
    expect(
      errors(validateControls(a)).some((m) =>
        m.startsWith('164.312(a)(2)(iv) Encryption and decryption is addressable'),
      ),
    ).toBe(true);
    a.addressable.ENCREST = 'Reasonable; rollout under way.';
    expect(errors(validateControls(a))).toEqual([]);
  });

  it('only warns when a required spec has no implemented control, so it lands in the treatment plan', () => {
    const a = makeAssessment();
    a.controls['CTL-BACKUP'] = { status: 'partial', evidence: 'File server only', owner: '' };
    const r = validateControls(a);
    expect(errors(r)).toEqual([]);
    expect(warnings(r)).toEqual([
      '164.308(a)(7)(ii)(A) Data backup plan is required and has no fully implemented control. It should appear in the treatment plan.',
    ]);
  });

  it('counts a spec as covered when any one mapped control is implemented', () => {
    const a = makeAssessment();
    a.controls['CTL-TLS'] = { status: 'not-implemented', evidence: '', owner: '' };
    expect(specCoverage(a).find((c) => c.specId === 'ENCTRANS')!.state).toBe('covered'); // email protection still implemented
    expect(specCoverage(a).every((c) => c.controls.length > 0)).toBe(true);
    expect(CONTROLS.every((c) => c.specs.length > 0)).toBe(true);
  });
});

describe('likelihood and impact', () => {
  it('needs every scenario rated, with an impact and a rationale for High and above', () => {
    const a = makeAssessment();
    a.scenarios[0]!.rating = rate(5, 4, { c: 4 }, '  ');
    a.scenarios[1]!.rating = null;
    a.scenarios.push(
      scenario('RS-03', { threatEventId: 'TE-SNOOP', vulnerabilityId: 'V-RBAC', rating: rate(2, 2, {}) }),
    );
    expect(errors(validateRating(a))).toEqual([
      'Phishing leads to a compromised mailbox is High: write down why, so the rating can be defended.',
      'Ransomware encrypts servers and workstations: rate likelihood and impact.',
      'Records viewed without a job need: rate the impact on at least one of confidentiality, integrity or availability.',
    ]);
  });

  it('does not require a rationale below High', () => {
    const a = makeAssessment();
    a.scenarios[1]!.rating = rate(3, 3, { c: 3 }, '');
    expect(errors(validateRating(a))).toEqual([]);
  });
});

describe('risk determination', () => {
  it('needs all ratings and a tolerance statement', () => {
    const a = makeAssessment({ tolerance: '' });
    a.scenarios[1]!.rating = null;
    expect(errors(validateDetermination(a))).toEqual([
      '1 scenario is not rated yet.',
      "Record leadership's risk tolerance: which levels must be treated and who can accept risk.",
    ]);
  });
});

describe('treatment plan', () => {
  it('only asks for decisions on risks at or above the threshold', () => {
    const a = makeAssessment({ treatments: {} });
    expect(errors(validateTreatment(a))).toEqual([
      'Phishing leads to a compromised mailbox (High): choose mitigate, transfer, avoid or accept.',
    ]);
    a.threshold = 5;
    expect(errors(validateTreatment(a))).toEqual([]);
  });

  it('needs plan, owner and due date to mitigate', () => {
    const a = makeAssessment({
      treatments: { 'RS-01': mitigation('RS-01', { plan: '', owner: '', dueDate: '2026-13-01' }) },
    });
    expect(errors(validateTreatment(a))).toEqual([
      'Phishing leads to a compromised mailbox: describe the planned action.',
      'Phishing leads to a compromised mailbox: assign an owner.',
      'Phishing leads to a compromised mailbox: set a due date.',
    ]);
  });

  it('needs a justification and approver to accept, and forbids accepting Very high', () => {
    const a = makeAssessment({
      treatments: { 'RS-01': mitigation('RS-01', { decision: 'accept', justification: '', approver: '' }) },
    });
    expect(errors(validateTreatment(a))).toHaveLength(2);
    a.scenarios[0]!.rating = rate(5, 5, { c: 5 }, 'Worst case');
    a.treatments['RS-01'] = mitigation('RS-01', {
      decision: 'accept',
      justification: 'Cost',
      approver: 'COO',
    });
    expect(errors(validateTreatment(a))).toEqual([
      'Phishing leads to a compromised mailbox: Very high risks cannot be accepted under Cedarline policy.',
    ]);
  });

  it('needs a reason when blocked, and warns when the target is not lower', () => {
    const a = makeAssessment({
      treatments: { 'RS-01': mitigation('RS-01', { status: 'blocked', blockedReason: '', targetLevel: 4 }) },
    });
    const r = validateTreatment(a);
    expect(errors(r)).toEqual(['Phishing leads to a compromised mailbox: say what is blocking it.']);
    expect(warnings(r)).toEqual([
      'Phishing leads to a compromised mailbox: the target level is not lower than the current High.',
    ]);
  });
});

describe('report and progress', () => {
  const signed = (a: Assessment): Assessment => ({
    ...a,
    signOffs: [
      { role: 'security-officer', name: 'Ben Okoro', title: 'Security Official', signedOn: '2026-12-30' },
      { role: 'executive', name: 'Ivy Chen', title: 'COO', signedOn: '2026-12-30' },
    ],
  });

  it('lists the unfinished steps and missing signatures', () => {
    const a = makeAssessment({ tolerance: '' });
    const all = validateAll(a);
    expect(errors(all.report)).toEqual([
      'Finish these steps before sign-off: Risk determination.',
      'Security official has not signed.',
      'Executive sponsor has not signed.',
    ]);
    expect(resumeStep(all)).toBe('determination');
  });

  it('is complete with both signatures and every step done', () => {
    const all = validateAll(signed(makeAssessment()));
    expect(canFinalize(all)).toBe(true);
    expect(overallProgress(all)).toBe(100);
  });

  it('rejects an invalid signature date', () => {
    const a = signed(makeAssessment());
    a.signOffs[1]!.signedOn = 'yesterday';
    const earlier = Object.values(validateAll(a)).slice(0, 7);
    expect(errors(validateReport(a, earlier))).toEqual([
      'Executive sponsor: the signature date is not valid.',
    ]);
  });

  it('never reports 100% while anything is incomplete', () => {
    const a = makeAssessment();
    const p = overallProgress(validateAll(a));
    expect(p).toBeGreaterThanOrEqual(87);
    expect(p).toBeLessThan(100);
    const empty = makeAssessment({ scenarios: [], assets: [], treatments: {} });
    expect(overallProgress(validateAll(empty))).toBeLessThan(p);
  });
});
