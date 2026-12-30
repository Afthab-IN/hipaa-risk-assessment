import { describe, expect, it } from 'vitest';
import { compareAssessments } from './compare';
import { makeAssessment, rate, scenario } from './fixtures.test-helpers';

function pair() {
  const prior = makeAssessment({ id: 'SRA-2025', year: 2025, status: 'final' });
  prior.scenarios = [
    scenario('RS-01', { rating: rate(5, 5, { c: 4 }) }), // L5 I4: High, 20
    scenario('RS-02', {
      threatEventId: 'TE-RANSOM',
      vulnerabilityId: 'V-BACKUP',
      rating: rate(4, 4, { a: 5 }),
    }), // VH 20
    scenario('RS-03', { threatEventId: 'TE-SNOOP', vulnerabilityId: 'V-RBAC', rating: rate(3, 3, { c: 3 }) }), // M 9
    scenario('RS-09', {
      threatEventId: 'TE-STALE',
      vulnerabilityId: 'V-OFFBOARD',
      rating: rate(2, 2, { c: 2 }),
    }),
  ];
  const current = makeAssessment({ priorId: 'SRA-2025' });
  current.scenarios = [
    scenario('RS-01', { rating: rate(5, 3, { c: 4 }) }), // L4 I4: High, 16 -> same level, lower score
    scenario('RS-02', {
      threatEventId: 'TE-RANSOM',
      vulnerabilityId: 'V-BACKUP',
      rating: rate(3, 3, { a: 5 }),
    }), // L3 I5: High
    scenario('RS-03', { threatEventId: 'TE-SNOOP', vulnerabilityId: 'V-RBAC', rating: rate(4, 4, { c: 3 }) }), // L4 I3: M 12
    scenario('RS-10', {
      threatEventId: 'TE-SHARING',
      vulnerabilityId: 'V-SHARING',
      rating: rate(4, 3, { c: 3 }),
    }),
    scenario('RS-11', { threatEventId: 'TE-MEDDEV', vulnerabilityId: 'V-LEGACY-OS', rating: null }),
  ];
  return { prior, current };
}

describe('year-over-year comparison', () => {
  it('matches pairs by threat event and vulnerability, not by id', () => {
    const { prior, current } = pair();
    current.scenarios[0]!.id = 'RS-77';
    const c = compareAssessments(prior, current);
    expect(c.rows.find((r) => r.key === 'TE-PHISH|V-MFA')!.change).toBe('down');
  });

  it('classifies each pair', () => {
    const { prior, current } = pair();
    const c = compareAssessments(prior, current);
    const by = Object.fromEntries(c.rows.map((r) => [r.key, r]));
    expect(by['TE-PHISH|V-MFA']).toMatchObject({ change: 'down', levelDelta: 0, scoreDelta: -4 });
    expect(by['TE-RANSOM|V-BACKUP']).toMatchObject({ change: 'down', levelDelta: -1 });
    expect(by['TE-SNOOP|V-RBAC']).toMatchObject({ change: 'up', levelDelta: 0, scoreDelta: 3 });
    expect(by['TE-SHARING|V-SHARING']).toMatchObject({ change: 'new', prior: null });
    expect(by['TE-STALE|V-OFFBOARD']).toMatchObject({ change: 'closed', current: null });
    // A carried pair that has not been re-rated yet is not called up or down.
    expect(by['TE-MEDDEV|V-LEGACY-OS']).toMatchObject({ change: 'new', current: null });
    expect(c.counts).toEqual({ new: 2, closed: 1, up: 1, down: 2, same: 0 });
  });

  it('counts levels in each year and the net change at High or above', () => {
    const { prior, current } = pair();
    const c = compareAssessments(prior, current);
    expect(c.priorLevels).toEqual({ 1: 0, 2: 1, 3: 1, 4: 1, 5: 1 });
    expect(c.currentLevels).toEqual({ 1: 0, 2: 0, 3: 2, 4: 2, 5: 0 });
    expect(c.highDelta).toBe(0);
    expect([c.priorYear, c.currentYear]).toEqual([2025, 2026]);
  });

  it('scores each year with its own method', () => {
    const { prior, current } = pair();
    current.method = 'score-bands';
    const c = compareAssessments(prior, current);
    // L5 x I1 is Very low under NIST but Low under score bands.
    expect(c.rows.find((r) => r.key === 'TE-PHISH|V-MFA')!.current).toMatchObject({ level: 4, score: 16 });
  });

  it('puts risks that went up first, closed ones last', () => {
    const c = compareAssessments(pair().prior, pair().current);
    expect(c.rows[0]!.change).toBe('up');
    expect(c.rows[c.rows.length - 1]!.change).toBe('closed');
  });

  it('reports unchanged when ratings are identical', () => {
    const { prior } = pair();
    const c = compareAssessments(prior, { ...structuredClone(prior), id: 'SRA-2026', year: 2026 });
    expect(c.counts).toEqual({ new: 0, closed: 0, up: 0, down: 0, same: 4 });
  });
});
