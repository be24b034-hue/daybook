import { useEffect, useRef, useState } from 'react';
import { Camera, ChevronLeft, ChevronRight } from 'lucide-react';
import { done, offset, pretty, setDay, taskSeries, validDay, type Task } from './model';
import { journalDraftKey, useAction, useJournal } from './state';
import { useJournalPdf } from './journal-export';
import { Action, IconAction, Modal, Photo } from './ui';

export function TaskProgress({ task, initialDate, onClose }: { task: Task; initialDate: string; onClose: () => void }) {
  const { data, today, change, notice, addTaskPhotos, removeTaskPhoto } = useJournal(), run = useAction();
  const [date, setDate] = useState(initialDate > today ? today : initialDate);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState<string>();
  const [confirmed, setConfirmed] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const linked = data.tasks.filter(item => taskSeries(item) === taskSeries(task));
  const notes = new Map(linked.flatMap(item => Object.entries(item.progressNotes ?? {})));
  const days = new Map<string, { taskId: string; name: string; date?: string }[]>();
  const addDay = (day: string, taskId: string, names: string[], dated?: string) => {
    days.set(day, [...(days.get(day) ?? []), ...names.map(name => ({ taskId, name, date: dated }))]);
  };
  for (const item of linked) {
    if (item.photos?.length) addDay(item.start, item.id, item.photos);
    for (const [day, names] of Object.entries(item.progressPhotos ?? {})) addDay(day, item.id, names, day);
  }
  const completed = new Set(Object.keys(data.days).filter(day => linked.some(item => done(data, day, item.id))));
  const timeline = [...new Set([...days.keys(), ...notes.keys(), ...completed])].sort((a, b) => b.localeCompare(a));
  const photos = timeline.flatMap(day => days.get(day) ?? []);
  const activePhoto = photos.findIndex(photo => photo.name === opened);
  const canLog = validDay(date) && date <= today;

  async function saveNote(value: string) {
    await change(current => ({
      ...current, tasks: current.tasks.map(item => {
        if (taskSeries(item) !== taskSeries(task)) return item;
        if (item.id !== task.id && !item.progressNotes?.[date]) return item;
        const progressNotes = { ...item.progressNotes };
        delete progressNotes[date];
        if (item.id === task.id && value) progressNotes[date] = value;
        return { ...item, progressNotes };
      }),
    }));
    notice(value ? 'Progress note saved.' : 'Progress note removed.');
  }

  async function upload(files: File[]) {
    setBusy(true);
    try { await addTaskPhotos(task.id, date, files); }
    finally { setBusy(false); }
  }

  return <Modal title="Task progress" onClose={() => { if (!busy) onClose(); }} className="task-progress-dialog">
    <h3>{task.title}</h3>
    <p className="muted">{days.size} {days.size === 1 ? 'photo day' : 'photo days'} · {completed.size} {completed.size === 1 ? 'day completed' : 'days completed'}</p>
    <div className="progress-upload">
      <label className="field"><span>Photo date</span><input type="date" value={date} max={today} onChange={event => setDate(event.target.value)} /></label>
      <Action variant="primary" icon={Camera} onClick={() => input.current?.click()} disabled={busy || !canLog}>{busy ? 'Saving photos…' : 'Add progress photos'}</Action>
      <input ref={input} hidden aria-label="Choose progress photos" type="file" accept="image/*" multiple onChange={event => {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = '';
        if (files.length && canLog) run(upload(files));
      }} />
    </div>
    {canLog && <ProgressNote key={date} initial={notes.get(date) ?? ''} save={saveNote} />}
    {activePhoto >= 0 && <figure className="progress-viewer">
      <Photo name={opened} alt="Selected progress photo" />
      <div className="photo-view-controls">
        <IconAction icon={ChevronLeft} label="Previous progress photo" disabled={activePhoto === 0} onClick={() => setOpened(photos[activePhoto - 1].name)} />
        <span>{activePhoto + 1} of {photos.length}</span>
        <IconAction icon={ChevronRight} label="Next progress photo" disabled={activePhoto === photos.length - 1} onClick={() => setOpened(photos[activePhoto + 1].name)} />
        <Action onClick={() => setOpened(undefined)}>Close photo</Action>
      </div>
    </figure>}
    {!timeline.length && <p className="muted">Photos, notes, and completed days will appear here.</p>}
    <div className="task-photo-timeline">
      {timeline.map(day => <section key={day}>
        <h4>{pretty(day, { dateStyle: 'long' })}{completed.has(day) && <small>Completed</small>}</h4>
        {notes.get(day) && <p className="timeline-note">{notes.get(day)}</p>}
        {Boolean(days.get(day)?.length) && <ul>{days.get(day)?.map(({ taskId, name, date }, index) => {
          const photoKey = taskId + '/' + name;
          return <li key={photoKey}>
            <button type="button" aria-label={'View photo ' + (index + 1) + ' from ' + pretty(day, { dateStyle: 'long' })} onClick={() => setOpened(name)}><Photo name={name} alt="" /></button>
            {confirmed === photoKey ? <div className="photo-delete-options">
              <button type="button" onClick={() => run(removeTaskPhoto(taskId, name, date).then(() => { setConfirmed(undefined); if (opened === name) setOpened(undefined); }))}>Delete</button>
              <button type="button" onClick={() => setConfirmed(undefined)}>Keep</button>
            </div> : <button className="photo-remove" type="button" aria-label={'Remove progress photo ' + (index + 1)} onClick={() => setConfirmed(photoKey)}>Remove</button>}
          </li>;
        })}</ul>}
      </section>)}
    </div>
  </Modal>;
}

