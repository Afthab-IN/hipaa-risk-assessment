import { describe, expect, it } from 'vitest';
import { csvCell, toCsv } from './csv';
import { addDays, daysBetween, formatDate, isISODate } from './dates';
import { makeAssessment, mitigation, TODAY } from './fixtures.test-helpers';
import {
  LifecycleError,
  applyEdit,
  finalize,
  reopen,
  riskRegisterCsv,
  sign,
  startNextAssessment,
  treatmentPlanCsv,
} from './lifecycle';
import { validateAll } from './validation';

const NOW = '2026-12-30T15:00:00.000Z';

function signedBoth() {
  let a = makeAssessment();
  a = sign(a, 'security-officer', 'Ben Okoro', 'Security Official', TODAY);
  return sign(a, 'executive', 'Ivy Chen', 'COO', TODAY);
}

describe('sign-off and finalizing', () => {
  it('will not sign while earlier steps are incomplete', () => {
    const a = makeAssessment({ tolerance: '' });
    expect(() => sign(a, 'executive', 'Ivy Chen', 'COO', TODAY)).toThrow(
      'Finish these steps before sign-off: Risk determination.',
    );
    expect(() => sign(makeAssessment(), 'executive', '  ', 'COO', TODAY)).toThrow(LifecycleError);
  });

  it("replaces a role's earlier signature", () => {
    let a = sign(makeAssessment(), 'executive', 'Ivy Chen', 'COO', TODAY);
    a = sign(a, 'executive', 'Sam Park', 'CEO', TODAY);
    expect(a.signOffs).toEqual([{ role: 'executive', name: 'Sam Park', title: 'CEO', signedOn: TODAY }]);
  });

  it('finalizes only with both signatures', () => {
    expect(() => finalize(sign(makeAssessment(), 'executive', 'Ivy Chen', 'COO', TODAY), TODAY)).toThrow(
      LifecycleError,
    );
    const f = finalize(signedBoth(), TODAY);
    expect(f).toMatchObject({ status: 'final', finalizedOn: TODAY });
  });

  it('reopening clears signatures', () => {
    const r = reopen(finalize(signedBoth(), TODAY));
    expect(r).toMatchObject({ status: 'draft', finalizedOn: '', signOffs: [] });
  });
});

describe('editing', () => {
  it('refuses to edit a final assessment', () => {
    const f = finalize(signedBoth(), TODAY);
    expect(() => applyEdit(f, (d) => ({ ...d, tolerance: 'x' }), NOW)).toThrow(/read-only/);
  });

  it('removes signatures when content changes, because the signers approved the old version', () => {
    const a = signedBoth();
    const edited = applyEdit(a, (d) => ({ ...d, tolerance: 'Changed' }), NOW);
    expect(edited.signOffs).toEqual([]);
    expect(edited.updatedAt).toBe(NOW);
    expect(validateAll(edited).report.complete).toBe(false);
  });

  it('keeps signatures and the timestamp when nothing changed or only the step moved', () => {
    const a = signedBoth();
    const same = applyEdit(a, (d) => ({ ...d, currentStep: 'assets' }), NOW);
    expect(same.signOffs).toHaveLength(2);
    expect(same.updatedAt).toBe(a.updatedAt);
  });

  it('does not mutate the original', () => {
    const a = makeAssessment();
    applyEdit(
      a,
      (d) => {
        d.scope.assessor = 'Someone else';
        return d;
      },
      NOW,
    );
    expect(a.scope.assessor).toBe('Ana Ortiz');
  });
});

describe('carrying forward to next year', () => {
  it('copies scope and scenarios, clears ratings and carries only open work', () => {
    const prior = finalize(signedBoth(), TODAY);
    prior.id = 'SRA-2026';
    prior.treatments = {
      'RS-01': mitigation('RS-01', { status: 'in-progress' }),
      'RS-02': mitigation('RS-02', { status: 'done', completedOn: TODAY }),
      'RS-03': mitigation('RS-03', { decision: 'accept', justification: 'x', approver: 'y' }),
      'RS-99': mitigation('RS-99'),
    };
    const next = startNextAssessment(prior, '2027-11-01', NOW);
    expect(next).toMatchObject({
      id: 'SRA-2027',
      year: 2027,
      status: 'draft',
      priorId: 'SRA-2026',
      signOffs: [],
    });
    expect(next.title).toBe('2027 HIPAA Security Risk Assessment');
    expect(next.scope.periodStart).toBe('2027-11-01');
    expect(next.scope.periodEnd).toBe('2027-12-31');
    expect(next.scenarios.every((s) => s.rating === null)).toBe(true);
    expect(next.scenarios).toHaveLength(prior.scenarios.length);
    expect(Object.keys(next.treatments)).toEqual(['RS-01']);
    expect(next.treatments['RS-01']!.carriedFrom).toBe('SRA-2026');
    expect(validateAll(next).rating.complete).toBe(false);
    // The prior record is untouched.
    expect(prior.scenarios.every((s) => s.rating !== null)).toBe(true);
  });

  it('keeps the original source when an item is carried twice', () => {
    const prior = finalize(signedBoth(), TODAY);
    prior.treatments['RS-01'] = mitigation('RS-01', { carriedFrom: 'SRA-2024' });
    expect(startNextAssessment(prior, TODAY, NOW).treatments['RS-01']!.carriedFrom).toBe('SRA-2024');
  });
});

describe('exports', () => {
  it('escapes CSV cells and neutralises spreadsheet formulas', () => {
    expect(csvCell('plain')).toBe('plain');
    expect(csvCell('a, b')).toBe('"a, b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('=HYPERLINK("http://x")')).toBe(`"'=HYPERLINK(""http://x"")"`);
    expect(csvCell('-5')).toBe("'-5");
    expect(csvCell(-5)).toBe('-5');
    expect(csvCell(null)).toBe('');
    expect(toCsv(['a', 'b'], [[1, 'x\ny']])).toBe('a,b\r\n1,"x\ny"\r\n');
  });

  it('exports the register in rank order and the plan with timing', () => {
    const a = makeAssessment();
    const reg = riskRegisterCsv(a).trim().split('\r\n');
    expect(reg).toHaveLength(3);
    expect(reg[1]).toMatch(/^RS-01,1,Phishing leads to a compromised mailbox,/);
    expect(reg[1]).toContain(',Very high,High,20,High,');
    a.treatments['RS-01'] = mitigation('RS-01', { dueDate: '2026-12-20' });
    const plan = treatmentPlanCsv(a, TODAY).trim().split('\r\n');
    expect(plan[1]).toContain(',Ana Ortiz,2026-12-20,Not started,10,');
  });
});

describe('dates', () => {
  it('validates, adds and formats calendar dates', () => {
    expect(isISODate('2028-02-29')).toBe(true);
    expect(isISODate('2027-02-29')).toBe(false);
    expect(isISODate('2027-1-01')).toBe(false);
    expect(addDays('2026-12-30', 3)).toBe('2027-01-02');
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2);
    expect(formatDate('2026-03-08')).toBe('8 Mar 2026');
    expect(formatDate('')).toBe('');
    expect(() => daysBetween('nope', '2026-01-01')).toThrow(RangeError);
  });
});
