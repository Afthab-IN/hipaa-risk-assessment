import Dexie, { type Table } from 'dexie';
import type { Assessment } from '../domain/types';

export interface MetaRow {
  key: string;
  value: string;
}

/**
 * IndexedDB schema. Every assessment is one document; it never leaves this browser profile.
 * Saving on every change is what makes save and resume work: close the tab, come back, carry on.
 */
export class SraDB extends Dexie {
  meta!: Table<MetaRow, string>;
  assessments!: Table<Assessment, string>;

  constructor(name = 'hipaa-risk-assessment') {
    super(name);
    this.version(1).stores({
      meta: 'key',
      assessments: 'id, year, status',
    });
  }
}
