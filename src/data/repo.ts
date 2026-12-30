import { toISODate } from '../domain/dates';
import { LifecycleError, applyEdit, finalize, reopen, sign, startNextAssessment } from '../domain/lifecycle';
import type { Assessment, SignRole, StepId } from '../domain/types';
import { STEPS } from '../domain/types';
import type { SraDB } from './db';
import { buildSeed } from './seed';

export { LifecycleError };

export interface Meta {
  seededAt: string;
  startHereHidden: boolean;
}

/** Seeds the demo once. Safe when two tabs race: the check and the writes share one transaction. */
export async function ensureSeeded(db: SraDB, now: Date): Promise<void> {
  await db.transaction('rw', db.meta, db.assessments, async () => {
    if (await db.meta.get('seededAt')) return;
    const { prior, current } = buildSeed(now);
    await db.assessments.bulkPut([prior, current]);
    await db.meta.put({ key: 'seededAt', value: now.toISOString() });
  });
}

export async function resetDemo(db: SraDB, now: Date): Promise<void> {
  await db.transaction('rw', db.meta, db.assessments, async () => {
    await db.assessments.clear();
    await db.meta.clear();
  });
  await ensureSeeded(db, now);
}

export async function loadMeta(db: SraDB): Promise<Meta> {
  const rows = await db.meta.toArray();
  const get = (k: string) => rows.find((r) => r.key === k)?.value ?? '';
  return { seededAt: get('seededAt'), startHereHidden: get('startHereHidden') === 'true' };
}

export async function setStartHereHidden(db: SraDB, hidden: boolean): Promise<void> {
  await db.meta.put({ key: 'startHereHidden', value: String(hidden) });
}

/** Newest year first. */
export async function listAssessments(db: SraDB): Promise<Assessment[]> {
  const all = await db.assessments.toArray();
  return all.sort((a, b) => b.year - a.year || b.createdAt.localeCompare(a.createdAt));
}

async function mustGet(db: SraDB, id: string): Promise<Assessment> {
  const a = await db.assessments.get(id);
  if (!a)
    throw new LifecycleError(`Assessment ${id} was not found. It may have been deleted in another tab.`);
  return a;
}

/** Applies an edit inside a transaction so two tabs editing at once cannot overwrite each other's changes. */
export async function update(
  db: SraDB,
  id: string,
  edit: (draft: Assessment) => Assessment,
  now: Date,
): Promise<Assessment> {
  return db.transaction('rw', db.assessments, async () => {
    const a = await mustGet(db, id);
    const next = applyEdit(a, edit, now.toISOString());
    if (next !== a) await db.assessments.put(next);
    return next;
  });
}

/** Remembers where the user was so the wizard resumes there. Allowed on final assessments too. */
export async function setStep(db: SraDB, id: string, step: StepId): Promise<void> {
  if (!STEPS.includes(step)) throw new RangeError(`Unknown step ${step}`);
  await db.assessments.update(id, { currentStep: step });
}

export async function signOff(
  db: SraDB,
  id: string,
  role: SignRole,
  name: string,
  title: string,
  now: Date,
): Promise<Assessment> {
  return db.transaction('rw', db.assessments, async () => {
    const next = sign(await mustGet(db, id), role, name, title, toISODate(now));
    await db.assessments.put({ ...next, updatedAt: now.toISOString() });
    return next;
  });
}

export async function removeSignature(db: SraDB, id: string, role: SignRole, now: Date): Promise<void> {
  await db.transaction('rw', db.assessments, async () => {
    const a = await mustGet(db, id);
    if (a.status === 'final') throw new LifecycleError('Reopen the assessment to change signatures.');
    await db.assessments.put({
      ...a,
      signOffs: a.signOffs.filter((s) => s.role !== role),
      updatedAt: now.toISOString(),
    });
  });
}

export async function finalizeAssessment(db: SraDB, id: string, now: Date): Promise<Assessment> {
  return db.transaction('rw', db.assessments, async () => {
    const next = finalize(await mustGet(db, id), toISODate(now));
    await db.assessments.put({ ...next, updatedAt: now.toISOString() });
    return next;
  });
}

export async function reopenAssessment(db: SraDB, id: string, now: Date): Promise<Assessment> {
  return db.transaction('rw', db.assessments, async () => {
    const a = await mustGet(db, id);
    const newer = (await db.assessments.toArray()).find((x) => x.priorId === id);
    if (newer) {
      throw new LifecycleError(
        `${newer.title} was built from this one. Reopening it would break that comparison.`,
      );
    }
    const next = { ...reopen(a), updatedAt: now.toISOString() };
    await db.assessments.put(next);
    return next;
  });
}

/** Starts next year's assessment from a final one. */
export async function startNext(db: SraDB, fromId: string, now: Date): Promise<Assessment> {
  return db.transaction('rw', db.assessments, async () => {
    const from = await mustGet(db, fromId);
    if (from.status !== 'final')
      throw new LifecycleError('Only a final, signed assessment can be carried forward.');
    const next = startNextAssessment(from, toISODate(now), now.toISOString());
    if (await db.assessments.get(next.id)) {
      throw new LifecycleError(`${next.id} already exists. Open it instead, or delete that draft first.`);
    }
    await db.assessments.put(next);
    return next;
  });
}

export async function deleteDraft(db: SraDB, id: string): Promise<void> {
  await db.transaction('rw', db.assessments, async () => {
    const a = await mustGet(db, id);
    if (a.status === 'final')
      throw new LifecycleError('Final assessments are records and cannot be deleted here.');
    await db.assessments.delete(id);
  });
}
