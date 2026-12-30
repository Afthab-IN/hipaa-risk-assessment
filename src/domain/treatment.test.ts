import { describe, expect, it } from 'vitest';
import { makeAssessment, mitigation, rate, scenario, TODAY } from './fixtures.test-helpers';
import {
  TransitionError,
  emptyTreatment,
  planSummary,
  requiringTreatment,
  suggestedDueDate,
  timing,
  transition,
} from './treatment';

describe('timing and overdue math', () => {
  it('counts whole days overdue', () => {
    expect(timing(mitigation('x', { dueDate: '2026-12-18' }), TODAY)).toEqual({
      timing: 'overdue',
      daysOverdue: 12,
      daysLeft: -12,
      progress: 0,
    });
  });

  it('is not overdue on the due date itself', () => {
    expect(timing(mitigation('x', { dueDate: TODAY }), TODAY)).toMatchObject({
      timing: 'due-soon',
      daysLeft: 0,
    });
  });

  it('marks due soon up to and including 14 days, on track after', () => {
    expect(timing(mitigation('x', { dueDate: '2027-01-13' }), TODAY)).toMatchObject({
      timing: 'due-soon',
      daysLeft: 14,
    });
    expect(timing(mitigation('x', { dueDate: '2027-01-14' }), TODAY)).toMatchObject({
      timing: 'on-track',
      daysLeft: 15,
    });
  });

  it('counts across a daylight saving change and a leap day without drifting', () => {
    expect(timing(mitigation('x', { dueDate: '2027-03-01' }), '2027-03-20')).toMatchObject({
      daysOverdue: 19,
    });
    expect(timing(mitigation('x', { dueDate: '2028-03-01' }), '2028-02-28').daysLeft).toBe(2);
  });

  it('done items are never overdue, and progress comes from milestones', () => {
    const t = mitigation('x', {
      dueDate: '2026-01-01',
      milestones: [
        { id: 'm1', text: 'a', done: true },
        { id: 'm2', text: 'b', done: false },
        { id: 'm3', text: 'c', done: false },
      ],
    });
    expect(timing(t, TODAY)).toMatchObject({ timing: 'overdue', progress: 33 });
    expect(timing({ ...t, status: 'done' }, TODAY)).toEqual({
      timing: 'done',
      daysOverdue: 0,
      daysLeft: null,
      progress: 100,
    });
  });

  it('accepted risks and undecided items have no timing', () => {
    expect(timing(mitigation('x', { decision: 'accept', dueDate: '2020-01-01' }), TODAY).timing).toBe(
      'not-applicable',
    );
    expect(timing(emptyTreatment('x'), TODAY).timing).toBe('not-applicable');
    expect(timing(mitigation('x', { dueDate: '' }), TODAY).timing).toBe('no-date');
  });
});

describe('status transitions', () => {
  const withMilestones = mitigation('x', {
    status: 'in-progress',
    milestones: [
      { id: 'm1', text: 'a', done: true },
      { id: 'm2', text: 'b', done: false },
    ],
  });

  it('will not close an item with open milestones', () => {
    expect(() => transition(withMilestones, 'done', TODAY)).toThrow('Finish the 1 open milestone first.');
  });

  it('records the completion date when done and clears it when reopened', () => {
    const all = {
      ...withMilestones,
      milestones: withMilestones.milestones.map((m) => ({ ...m, done: true })),
    };
    const done = transition(all, 'done', TODAY);
    expect(done).toMatchObject({ status: 'done', completedOn: TODAY });
    expect(transition(done, 'in-progress', TODAY)).toMatchObject({ status: 'in-progress', completedOn: '' });
  });

  it('requires a reason to block and clears it when unblocked', () => {
    expect(() => transition(withMilestones, 'blocked', TODAY, ' ')).toThrow(TransitionError);
    const blocked = transition(withMilestones, 'blocked', TODAY, ' Vendor ticket open ');
    expect(blocked).toMatchObject({ status: 'blocked', blockedReason: 'Vendor ticket open' });
    expect(transition(blocked, 'in-progress', TODAY).blockedReason).toBe('');
  });

  it('refuses to track status on accepted risks', () => {
    expect(() => transition(mitigation('x', { decision: 'accept' }), 'done', TODAY)).toThrow(TransitionError);
  });
});

describe('plan', () => {
  it('suggests sooner due dates for higher risks', () => {
    expect(suggestedDueDate(5, TODAY)).toBe('2027-01-29');
    expect(suggestedDueDate(4, TODAY)).toBe('2027-02-28');
    expect(suggestedDueDate(3, TODAY)).toBe('2027-04-29');
  });

  it('lists risks at or above the threshold, highest first', () => {
    const a = makeAssessment();
    a.scenarios.push(
      scenario('RS-03', {
        threatEventId: 'TE-RANSOM',
        vulnerabilityId: 'V-PATCH',
        rating: rate(4, 4, { a: 5 }, 'x'),
      }),
    );
    a.scenarios.push(
      scenario('RS-04', { threatEventId: 'TE-SNOOP', vulnerabilityId: 'V-RBAC', rating: null }),
    );
    expect(requiringTreatment(a).map((r) => [r.scenario.id, r.scored.level])).toEqual([
      ['RS-03', 5],
      ['RS-01', 4],
    ]);
  });

  it('summarises decisions, statuses and timing', () => {
    const a = makeAssessment();
    a.scenarios.push(
      scenario('RS-03', {
        threatEventId: 'TE-RANSOM',
        vulnerabilityId: 'V-PATCH',
        rating: rate(4, 4, { a: 5 }, 'x'),
      }),
    );
    a.scenarios.push(
      scenario('RS-04', {
        threatEventId: 'TE-SNOOP',
        vulnerabilityId: 'V-RBAC',
        rating: rate(3, 3, { c: 3 }),
      }),
    );
    a.scenarios.push(
      scenario('RS-05', {
        threatEventId: 'TE-DEVICE',
        vulnerabilityId: 'V-FDE',
        rating: rate(3, 3, { c: 3 }),
      }),
    );
    a.treatments = {
      'RS-01': mitigation('RS-01', { dueDate: '2026-12-01', status: 'in-progress', carriedFrom: 'SRA-2025' }),
      'RS-03': mitigation('RS-03', { decision: 'transfer', dueDate: '2027-01-05' }),
      'RS-04': mitigation('RS-04', { decision: 'accept', justification: 'ok', approver: 'COO' }),
    };
    expect(planSummary(a, TODAY)).toEqual({
      required: 4,
      decided: 3,
      byDecision: { mitigate: 1, transfer: 1, avoid: 0, accept: 1 },
      byStatus: { 'not-started': 1, 'in-progress': 1, blocked: 0, done: 0 },
      overdue: 1,
      dueSoon: 1,
      noDate: 0,
      carried: 1,
    });
  });
});
