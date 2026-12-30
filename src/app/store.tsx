import { liveQuery } from 'dexie';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { SraDB } from '../data/db';
import * as repo from '../data/repo';
import { toISODate } from '../domain/dates';
import type { Assessment, ISODate } from '../domain/types';

export interface Notice {
  id: number;
  text: string;
  tone: 'ok' | 'error';
}

interface StoreValue {
  status: 'loading' | 'ready' | 'error';
  error: string;
  db: SraDB;
  assessments: Assessment[];
  meta: repo.Meta;
  today: ISODate;
  /** Pending writes; drives the "Saving" indicator. */
  pending: number;
  get: (id: string | undefined) => Assessment | undefined;
  /** Applies an edit to a draft and saves it. Errors become notices instead of exceptions. */
  edit: (id: string, fn: (draft: Assessment) => Assessment) => Promise<boolean>;
  /** Runs any repository operation with error reporting and an optional success notice. */
  run: <T>(fn: (db: SraDB, now: Date) => Promise<T>, success?: string) => Promise<T | undefined>;
  reset: () => Promise<void>;
  notices: Notice[];
  notify: (text: string, tone?: Notice['tone']) => void;
  dismiss: (id: number) => void;
}

const Ctx = createContext<StoreValue | null>(null);

const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

export function StoreProvider({ children }: { children: ReactNode }) {
  const db = useMemo(() => new SraDB(), []);
  const [status, setStatus] = useState<StoreValue['status']>('loading');
  const [error, setError] = useState('');
  const [assessments, setAssessments] = useState<Assessment[]>([]);
  const [meta, setMeta] = useState<repo.Meta>({ seededAt: '', startHereHidden: false });
  const [pending, setPending] = useState(0);
  const [notices, setNotices] = useState<Notice[]>([]);
  const nextId = useRef(1);
  const today = useMemo(() => toISODate(new Date()), []);

  const dismiss = useCallback((id: number) => setNotices((n) => n.filter((x) => x.id !== id)), []);
  const notify = useCallback(
    (text: string, tone: Notice['tone'] = 'ok') => {
      const id = nextId.current++;
      setNotices((n) => [...n.slice(-2), { id, text, tone }]);
      window.setTimeout(() => dismiss(id), tone === 'error' ? 8000 : 4000);
    },
    [dismiss],
  );

  useEffect(() => {
    let cancelled = false;
    let subs: { unsubscribe: () => void }[] = [];
    repo
      .ensureSeeded(db, new Date())
      .then(() => {
        if (cancelled) return;
        // liveQuery re-runs when any tab writes to these tables, so two open tabs stay in step.
        subs = [
          liveQuery(() => repo.listAssessments(db)).subscribe({
            next: (list) => {
              setAssessments(list);
              setStatus('ready');
            },
            error: (e: unknown) => {
              setError(message(e));
              setStatus('error');
            },
          }),
          liveQuery(() => repo.loadMeta(db)).subscribe({ next: setMeta }),
        ];
      })
      .catch((e: unknown) => {
        if (cancelled) return;
        setError(message(e));
        setStatus('error');
      });
    return () => {
      cancelled = true;
      subs.forEach((s) => s.unsubscribe());
    };
  }, [db]);

  const run = useCallback(
    async <T,>(fn: (db: SraDB, now: Date) => Promise<T>, success?: string): Promise<T | undefined> => {
      setPending((p) => p + 1);
      try {
        const r = await fn(db, new Date());
        if (success) notify(success);
        return r;
      } catch (e) {
        notify(message(e), 'error');
        return undefined;
      } finally {
        setPending((p) => p - 1);
      }
    },
    [db, notify],
  );

  const edit = useCallback(
    async (id: string, fn: (draft: Assessment) => Assessment) =>
      (await run((d, now) => repo.update(d, id, fn, now))) !== undefined,
    [run],
  );

  const reset = useCallback(async () => {
    await run((d, now) => repo.resetDemo(d, now), 'Demo data reset to the starting point.');
  }, [run]);

  const get = useCallback((id: string | undefined) => assessments.find((a) => a.id === id), [assessments]);

  const value: StoreValue = {
    status,
    error,
    db,
    assessments,
    meta,
    today,
    pending,
    get,
    edit,
    run,
    reset,
    notices,
    notify,
    dismiss,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useStore(): StoreValue {
  const v = useContext(Ctx);
  if (!v) throw new Error('useStore outside StoreProvider');
  return v;
}

/** The draft being worked on: the newest draft, or the newest assessment if all are final. */
export function useCurrent(): Assessment | undefined {
  const { assessments } = useStore();
  return assessments.find((a) => a.status === 'draft') ?? assessments[0];
}

export function usePrior(a: Assessment | undefined): Assessment | null {
  const { get } = useStore();
  return a?.priorId ? (get(a.priorId) ?? null) : null;
}