function ProgressNote({ initial, save }: { initial: string; save: (value: string) => Promise<void> }) {
  const [note, setNote] = useState(initial);
  const [busy, setBusy] = useState(false);
  const run = useAction();
  return <details className="progress-note-editor">
    <summary>{initial ? 'Edit progress note' : 'Add a progress note'}</summary>
    <form onSubmit={event => {
      event.preventDefault();
      setBusy(true);
      const value = note.trim();
      run(save(value).then(() => setNote(value)).finally(() => setBusy(false)));
    }}>
      <label className="field"><span>Progress note</span><textarea value={note} rows={3} maxLength={4000} disabled={busy}
        placeholder="What changed? What will you try next?" onChange={event => setNote(event.target.value)} /></label>
      <Action type="submit" disabled={busy || note.trim() === initial}>Save progress note</Action>
    </form>
  </details>;
}

function readJournalDrafts(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(journalDraftKey) ?? '{}') ?? {}; }
  catch { return {}; }
}

export function JournalPage({ initialDate }: { initialDate: string }) {
  const { today, data } = useJournal();
  const [date, setDate] = useState(initialDate > today ? today : initialDate);
  const [drafts, setDrafts] = useState(readJournalDrafts);
  const [query, setQuery] = useState('');
  const [draftError, setDraftError] = useState(false);
  const pdf = useJournalPdf();
  const updateDraft = (value?: string, expected?: string) => {
    setDrafts(current => {
      if (expected !== undefined && current[date] !== expected) return current;
      const next = { ...current };
      if (value === undefined) delete next[date];
      else next[date] = value;
      try { localStorage.setItem(journalDraftKey, JSON.stringify(next)); }
      catch { queueMicrotask(() => setDraftError(true)); }
      return next;
    });
  };
  const entries = [...new Set([...Object.keys(drafts), ...Object.keys(data.days).filter(day => data.days[day].journal?.trim())])]
    .sort((a, b) => b.localeCompare(a));
  const matching = entries.filter(day => {
    const needle = query.trim().toLocaleLowerCase();
    return [day, drafts[day], data.days[day]?.journal].some(value => value?.toLocaleLowerCase().includes(needle));
  });
  return <section className="journal-page">
    <header className="journal-heading"><h1>Daily notes</h1><div>
      {date !== today && <Action variant="quiet" onClick={() => setDate(today)}>Today</Action>}
      <IconAction icon={ChevronLeft} label="Previous journal day" onClick={() => setDate(offset(date, -1))} />
      <IconAction icon={ChevronRight} label="Next journal day" disabled={date === today} onClick={() => setDate(offset(date, 1))} />
    </div></header>
    <JournalEntry key={date} date={date} draft={drafts[date]} onDraft={updateDraft} onExport={pdf.autoExport} />
    {pdf.controls(date, drafts[date] ?? data.days[date]?.journal ?? '')}
    <p className="journal-export-status" role="status">{pdf.status}</p>
    {draftError && <p role="status">Draft storage is full or unavailable. Use Save entry before leaving.</p>}
    {entries.length > 0 && <section className="journal-index"><h2>Entries</h2>
      <label className="field"><span>Search journal</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
      {!matching.length && <p className="muted">No entries match your search.</p>}
      {matching.map(day => <button type="button" key={day} aria-current={day === date ? 'date' : undefined} onClick={() => setDate(day)}>
        <time dateTime={day}>{pretty(day, { dateStyle: 'medium' })}</time>
        <span>{(drafts[day] ?? data.days[day]?.journal)?.trim().split('\n')[0] || 'Untitled entry'}</span>
        {drafts[day] !== undefined && <small>Draft</small>}
      </button>)}
    </section>}
  </section>;
}

function JournalEntry({ date, draft, onDraft, onExport }: {
  date: string;
  draft?: string;
  onDraft: (text?: string, expected?: string) => void;
  onExport: (date: string, text: string) => void;
}) {
  const { data, change } = useJournal();
  const saved = data.days[date]?.journal ?? '';
  const text = draft ?? saved;
  const pending = useRef<string | undefined>(undefined);
  const latest = useRef(draft);
  latest.current = draft;
  const [status, setStatus] = useState('');
  const persist = useRef(() => {});
  persist.current = () => {
    const value = latest.current;
    if (value === undefined || value === pending.current) return;
    pending.current = value;
    setStatus('Saving…');
    const journal = value.trimEnd();
    void change(current => setDay(current, date, { journal: journal || undefined })).then(() => {
      onDraft(undefined, value);
      onExport(date, journal);
      setStatus('Saved on this device');
    }).catch(() => setStatus('Could not save. Your draft is still here.')).finally(() => {
      if (pending.current === value) pending.current = undefined;
    });
  };
  useEffect(() => {
    if (draft === undefined) return;
    const timer = window.setTimeout(() => persist.current(), 650);
    return () => window.clearTimeout(timer);
  }, [draft]);
  useEffect(() => () => persist.current(), []);
  return <form className="journal-entry" onSubmit={event => { event.preventDefault(); persist.current(); }}>
    <label htmlFor="journal-entry"><time dateTime={date}>{pretty(date, { dateStyle: 'full' })}</time></label>
    <textarea id="journal-entry" value={text} rows={9} maxLength={20000} placeholder="What’s on your mind?"
      onChange={event => {
        const value = event.target.value;
        onDraft(value === saved && pending.current === undefined ? undefined : value);
        setStatus('Editing');
      }} />
    <div className="journal-actions">
      <Action variant="primary" type="submit" disabled={draft === undefined}>Save now</Action>
      <span role="status">{status || (draft !== undefined ? 'Draft on this device' : saved ? 'Saved on this device' : '')}</span>
    </div>
  </form>;
}
