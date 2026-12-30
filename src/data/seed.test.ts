import { describe, expect, it } from 'vitest';
import { compareAssessments } from '../domain/compare';
import { CONTROLS, EVENT_BY_ID, SOURCE_BY_ID, VULN_BY_ID } from '../domain/library';
import { buildReport } from '../domain/report';
import { scoreScenario } from '../domain/risk';
import { planSummary } from '../domain/treatment';
import { validateAll } from '../domain/validation';
import { SEED_GAPS, buildSeed } from './seed';

const NOW = new Date(2026, 11, 30, 10, 0);
const { prior, current } = buildSeed(NOW);

describe('seed data', () => {
  it('is deterministic', () => {
    expect(JSON.stringify(buildSeed(NOW))).toBe(JSON.stringify({ prior, current }));
  });

  it('last year is final and passes every check, as a signed record should', () => {
    const r = validateAll(prior);
    for (const [step, res] of Object.entries(r)) {
      expect(
        res.issues.filter((i) => i.severity === 'error'),
        step,
      ).toEqual([]);
    }
    expect(prior.status).toBe('final');
    expect(prior.year).toBe(2025);
  });

  it('this year is complete except the two treatment gaps and the signatures', () => {
    const r = validateAll(current);
    for (const step of ['scope', 'assets', 'threats', 'controls', 'rating', 'determination'] as const) {
      expect(
        r[step].issues.filter((i) => i.severity === 'error'),
        step,
      ).toEqual([]);
    }
    expect(
      r.treatment.issues
        .filter((i) => i.severity === 'error')
        .map((i) => i.ref)
        .sort(),
    ).toEqual([SEED_GAPS.undecided, SEED_GAPS.missingOwner]);
    expect(r.report.complete).toBe(false);
  });

  it('references only library entries and existing assets', () => {
    for (const a of [prior, current]) {
      const assets = new Set(a.assets.map((x) => x.id));
      for (const s of a.scenarios) {
        expect(EVENT_BY_ID.has(s.threatEventId), s.id).toBe(true);
        expect(SOURCE_BY_ID.has(s.sourceId), s.id).toBe(true);
        expect(VULN_BY_ID.has(s.vulnerabilityId), s.id).toBe(true);
        expect(EVENT_BY_ID.get(s.threatEventId)!.sources, s.id).toContain(s.sourceId);
        expect(
          s.assetIds.every((id) => assets.has(id)),
          s.id,
        ).toBe(true);
      }
      expect(Object.keys(a.controls).sort()).toEqual(CONTROLS.map((c) => c.id).sort());
    }
  });

  it('tells a believable year-over-year story', () => {
    const c = compareAssessments(prior, current);
    expect(c.counts).toEqual({ up: 4, down: 10, new: 2, same: 3, closed: 1 });
    const levels = current.scenarios.map((s) => scoreScenario(current.method, s)!.level);
    expect(levels.filter((l) => l === 5)).toHaveLength(1);
    expect(levels.filter((l) => l === 4)).toHaveLength(3);
  });

  it('has overdue, due-soon, blocked and carried items to show', () => {
    const p = planSummary(current, '2026-12-30');
    expect(p.required).toBe(14);
    expect(p.overdue).toBe(2);
    expect(p.dueSoon).toBeGreaterThanOrEqual(1);
    expect(p.byStatus.blocked).toBe(1);
    expect(p.carried).toBe(3);
  });

  it('produces a full report', () => {
    const r = buildReport(current, prior, '2026-12-30');
    expect(r.sections).toHaveLength(10);
    expect(r.findings).toHaveLength(19);
    expect(r.meta.status).toBe('Draft');
  });
});
