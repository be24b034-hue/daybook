import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { deletePhoto, importBackup, preparePhoto, putPhoto, read, replace, write } from './data';
import { fresh, key, setDay, streaks, attachmentNames, type Data, type NoteDocument } from './model';

export const journalDraftKey = 'daybook-journal-drafts';
export const stickyDraftPrefix = 'daybook-sticky-draft:';
export const documentDraftPrefix = 'daybook-document-draft:';

type Toast = { id: string; message: string; action?: () => void; label: string };
type Store = {
  data: Data; today: string; celebrate: number; toasts: Toast[]; dismissToast: (id: string) => void; notice: (message: string, action?: () => void, label?: string) => void;
  change: (fn: (data: Data) => Data) => Promise<void>;
  addDocumentImages: (documentId: string, files: File[]) => Promise<NoteDocument | undefined>;
  addTaskPhotos: (taskId: string, date: string, files: File[]) => Promise<void>;
  removeTaskPhoto: (taskId: string, name: string, date?: string) => Promise<void>;
  removeDailyPhoto: (date: string) => Promise<void>;
  attach: (date: string, file: File) => Promise<void>;
  restore: (file: File) => Promise<void>; clear: () => Promise<void>;
};
const Context = createContext<Store | null>(null);
export function StoreProvider({ children, loading }: { children: ReactNode; loading: ReactNode }) {
  const [data, setData] = useState<Data>();
  const [error, setError] = useState(false);
  const [today, setToday] = useState(key);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const toastTimers = useRef<number[]>([]);
  const [celebrate, setCelebrate] = useState(0);
  const ref = useRef<Data>(fresh());
  const queue = useRef<Promise<void>>(Promise.resolve());
  const dismissToast = useCallback((id: string) => setToasts(current => current.filter(item => item.id !== id)), []);
  const notice = useCallback((message: string, action?: () => void, label = 'Undo') => {
    const id = crypto.randomUUID();
    setToasts(current => [...current.slice(-2), { id, message, action, label }]);
    const timer = window.setTimeout(() => {
      dismissToast(id);
      toastTimers.current = toastTimers.current.filter(value => value !== timer);
    }, action ? 6200 : 3400);
    toastTimers.current.push(timer);
  }, [dismissToast]);
  const enqueue = useCallback((fn: () => Promise<void>) => {
    const next = queue.current.catch(() => {}).then(fn);
    queue.current = next;
    return next;
  }, []);
  const commit = useCallback(async (next: Data) => {
    if (next === ref.current) return;
    const streak = streaks(next, key());
    const award = [7, 30, 100].includes(streak.current) && !next.milestones.includes(streak.current);
    const saved = { ...next, best: streak.best, milestones: award ? [...next.milestones, streak.current] : next.milestones };
    const removed = new Set(attachmentNames(ref.current));
    for (const name of attachmentNames(saved)) removed.delete(name);
    await write(saved);
    ref.current = saved;
    setData(saved);
    await Promise.allSettled([...removed].map(deletePhoto));
    if (award) setCelebrate(streak.current);
  }, []);
  useEffect(() => {
    let alive = true;
    read().then(value => {
      if (!alive) return;
      ref.current = value;
      setData(value);
    }).catch(() => { if (alive) setError(true); });
    const refresh = () => setToday(key());
    const timer = window.setInterval(refresh, 20_000);
    document.addEventListener('visibilitychange', refresh);
    return () => { alive = false; clearInterval(timer); document.removeEventListener('visibilitychange', refresh); };
  }, []);
  useEffect(() => () => toastTimers.current.forEach(clearTimeout), []);
  useEffect(() => {
    if (!celebrate) return;
    const timer = window.setTimeout(() => setCelebrate(0), 3600);
    return () => clearTimeout(timer);
  }, [celebrate]);
  const change = useCallback((fn: (data: Data) => Data) => enqueue(() => commit(fn(ref.current))), [commit, enqueue]);
  const attach = (date: string, file: File) => enqueue(async () => {
    const blob = await preparePhoto(file);
    const previous = ref.current.days[date]?.photo;
    const filename = await putPhoto(blob);
    try { await commit(setDay(ref.current, date, { photo: filename })); }
    catch (err) { await deletePhoto(filename); throw err; }
    if (previous) await deletePhoto(previous);
  });
  const removeDailyPhoto = (date: string) => enqueue(async () => {
    const previous = ref.current.days[date]?.photo;
    if (!previous) return;
    await commit(setDay(ref.current, date, { photo: undefined }));
    await deletePhoto(previous);
  });
  const addDocumentImages = async (documentId: string, files: File[]) => {
    let updated: NoteDocument | undefined;
    await enqueue(async () => {
      const current = ref.current;
      const note = current.documents?.find(item => item.id === documentId);
      if (!note || !files.length) return;
      const images = [];
      try {
        for (const file of files) images.push({ id: await putPhoto(await preparePhoto(file)), name: file.name, width: 100 });
        updated = { ...note, images: [...(note.images ?? []), ...images] };
        await commit({ ...current, documents: current.documents?.map(item => item.id === documentId ? updated! : item) });
      } catch (error) {
        await Promise.allSettled(images.map(image => deletePhoto(image.id)));
        throw error;
      }
    });
    return updated;
  };
  const addTaskPhotos = (taskId: string, date: string, files: File[]) => enqueue(async () => {
    const current = ref.current;
    const task = current.tasks.find(item => item.id === taskId);
    if (!task) throw new Error('This task is no longer available.');
    if (!files.length) return;
    const names: string[] = [];
    try {
      for (const file of files) names.push(await putPhoto(await preparePhoto(file)));
      const progressPhotos = { ...task.progressPhotos, [date]: [...(task.progressPhotos?.[date] ?? []), ...names] };
      await commit({ ...current, tasks: current.tasks.map(item => item.id === taskId ? { ...item, progressPhotos } : item) });
    } catch (error) {
      await Promise.allSettled(names.map(deletePhoto));
      throw error;
    }
  });
  const removeTaskPhoto = (taskId: string, name: string, date?: string) => change(current => ({
    ...current, tasks: current.tasks.map(task => {
      if (task.id !== taskId) return task;
      if (!date) return { ...task, photos: task.photos?.filter(photo => photo !== name) };
      const progressPhotos = { ...task.progressPhotos };
      const remaining = progressPhotos[date]?.filter(photo => photo !== name);
      if (remaining?.length) progressPhotos[date] = remaining;
      else delete progressPhotos[date];
      return { ...task, progressPhotos };
    }),
  }));
  const restore = (file: File) => enqueue(async () => {
    const incoming = await importBackup(file);
    await replace(incoming.data, incoming.images);
    ref.current = incoming.data;
    setData(incoming.data);
    clearJournalDrafts();
  });
  const clear = () => enqueue(async () => {
    const value = { ...fresh(), settings: { ...ref.current.settings, morning: '', evening: '', photoReminder: '' } };
    await replace(value, []);
    ref.current = value;
    setData(value);
    clearJournalDrafts();
  });
  if (error) return <div className="boot-error">Daybook couldn’t open its local journal. Check that this browser allows local storage and reload.</div>;
  if (!data) return loading;
  return <Context.Provider value={{ data, today, celebrate, toasts, dismissToast, notice, change, attach, removeDailyPhoto, addDocumentImages, addTaskPhotos, removeTaskPhoto, restore, clear }}>{children}</Context.Provider>;
}
function clearJournalDrafts() {
  try {
    localStorage.removeItem(journalDraftKey);
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(stickyDraftPrefix) || key.startsWith(documentDraftPrefix)) localStorage.removeItem(key);
    }
  } catch { /* Storage may be disabled. */ }
}

export function useJournal() {
  const store = useContext(Context);
  if (!store) throw new Error('Journal provider missing');
  return store;
}

export function useAction() {
  const { notice } = useJournal();
  return (action: Promise<unknown>) => { void action.catch(error => notice(error instanceof Error ? error.message : 'Please try again.')); };
}

