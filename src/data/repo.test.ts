import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { validateAll } from '../domain/validation';
import { SraDB } from './db';
import * as repo from './repo';
import { SEED_GAPS } from './seed';

let db: SraDB;
let n = 0;
const NOW = new Date(2026, 11, 30, 14, 5);
const later = (mins: number) => new Date(NOW.getTime() + mins * 60_000);

beforeEach(async () => {
  db = new SraDB(`test-${n++}`);
  await repo.ensureSeeded(db, NOW);
});

async function closeGaps(id = 'SRA-2026') {
  return repo.update(
    db,
    id,
    (d) => {
      d.treatments[SEED_GAPS.undecided] = {
        ...d.treatments['RS-08']!,
        scenarioId: SEED_GAPS.undecided,
        plan: 'Disable anonymous links tenant-wide.',
        milestones: [],
      };
      d.treatments[SEED_GAPS.missingOwner]!.owner = 'Owen Delacroix';
      return d;
    },
    later(1),
  );
}

describe('repository (IndexedDB)', () => {
  it('seeds once, even when two tabs race', async () => {
    const before = await repo.listAssessments(db);
    await Promise.all([repo.ensureSeeded(db, later(1)), repo.ensureSeeded(db, later(2))]);
    const after = await repo.listAssessments(db);
    expect(after.map((a) => a.id)).toEqual(['SRA-2026', 'SRA-2025']);
    expect(after).toEqual(before);
    expect((await repo.loadMeta(db)).seededAt).toBe(NOW.toISOString());
  });

  it('saves edits and resumes them from a fresh connection', async () => {
    await repo.update(db, 'SRA-2026', (d) => ({ ...d, tolerance: 'Updated tolerance' }), later(5));
    await repo.setStep(db, 'SRA-2026', 'controls');
    const reopened = new SraDB(db.name);
    const a = (await reopened.assessments.get('SRA-2026'))!;
    expect(a.tolerance).toBe('Updated tolerance');
    expect(a.currentStep).toBe('controls');
    expect(a.updatedAt).toBe(later(5).toISOString());
    reopened.close();
  });

  it('keeps both edits when two tabs save at the same time', async () => {
    await Promise.all([
      repo.update(db, 'SRA-2026', (d) => ({ ...d, tolerance: 'From tab A' }), later(1)),
      repo.update(db, 'SRA-2026', (d) => ({ ...d, scope: { ...d.scope, notes: 'From tab B' } }), later(1)),
    ]);
    const a = (await db.assessments.get('SRA-2026'))!;
    expect(a.tolerance).toBe('From tab A');
    expect(a.scope.notes).toBe('From tab B');
  });

  it('refuses to edit, delete or carry forward the wrong things', async () => {
    await expect(repo.update(db, 'SRA-2025', (d) => ({ ...d, tolerance: 'x' }), NOW)).rejects.toThrow(
      /read-only/,
    );
    await expect(repo.deleteDraft(db, 'SRA-2025')).rejects.toThrow(/cannot be deleted/);
    await expect(repo.startNext(db, 'SRA-2026', NOW)).rejects.toThrow(/final, signed/);
    await expect(repo.startNext(db, 'SRA-2025', NOW)).rejects.toThrow(/already exists/);
    await expect(repo.reopenAssessment(db, 'SRA-2025', NOW)).rejects.toThrow(/was built from this one/);
    await expect(repo.update(db, 'SRA-1999', (d) => d, NOW)).rejects.toThrow(/not found/);
  });

  it('runs the whole sign-off: close gaps, sign, finalize, then carry forward', async () => {
    await expect(repo.signOff(db, 'SRA-2026', 'executive', 'Elaine Mwangi', 'COO', NOW)).rejects.toThrow(
      'Finish these steps before sign-off: Treatment plan.',
    );
    await closeGaps();
    await repo.signOff(db, 'SRA-2026', 'security-officer', 'Renata Alvarez', 'IT Director', later(2));
    await expect(repo.finalizeAssessment(db, 'SRA-2026', later(3))).rejects.toThrow(/both signatures/);
    await repo.signOff(db, 'SRA-2026', 'executive', 'Elaine Mwangi', 'COO', later(3));
    const final = await repo.finalizeAssessment(db, 'SRA-2026', later(4));
    expect(final.status).toBe('final');
    expect(validateAll(final).report.complete).toBe(true);

    const next = await repo.startNext(db, 'SRA-2026', new Date(2027, 10, 1));
    expect(next.id).toBe('SRA-2027');
    expect(next.priorId).toBe('SRA-2026');
    expect(Object.values(next.treatments).every((t) => t.decision !== 'accept' && t.status !== 'done')).toBe(
      true,
    );
    expect((await repo.listAssessments(db)).map((a) => a.id)).toEqual(['SRA-2027', 'SRA-2026', 'SRA-2025']);

    await repo.deleteDraft(db, 'SRA-2027');
    const reopened = await repo.reopenAssessment(db, 'SRA-2026', later(10));
    expect(reopened).toMatchObject({ status: 'draft', signOffs: [] });
  });

  it('drops signatures when a signed draft is edited', async () => {
    await closeGaps();
    await repo.signOff(db, 'SRA-2026', 'security-officer', 'Renata Alvarez', 'IT Director', later(2));
    await repo.update(db, 'SRA-2026', (d) => ({ ...d, threshold: 4 }), later(3));
    expect((await db.assessments.get('SRA-2026'))!.signOffs).toEqual([]);
  });

  it('removes one signature on request', async () => {
    await closeGaps();
    await repo.signOff(db, 'SRA-2026', 'security-officer', 'Renata Alvarez', 'IT Director', later(2));
    await repo.removeSignature(db, 'SRA-2026', 'security-officer', later(3));
    expect((await db.assessments.get('SRA-2026'))!.signOffs).toEqual([]);
  });

  it('resets the demo and remembers the Start here preference until then', async () => {
    await repo.setStartHereHidden(db, true);
    await repo.update(db, 'SRA-2026', (d) => ({ ...d, tolerance: 'Changed' }), later(1));
    expect((await repo.loadMeta(db)).startHereHidden).toBe(true);
    await repo.resetDemo(db, later(2));
    expect((await repo.loadMeta(db)).startHereHidden).toBe(false);
    expect((await db.assessments.get('SRA-2026'))!.tolerance).not.toBe('Changed');
  });
});
