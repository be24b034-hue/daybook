import { RichBody } from './rich-body';
import type { EditorView } from 'prosemirror-view';
import { useEffect, useRef, useState } from 'react';
import { Camera, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import { deleteTrackedProgress, done, emptyDay, offset, pretty, setDay, taskSeries, validDay, type Task } from './model';
import { journalDraftKey, useAction, useJournal } from './state';
import { NoteFormatting, NotePreview } from './note-formatting';
import { useJournalPdf } from './journal-export';
import { dayNotesText, StickyBoard, type SaveJournalDay } from './sticky-notes';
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
    if (!names.length) return;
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

  async function erase(day?: string) {
    setBusy(true);
    try {
      await change(current => deleteTrackedProgress(current, taskSeries(task), day));
      setConfirmed(undefined);
      setOpened(undefined);
      notice(day ? 'Progress entry deleted.' : 'Task deleted.');
      if (!day) onClose();
    } finally { setBusy(false); }
  }
  function deleteControl(day?: string) {
    const target = day ?? 'task';
    const title = day ? 'Delete entry' : 'Delete task';
    if (confirmed !== target) return <Action icon={Trash2} variant="quiet" disabled={busy}
      onClick={() => setConfirmed(target)}>{title}</Action>;
    return <div className="progress-confirm" role="group" aria-label={title}>
      <p>{day ? 'Delete photos, notes and completion for ' + pretty(day, {dateStyle:'long'}) + '?' :
        'Delete “' + task.title + '” and all its occurrences, progress notes and photos?'}</p>
      <Action disabled={busy} onClick={() => setConfirmed(undefined)}>Cancel</Action>
      <Action variant="danger" disabled={busy} onClick={() => run(erase(day))}>Confirm delete</Action>
    </div>;
  }
  return <Modal title="Task progress" onClose={() => { if (!busy) onClose(); }} className="task-progress-dialog">
    <div className="progress-entry-head"><h3>{task.title}</h3>{deleteControl()}</div>
    <p className="muted">{photos.length} {photos.length === 1 ? 'photo' : 'photos'} · {days.size} {days.size === 1 ? 'photo day' : 'photo days'} · {completed.size} {completed.size === 1 ? 'day completed' : 'days completed'}</p>
    <div className="progress-upload">
      <label className="field"><span>Photo date</span><input type="date" value={date} max={today} onChange={event => setDate(event.target.value)} /></label>
      <Action variant="primary" icon={Camera} onClick={() => input.current?.click()} disabled={busy || !canLog}>{busy ? 'Saving photos…' : 'Add progress photos'}</Action>
      <input ref={input} hidden aria-label="Choose progress photos" type="file" accept="image/*" multiple onChange={event => {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = '';
        if (files.length && canLog) run(upload(files));
      }} />
    </div>
    {canLog && <ProgressNote key={date + '/' + (notes.get(date) ?? '')} initial={notes.get(date) ?? ''} save={saveNote} />}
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
        <div className="progress-entry-head"><h4>{pretty(day, { dateStyle: 'long' })}{completed.has(day) && <small>Completed</small>}</h4>{deleteControl(day)}</div>
        {notes.get(day) && <p className="timeline-note">{notes.get(day)}</p>}
        {Boolean(days.get(day)?.length) && <ul>{days.get(day)?.map(({ taskId, name, date }, index) => {
          const photoKey = taskId + '/' + name;
          return <li key={photoKey}>
            <button type="button" aria-label={'View photo ' + (index + 1) + ' from ' + pretty(day, { dateStyle: 'long' })} onClick={() => setOpened(name)}><Photo name={name} alt="" /></button>
            {confirmed === photoKey ? <div className="photo-delete-options">
              <button type="button" onClick={() => run(removeTaskPhoto(taskId, name, date).then(() => { setConfirmed(undefined); if (opened === name) setOpened(undefined); }))}>Delete</button>
              <button type="button" onClick={() => setConfirmed(undefined)}>Keep</button>
            </div> : <button className="photo-remove" type="button" aria-label={'Delete photo ' + (index + 1) + ' from ' + pretty(day, { dateStyle: 'long' })} onClick={() => setConfirmed(photoKey)}>Delete photo</button>}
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
      {initial && <Action variant="quiet" icon={Trash2} disabled={busy} onClick={() => {
        setBusy(true); run(save('').finally(() => setBusy(false)));
      }}>Delete note</Action>}
    </form>
  </details>;
}

function readJournalDrafts(): Record<string, string> {
  try { return JSON.parse(localStorage.getItem(journalDraftKey) ?? '{}') ?? {}; }
  catch { return {}; }
}

export function JournalPage({ initialDate }: { initialDate: string }) {
  const { today, data, change } = useJournal();
  const [date, setDate] = useState(initialDate > today ? today : initialDate);
  const [drafts, setDrafts] = useState(readJournalDrafts);
  const [query, setQuery] = useState('');
  const [draftError, setDraftError] = useState(false);
  const pdf = useJournalPdf();
  const save: SaveJournalDay = async patch => {
    let prior = emptyDay(), saved = emptyDay();
    await change(current => {
      prior = current.days[date] ?? emptyDay();
      const next = setDay(current, date, patch(prior));
      saved = next.days[date];
      return next;
    });
    const text = dayNotesText(saved);
    if (dayNotesText(prior) !== text) pdf.autoExport(date, text);
    for (const note of saved.stickies ?? []) {
      const previous = prior.stickies?.find(item => item.id === note.id);
      if ((note.text.trim() || previous?.text.trim()) && (previous?.text !== note.text || previous?.title !== note.title)) {
        pdf.autoSticky(date, note, previous?.text.trim() ? previous : undefined);
      }
    }
  };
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
  const entries = [...new Set([...Object.keys(drafts), ...Object.keys(data.days).filter(day => dayNotesText(data.days[day]))])]
    .sort((a, b) => b.localeCompare(a));
  const matching = entries.filter(day => {
    const needle = query.trim().toLocaleLowerCase();
    return [day, dayNotesText(data.days[day], drafts[day])].some(value => value?.toLocaleLowerCase().includes(needle));
  });
  return <section className="journal-page">
    <header className="journal-heading"><h1>Daily notes</h1><div>
      {date !== today && <Action variant="quiet" onClick={() => setDate(today)}>Today</Action>}
      <IconAction icon={ChevronLeft} label="Previous journal day" onClick={() => setDate(offset(date, -1))} />
      <IconAction icon={ChevronRight} label="Next journal day" disabled={date === today} onClick={() => setDate(offset(date, 1))} />
    </div></header>
    <JournalEntry key={date} date={date} draft={drafts[date]} onDraft={updateDraft} save={save} />
    <StickyBoard key={'stickies-' + date} notes={data.days[date]?.stickies ?? []} save={save} download={note => pdf.downloadSticky(date, note)} />
    {pdf.controls(date, dayNotesText(data.days[date], drafts[date]), data.days[date]?.stickies ?? [])}
    <p className="journal-export-status" role="status">{pdf.status}</p>
    {draftError && <p role="status">Draft storage is full or unavailable. Use Save entry before leaving.</p>}
    {entries.length > 0 && <section className="journal-index"><h2>Entries</h2>
      <label className="field"><span>Search journal</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
      {!matching.length && <p className="muted">No entries match your search.</p>}
      {matching.map(day => <button type="button" key={day} aria-current={day === date ? 'date' : undefined} onClick={() => setDate(day)}>
        <time dateTime={day}>{pretty(day, { dateStyle: 'medium' })}</time>
        <span>{(drafts[day] ?? data.days[day]?.journal)?.trim().split('\n')[0] || data.days[day]?.stickies?.find(note => note.text.trim())?.text || 'Untitled entry'}</span>
        {drafts[day] !== undefined && <small>Draft</small>}
      </button>)}
    </section>}
  </section>;
}

function JournalEntry({ date, draft, onDraft, save }: {
  date: string;
  draft?: string;
  onDraft: (text?: string, expected?: string) => void;
  save: SaveJournalDay;
}) {
  const { data } = useJournal();
  const saved = data.days[date]?.journal ?? '';
  const text = draft ?? saved;
  const input = useRef<EditorView>(null);
  const [preview, setPreview] = useState(false);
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
    const journal = value.trim() ? value : undefined;
    void save(() => ({ journal: journal || undefined })).then(() => {
      onDraft(undefined, value);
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
    <NoteFormatting input={input} preview={preview} toggle={() => setPreview(!preview)} />
    {preview ? <NotePreview text={text} /> : <RichBody editor={input} id="journal-entry" label="Journal entry"
      value={text} placeholder="What’s on your mind?" change={value => {
        onDraft(value === saved && pending.current === undefined ? undefined : value);
        setStatus('Editing');
      }} />}
    <div className="journal-actions">
      <Action variant="primary" type="submit" disabled={draft === undefined}>Save now</Action>
      <span role="status">{status || (draft !== undefined ? 'Draft on this device' : saved ? 'Saved on this device' : '')}</span>
    </div>
  </form>;
}
