import { describe, expect, it } from 'vitest';
import { makeAssessment, mitigation, rate, scenario, TODAY } from './fixtures.test-helpers';
import { SECTION_TITLES, buildReport, listJoin, plural } from './report';
import type { Assessment } from './types';

function withPrior(): { prior: Assessment; current: Assessment } {
  const current = makeAssessment({ priorId: 'SRA-2025' });
  current.scenarios.push(
    scenario('RS-03', { threatEventId: 'TE-SNOOP', vulnerabilityId: 'V-RBAC', rating: rate(3, 3, { c: 3 }) }),
  );
  current.treatments['RS-03'] = mitigation('RS-03', { dueDate: '2026-12-20', status: 'in-progress' });
  const prior = makeAssessment({ id: 'SRA-2025', year: 2025, status: 'final' });
  prior.scenarios = [
    scenario('RS-01', { rating: rate(5, 5, { c: 5 }) }),
    scenario('RS-09', {
      threatEventId: 'TE-STALE',
      vulnerabilityId: 'V-OFFBOARD',
      rating: rate(2, 2, { c: 2 }),
    }),
  ];
  return { prior, current };
}

describe('report sections', () => {
  it('includes every section in order, numbered, when there is a prior assessment', () => {
    const { prior, current } = withPrior();
    const r = buildReport(current, prior, TODAY);
    expect(r.sections.map((s) => s.id)).toEqual([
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
    ]);
    expect(r.sections.map((s) => s.number)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(r.sections[6]!.title).toBe(SECTION_TITLES.comparison);
  });

  it('leaves out the comparison for a first assessment and renumbers', () => {
    const r = buildReport(makeAssessment(), null, TODAY);
    expect(r.sections.map((s) => s.id)).not.toContain('comparison');
    expect(r.sections.at(-1)).toEqual({ id: 'signoff', number: 9, title: 'Sign-off' });
    expect(r.comparison).toBeNull();
  });
});

describe('executive summary', () => {
  it('states scope, level counts, change and treatment in plain sentences', () => {
    const { prior, current } = withPrior();
    const r = buildReport(current, prior, TODAY);
    expect(r.summary.paragraphs).toEqual([
      'Cedarline Health assessed the risks to the confidentiality, integrity and availability of electronic protected health information (ePHI) across 1 location, 1 system and 1 asset, as required by 45 CFR 164.308(a)(1)(ii)(A). The assessment covered 1 Nov 2026 to 31 Dec 2026.',
      'Of 3 rated risk scenarios, 0 are Very high, 1 High, 1 Moderate, 0 Low and 1 Very low.',
      'Compared with the 2025 assessment, 0 went up, 1 went down, 2 are new and 1 is no longer assessed. Risks rated High or Very high went from 1 to 1.',
      '2 risks at or above Moderate need a treatment decision. 2 will be mitigated, 0 transferred, 0 avoided and 0 accepted by leadership. 1 treatment item is past due.',
    ]);
    expect(r.summary.figures).toEqual([
      { label: 'Risk scenarios', value: '3' },
      { label: 'High or Very high', value: '1' },
      { label: 'Need treatment', value: '2' },
      { label: 'Items past due', value: '1' },
    ]);
    expect(r.summary.topRisks.map((f) => f.id)).toEqual(['RS-01']);
  });

  it('mentions undecided risks and unrated scenarios', () => {
    const a = makeAssessment({ treatments: {} });
    a.scenarios.push(
      scenario('RS-03', { threatEventId: 'TE-SNOOP', vulnerabilityId: 'V-RBAC', rating: null }),
    );
    const [, levels, treat] = buildReport(a, null, TODAY).summary.paragraphs;
    expect(levels).toBe(
      'Of 2 rated risk scenarios, 0 are Very high, 1 High, 0 Moderate, 0 Low and 1 Very low. 1 scenario is not rated yet.',
    );
    expect(treat).toBe(
      '1 risk at or above Moderate needs a treatment decision. 1 still has no decision. No treatment item is past due.',
    );
  });
});

describe('findings, heat map and plan', () => {
  it('ranks findings by level and score and carries the decision', () => {
    const { prior, current } = withPrior();
    const r = buildReport(current, prior, TODAY);
    expect(r.findings.map((f) => [f.rank, f.id, f.scored.level, f.decision])).toEqual([
      [1, 'RS-01', 4, 'mitigate'],
      [2, 'RS-03', 3, 'mitigate'],
      [3, 'RS-02', 1, null],
    ]);
    expect(r.findings[0]!.assets).toEqual(['EHR tenant']);
    expect(r.findings[0]!.controls).toEqual(['Multi-factor authentication']);
    expect(r.findings[0]!.cia).toBe('C');
  });

  it('places every rated finding in the heat map', () => {
    const r = buildReport(withPrior().current, null, TODAY);
    expect(r.heatmap.flat().reduce((a, b) => a + b, 0)).toBe(r.findings.length);
    expect(r.heatmap[4]![3]).toBe(1); // RS-01: likelihood Very high, impact High
  });

  it('builds treatment rows with timing', () => {
    const r = buildReport(withPrior().current, null, TODAY);
    expect(r.treatment.rows.map((t) => [t.id, t.timing, t.daysOverdue])).toEqual([
      ['RS-01', 'on-track', 0],
      ['RS-03', 'overdue', 10],
    ]);
  });

  it('shows accepted risks with the justification and approver in place of action and owner', () => {
    const a = makeAssessment();
    a.treatments['RS-01'] = mitigation('RS-01', {
      decision: 'accept',
      justification: 'Cost exceeds benefit',
      approver: 'Ivy Chen',
    });
    const row = buildReport(a, null, TODAY).treatment.rows[0]!;
    expect(row).toMatchObject({
      action: 'Cost exceeds benefit',
      owner: 'Ivy Chen',
      dueDate: '',
      status: null,
      timing: null,
    });
  });
});

describe('methodology, coverage and sign-off', () => {
  it('documents the method, both NIST tables and the references', () => {
    const m = buildReport(makeAssessment(), null, TODAY).methodology;
    expect(m.method).toBe('NIST SP 800-30 Rev. 1 qualitative matrix');
    expect(m.likelihoodGrid[4]).toEqual([2, 3, 4, 5, 5]);
    expect(m.riskGrid[0]).toEqual([1, 1, 1, 2, 2]);
    expect(m.references.join(' ')).toContain('NIST SP 800-66 Rev. 2');
    expect(m.references.join(' ')).toContain('164.308(a)(1)(ii)(B)');
    expect(m.process).toHaveLength(7);
  });

  it('reports Security Rule coverage with addressable decisions', () => {
    const a = makeAssessment();
    a.controls['CTL-RESTORE-TEST'] = { status: 'planned', evidence: '', owner: '' };
    a.addressable.TESTING = 'Starts next quarter.';
    const c = buildReport(a, null, TODAY).controls;
    expect(c.gaps).toBe(1);
    expect(c.coverage.find((x) => x.cite === '164.308(a)(7)(ii)(D)')).toMatchObject({
      state: 'Gap',
      kind: 'Addressable',
      note: 'Starts next quarter.',
    });
  });

  it('is a draft listing open errors until final', () => {
    const a = makeAssessment();
    const draft = buildReport(a, null, TODAY);
    expect(draft.meta.status).toBe('Draft');
    expect(draft.openIssues.map((i) => i.message)).toEqual([
      'Security official has not signed.',
      'Executive sponsor has not signed.',
    ]);
    expect(draft.signoff.signatures.map((s) => s.name)).toEqual(['', '']);
    const final = buildReport({ ...a, status: 'final', finalizedOn: '2026-12-31' }, null, TODAY);
    expect(final.meta).toMatchObject({ status: 'Final', preparedOn: '31 Dec 2026' });
    expect(final.openIssues).toEqual([]);
  });
});

describe('text helpers', () => {
  it('pluralises and joins lists', () => {
    expect(plural(1, 'risk')).toBe('1 risk');
    expect(plural(2, 'risk')).toBe('2 risks');
    expect(listJoin(['a'])).toBe('a');
    expect(listJoin(['a', 'b', 'c'])).toBe('a, b and c');
  });
});
