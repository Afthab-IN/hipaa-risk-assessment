import type { ImpactRating, Level, MatrixId, Rating, RiskScenario } from './types';

export const LEVEL_NAMES: Record<Level, string> = {
  1: 'Very low',
  2: 'Low',
  3: 'Moderate',
  4: 'High',
  5: 'Very high',
};

export const LEVEL_SHORT: Record<Level, string> = { 1: 'VL', 2: 'L', 3: 'M', 4: 'H', 5: 'VH' };

export function isLevel(n: unknown): n is Level {
  return n === 1 || n === 2 || n === 3 || n === 4 || n === 5;
}

/**
 * NIST SP 800-30 Rev. 1, Appendix G, Table G-5: overall likelihood from the likelihood of threat event
 * initiation or occurrence (rows) and the likelihood that the event results in adverse impact (columns).
 * Indexed [initiation - 1][adverse - 1].
 */
export const OVERALL_LIKELIHOOD: readonly (readonly Level[])[] = [
  /* Very low  */ [1, 1, 2, 2, 2],
  /* Low       */ [1, 2, 2, 3, 3],
  /* Moderate  */ [2, 2, 3, 3, 4],
  /* High      */ [2, 3, 3, 4, 5],
  /* Very high */ [2, 3, 4, 5, 5],
];

/**
 * NIST SP 800-30 Rev. 1, Appendix I, Table I-2: level of risk from overall likelihood (rows) and
 * level of impact (columns). Indexed [likelihood - 1][impact - 1].
 */
export const NIST_RISK_MATRIX: readonly (readonly Level[])[] = [
  /* Very low  */ [1, 1, 1, 2, 2],
  /* Low       */ [1, 2, 2, 2, 3],
  /* Moderate  */ [1, 2, 3, 3, 4],
  /* High      */ [1, 2, 3, 4, 5],
  /* Very high */ [1, 2, 3, 4, 5],
];

/**
 * Score bands for the alternative 5x5 method: score = likelihood x impact (1 to 25).
 * Every product from 1 to 25 that can occur falls into exactly one band.
 */
export const SCORE_BANDS: readonly { level: Level; min: number; max: number }[] = [
  { level: 1, min: 1, max: 3 },
  { level: 2, min: 4, max: 6 },
  { level: 3, min: 7, max: 12 },
  { level: 4, min: 13, max: 19 },
  { level: 5, min: 20, max: 25 },
];

export const METHODS: Record<MatrixId, { name: string; short: string; description: string }> = {
  'nist-800-30': {
    name: 'NIST SP 800-30 Rev. 1 qualitative matrix',
    short: 'NIST 800-30 matrix',
    description:
      'Level of risk is read from Table I-2 of NIST SP 800-30 Rev. 1 using overall likelihood and level of impact. The matrix is asymmetric on purpose: a very likely event with very low impact stays Very low.',
  },
  'score-bands': {
    name: 'Likelihood x impact score bands',
    short: 'Score bands',
    description:
      'Likelihood and impact are multiplied into a score from 1 to 25, and the score is banded: 1 to 3 Very low, 4 to 6 Low, 7 to 12 Moderate, 13 to 19 High, 20 to 25 Very high.',
  },
};

export function overallLikelihood(initiation: Level, adverse: Level): Level {
  return OVERALL_LIKELIHOOD[initiation - 1]![adverse - 1]!;
}

/** Overall impact is the highest of the confidentiality, integrity and availability ratings (high-water mark). */
export function overallImpact(impact: ImpactRating): Level | null {
  const max = Math.max(impact.c, impact.i, impact.a);
  return isLevel(max) ? max : null;
}

export function bandScore(score: number): Level {
  if (!Number.isInteger(score) || score < 1 || score > 25) {
    throw new RangeError(`Risk score must be a whole number from 1 to 25, got ${score}`);
  }
  return SCORE_BANDS.find((b) => score >= b.min && score <= b.max)!.level;
}

export function riskLevel(method: MatrixId, likelihood: Level, impact: Level): Level {
  if (method === 'nist-800-30') return NIST_RISK_MATRIX[likelihood - 1]![impact - 1]!;
  return bandScore(likelihood * impact);
}

/** The full grid for a method, rows by likelihood (1..5) and columns by impact (1..5). */
export function matrixGrid(method: MatrixId): Level[][] {
  return [1, 2, 3, 4, 5].map((l) => [1, 2, 3, 4, 5].map((i) => riskLevel(method, l as Level, i as Level)));
}

export interface ScoredRisk {
  likelihood: Level;
  impact: Level;
  level: Level;
  /** likelihood x impact, 1 to 25. Used to order risks within a level. */
  score: number;
}

export function scoreRating(method: MatrixId, rating: Rating): ScoredRisk | null {
  const impact = overallImpact(rating.impact);
  if (!impact) return null;
  const likelihood = overallLikelihood(rating.initiation, rating.adverse);
  return { likelihood, impact, level: riskLevel(method, likelihood, impact), score: likelihood * impact };
}

export function scoreScenario(method: MatrixId, s: RiskScenario): ScoredRisk | null {
  return s.rating ? scoreRating(method, s.rating) : null;
}

/** Orders scored risks: highest level first, then highest score, then highest impact. */
export function compareScored(a: ScoredRisk, b: ScoredRisk): number {
  return b.level - a.level || b.score - a.score || b.impact - a.impact;
}

/** Counts per cell for a heat map, [likelihood - 1][impact - 1]. */
export function heatMap(scored: readonly ScoredRisk[]): number[][] {
  const grid = Array.from({ length: 5 }, () => [0, 0, 0, 0, 0]);
  for (const r of scored) grid[r.likelihood - 1]![r.impact - 1]! += 1;
  return grid;
}

export function levelCounts(levels: readonly Level[]): Record<Level, number> {
  const out: Record<Level, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
  for (const l of levels) out[l] += 1;
  return out;
}
