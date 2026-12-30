import { describe, expect, it } from 'vitest';
import {
  NIST_RISK_MATRIX,
  OVERALL_LIKELIHOOD,
  bandScore,
  compareScored,
  heatMap,
  levelCounts,
  matrixGrid,
  overallImpact,
  overallLikelihood,
  riskLevel,
  scoreRating,
  type ScoredRisk,
} from './risk';
import { LEVELS, type Level } from './types';
import { rate } from './fixtures.test-helpers';

describe('overall likelihood (NIST SP 800-30 Table G-5)', () => {
  it('matches the published table cell by cell at the corners and centre', () => {
    expect(overallLikelihood(1, 1)).toBe(1);
    expect(overallLikelihood(1, 5)).toBe(2);
    expect(overallLikelihood(5, 1)).toBe(2);
    expect(overallLikelihood(5, 5)).toBe(5);
    expect(overallLikelihood(3, 3)).toBe(3);
    expect(overallLikelihood(4, 5)).toBe(5);
    expect(overallLikelihood(5, 3)).toBe(4);
    expect(overallLikelihood(2, 4)).toBe(3);
  });

  it('never decreases when either input goes up', () => {
    for (const i of LEVELS)
      for (const a of LEVELS) {
        if (i < 5)
          expect(overallLikelihood((i + 1) as Level, a)).toBeGreaterThanOrEqual(overallLikelihood(i, a));
        if (a < 5)
          expect(overallLikelihood(i, (a + 1) as Level)).toBeGreaterThanOrEqual(overallLikelihood(i, a));
      }
  });

  it('is a 5x5 table of levels', () => {
    expect(OVERALL_LIKELIHOOD).toHaveLength(5);
    for (const row of OVERALL_LIKELIHOOD) expect(row.every((v) => v >= 1 && v <= 5)).toBe(true);
  });
});

describe('level of risk, NIST SP 800-30 Table I-2', () => {
  it('reads the published cells', () => {
    expect(riskLevel('nist-800-30', 5, 5)).toBe(5);
    expect(riskLevel('nist-800-30', 4, 4)).toBe(4);
    expect(riskLevel('nist-800-30', 3, 4)).toBe(3);
    expect(riskLevel('nist-800-30', 3, 5)).toBe(4);
    expect(riskLevel('nist-800-30', 2, 5)).toBe(3);
    expect(riskLevel('nist-800-30', 1, 5)).toBe(2);
    expect(riskLevel('nist-800-30', 2, 3)).toBe(2);
  });

  it('is asymmetric: very likely but trivial stays Very low, unlikely but severe is Low', () => {
    expect(riskLevel('nist-800-30', 5, 1)).toBe(1);
    expect(riskLevel('nist-800-30', 1, 5)).toBe(2);
  });

  it('treats High and Very high likelihood the same, as the table does', () => {
    expect(NIST_RISK_MATRIX[3]).toEqual(NIST_RISK_MATRIX[4]);
  });
});

describe('score bands method', () => {
  it('bands every possible product into one level with the documented edges', () => {
    expect(bandScore(1)).toBe(1);
    expect(bandScore(3)).toBe(1);
    expect(bandScore(4)).toBe(2);
    expect(bandScore(6)).toBe(2);
    expect(bandScore(8)).toBe(3);
    expect(bandScore(12)).toBe(3);
    expect(bandScore(15)).toBe(4);
    expect(bandScore(16)).toBe(4);
    expect(bandScore(20)).toBe(5);
    expect(bandScore(25)).toBe(5);
  });

  it('rejects scores outside 1 to 25 or fractional', () => {
    expect(() => bandScore(0)).toThrow(RangeError);
    expect(() => bandScore(26)).toThrow(RangeError);
    expect(() => bandScore(4.5)).toThrow(RangeError);
  });

  it('is symmetric, unlike the NIST matrix, and differs from it where it should', () => {
    for (const l of LEVELS)
      for (const i of LEVELS) expect(riskLevel('score-bands', l, i)).toBe(riskLevel('score-bands', i, l));
    expect(riskLevel('score-bands', 5, 1)).toBe(2); // 5 -> Low, NIST says Very low
    expect(riskLevel('score-bands', 4, 4)).toBe(4); // 16 -> High, same as NIST
    expect(riskLevel('score-bands', 3, 5)).toBe(4); // 15 -> High, same as NIST
    expect(riskLevel('score-bands', 3, 3)).toBe(3);
  });

  it('both grids are monotonic: more likely or more severe is never lower risk', () => {
    for (const method of ['nist-800-30', 'score-bands'] as const) {
      const g = matrixGrid(method);
      for (let l = 0; l < 5; l++)
        for (let i = 0; i < 5; i++) {
          if (l < 4) expect(g[l + 1]![i]!).toBeGreaterThanOrEqual(g[l]![i]!);
          if (i < 4) expect(g[l]![i + 1]!).toBeGreaterThanOrEqual(g[l]![i]!);
        }
    }
  });
});

describe('impact and scoring', () => {
  it('uses the high-water mark across confidentiality, integrity and availability', () => {
    expect(overallImpact({ c: 2, i: 4, a: 1 })).toBe(4);
    expect(overallImpact({ c: 0, i: 0, a: 3 })).toBe(3);
    expect(overallImpact({ c: 0, i: 0, a: 0 })).toBeNull();
  });

  it('scores a rating end to end', () => {
    expect(scoreRating('nist-800-30', rate(5, 3, { c: 4, i: 2 }))).toEqual({
      likelihood: 4,
      impact: 4,
      level: 4,
      score: 16,
    });
    expect(scoreRating('nist-800-30', rate(4, 4, { a: 5 }))).toMatchObject({ level: 5, score: 20 });
    expect(scoreRating('nist-800-30', rate(4, 4, {}))).toBeNull();
  });

  it('orders by level, then score, then impact', () => {
    const r = (level: Level, score: number, impact: Level): ScoredRisk => ({
      level,
      score,
      impact,
      likelihood: 1,
    });
    const list = [r(3, 9, 3), r(4, 15, 5), r(3, 12, 4), r(4, 16, 4), r(3, 12, 3)];
    expect(list.sort(compareScored)).toEqual([
      r(4, 16, 4),
      r(4, 15, 5),
      r(3, 12, 4),
      r(3, 12, 3),
      r(3, 9, 3),
    ]);
  });

  it('counts heat map cells by likelihood row and impact column', () => {
    const grid = heatMap([
      { likelihood: 4, impact: 4, level: 4, score: 16 },
      { likelihood: 4, impact: 4, level: 4, score: 16 },
      { likelihood: 1, impact: 5, level: 2, score: 5 },
    ]);
    expect(grid[3]![3]).toBe(2);
    expect(grid[0]![4]).toBe(1);
    expect(grid.flat().reduce((a, b) => a + b, 0)).toBe(3);
  });

  it('counts levels', () => {
    expect(levelCounts([5, 3, 3, 1])).toEqual({ 1: 1, 2: 0, 3: 2, 4: 0, 5: 1 });
  });
});
