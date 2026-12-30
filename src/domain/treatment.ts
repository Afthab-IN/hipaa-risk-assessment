import { addDays, daysBetween, isISODate } from './dates';
import { scoreScenario, type ScoredRisk } from './risk';
import type {
  Assessment,
  Decision,
  ISODate,
  Level,
  RiskScenario,
  Treatment,
  TreatmentStatus,
} from './types';

export const DECISION_NAMES: Record<Decision, string> = {
  mitigate: 'Mitigate',
  transfer: 'Transfer',
  avoid: 'Avoid',
  accept: 'Accept',
};

export const DECISION_HELP: Record<Decision, string> = {
  mitigate: 'Add or strengthen safeguards to lower likelihood or impact.',
  transfer: 'Shift part of the impact to another party, such as cyber insurance or a vendor contract.',
  avoid: 'Stop the activity that creates the risk.',
  accept: 'Leadership accepts the risk as it is, with a written reason.',
};

export const STATUS_NAMES: Record<TreatmentStatus, string> = {
  'not-started': 'Not started',
  'in-progress': 'In progress',
  blocked: 'Blocked',
  done: 'Done',
};

/** Items due within this many days (and not done) count as due soon. */
export const DUE_SOON_DAYS = 14;

export function emptyTreatment(scenarioId: string): Treatment {
  return {
    scenarioId,
    decision: null,
    plan: '',
    owner: '',
    dueDate: '',
    status: 'not-started',
    milestones: [],
    targetLevel: null,
    justification: '',
    approver: '',
    blockedReason: '',
    completedOn: '',
    carriedFrom: '',
  };
}

/** Accepted risks need no work, so they never have a due date to miss. */
export function needsWork(t: Treatment): boolean {
  return t.decision !== null && t.decision !== 'accept';
}

export type Timing = 'done' | 'overdue' | 'due-soon' | 'on-track' | 'no-date' | 'not-applicable';

export interface TreatmentTiming {
  timing: Timing;
  /** Positive when overdue: whole days past the due date. */
  daysOverdue: number;
  /** Days until due; negative when overdue; null without a due date. */
  daysLeft: number | null;
  /** 0 to 100. Done is 100; otherwise the share of milestones done. */
  progress: number;
}

export function timing(t: Treatment, today: ISODate): TreatmentTiming {
  const done = t.milestones.filter((m) => m.done).length;
  const milestoneProgress = t.milestones.length ? Math.round((done / t.milestones.length) * 100) : 0;
  if (!needsWork(t)) {
    return { timing: 'not-applicable', daysOverdue: 0, daysLeft: null, progress: 0 };
  }
  if (t.status === 'done') return { timing: 'done', daysOverdue: 0, daysLeft: null, progress: 100 };
  if (!t.dueDate || !isISODate(t.dueDate)) {
    return { timing: 'no-date', daysOverdue: 0, daysLeft: null, progress: milestoneProgress };
  }
  const daysLeft = daysBetween(today, t.dueDate);
  if (daysLeft < 0) {
    return { timing: 'overdue', daysOverdue: -daysLeft, daysLeft, progress: milestoneProgress };
  }
  return {
    timing: daysLeft <= DUE_SOON_DAYS ? 'due-soon' : 'on-track',
    daysOverdue: 0,
    daysLeft,
    progress: milestoneProgress,
  };
}

export class TransitionError extends Error {}

/**
 * Moves a treatment item to a new status and enforces the rules that make the plan trustworthy:
 * done needs every milestone ticked and records the completion date, blocked needs a reason,
 * and reopening clears the completion date.
 */
export function transition(
  t: Treatment,
  to: TreatmentStatus,
  today: ISODate,
  reason = '',
): Treatment {
  if (!needsWork(t)) throw new TransitionError('Only mitigate, transfer or avoid items have a status to track.');
  if (to === t.status && to !== 'blocked') return t;
  if (to === 'done') {
    const open = t.milestones.filter((m) => !m.done).length;
    if (open > 0) throw new TransitionError(`Finish the ${open} open milestone${open === 1 ? '' : 's'} first.`);
    return { ...t, status: 'done', completedOn: today, blockedReason: '' };
  }
  if (to === 'blocked') {
    if (!reason.trim()) throw new TransitionError('Say what is blocking this item.');
    return { ...t, status: 'blocked', blockedReason: reason.trim(), completedOn: '' };
  }
  return { ...t, status: to, blockedReason: '', completedOn: '' };
}

/** Suggested due date by level: the higher the risk, the sooner. Very high within 30 days. */
export function suggestedDueDate(level: Level, today: ISODate): ISODate {
  const days: Record<Level, number> = { 5: 30, 4: 60, 3: 120, 2: 180, 1: 365 };
  return addDays(today, days[level]);
}

export interface PlanRow {
  scenario: RiskScenario;
  scored: ScoredRisk;
  treatment: Treatment | null;
}

/** Scenarios at or above the threshold: the ones that need a treatment decision. */
export function requiringTreatment(a: Assessment): PlanRow[] {
  const rows: PlanRow[] = [];
  for (const s of a.scenarios) {
    const scored = scoreScenario(a.method, s);
    if (!scored || scored.level < a.threshold) continue;
    rows.push({ scenario: s, scored, treatment: a.treatments[s.id] ?? null });
  }
  return rows.sort((x, y) => y.scored.level - x.scored.level || y.scored.score - x.scored.score);
}

export interface PlanSummary {
  required: number;
  decided: number;
  byDecision: Record<Decision, number>;
  byStatus: Record<TreatmentStatus, number>;
  overdue: number;
  dueSoon: number;
  noDate: number;
  carried: number;
}

export function planSummary(a: Assessment, today: ISODate): PlanSummary {
  const rows = requiringTreatment(a);
  const out: PlanSummary = {
    required: rows.length,
    decided: 0,
    byDecision: { mitigate: 0, transfer: 0, avoid: 0, accept: 0 },
    byStatus: { 'not-started': 0, 'in-progress': 0, blocked: 0, done: 0 },
    overdue: 0,
    dueSoon: 0,
    noDate: 0,
    carried: 0,
  };
  for (const { treatment: t } of rows) {
    if (!t || !t.decision) continue;
    out.decided += 1;
    out.byDecision[t.decision] += 1;
    if (t.carriedFrom) out.carried += 1;
    if (!needsWork(t)) continue;
    out.byStatus[t.status] += 1;
    const tm = timing(t, today).timing;
    if (tm === 'overdue') out.overdue += 1;
    else if (tm === 'due-soon') out.dueSoon += 1;
    else if (tm === 'no-date') out.noDate += 1;
  }
  return out;
}
