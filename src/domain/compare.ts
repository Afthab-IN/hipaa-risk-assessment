import { pairKey } from './library';
import { levelCounts, scoreScenario, type ScoredRisk } from './risk';
import type { Assessment, Level, RiskScenario } from './types';

export type Change = 'new' | 'closed' | 'up' | 'down' | 'same';

export interface ComparisonRow {
  key: string;
  threatEventId: string;
  vulnerabilityId: string;
  prior: ScoredRisk | null;
  current: ScoredRisk | null;
  change: Change;
  /** Difference in level (current - prior). 0 for new, closed or unrated. */
  levelDelta: number;
  /** Difference in likelihood x impact score (current - prior). */
  scoreDelta: number;
}

export interface Comparison {
  priorId: string;
  currentId: string;
  priorYear: number;
  currentYear: number;
  rows: ComparisonRow[];
  counts: Record<Change, number>;
  priorLevels: Record<Level, number>;
  currentLevels: Record<Level, number>;
  /** Net change in risks at High or Very high. */
  highDelta: number;
}

/**
 * Compares two assessments pair by pair. A pair is the same risk in both years when it has the same
 * threat event and vulnerability. Each side is scored with its own year's method, because that is how
 * the risk was determined and reported at the time. Direction follows the level first; a pair whose
 * level is unchanged counts as up or down only when its score moved.
 */
export function compareAssessments(prior: Assessment, current: Assessment): Comparison {
  const priorBy = new Map<string, RiskScenario>(prior.scenarios.map((s) => [pairKey(s), s]));
  const currentBy = new Map<string, RiskScenario>(current.scenarios.map((s) => [pairKey(s), s]));
  const keys = [...new Set([...currentBy.keys(), ...priorBy.keys()])];

  const rows: ComparisonRow[] = keys.map((key) => {
    const p = priorBy.get(key);
    const c = currentBy.get(key);
    const ps = p ? scoreScenario(prior.method, p) : null;
    const cs = c ? scoreScenario(current.method, c) : null;
    const ref = (c ?? p)!;
    let change: Change;
    let levelDelta = 0;
    let scoreDelta = 0;
    if (!p) change = 'new';
    else if (!c) change = 'closed';
    else if (!ps || !cs) change = 'same';
    else {
      levelDelta = cs.level - ps.level;
      scoreDelta = cs.score - ps.score;
      if (levelDelta > 0) change = 'up';
      else if (levelDelta < 0) change = 'down';
      else if (scoreDelta > 0) change = 'up';
      else if (scoreDelta < 0) change = 'down';
      else change = 'same';
    }
    return {
      key,
      threatEventId: ref.threatEventId,
      vulnerabilityId: ref.vulnerabilityId,
      prior: ps,
      current: cs,
      change,
      levelDelta,
      scoreDelta,
    };
  });

  const order: Record<Change, number> = { up: 0, new: 1, down: 2, same: 3, closed: 4 };
  rows.sort(
    (a, b) =>
      order[a.change] - order[b.change] ||
      (b.current?.level ?? b.prior?.level ?? 0) - (a.current?.level ?? a.prior?.level ?? 0) ||
      (b.current?.score ?? 0) - (a.current?.score ?? 0) ||
      a.key.localeCompare(b.key),
  );

  const counts: Record<Change, number> = { new: 0, closed: 0, up: 0, down: 0, same: 0 };
  for (const r of rows) counts[r.change] += 1;

  const levelsOf = (a: Assessment) =>
    a.scenarios.map((s) => scoreScenario(a.method, s)?.level).filter((l): l is Level => l !== undefined);
  const priorLevels = levelCounts(levelsOf(prior));
  const currentLevels = levelCounts(levelsOf(current));

  return {
    priorId: prior.id,
    currentId: current.id,
    priorYear: prior.year,
    currentYear: current.year,
    rows,
    counts,
    priorLevels,
    currentLevels,
    highDelta: currentLevels[4] + currentLevels[5] - (priorLevels[4] + priorLevels[5]),
  };
}

export const CHANGE_NAMES: Record<Change, string> = {
  new: 'New',
  closed: 'No longer assessed',
  up: 'Went up',
  down: 'Went down',
  same: 'Unchanged',
};
