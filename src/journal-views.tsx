import { useRef, useState } from 'react';
import { Camera, ChevronLeft, ChevronRight } from 'lucide-react';
import { done, offset, pretty, setDay, taskSeries, type Task } from './model';
import { useAction, useJournal } from './state';
import { Action, IconAction, Modal, Photo } from './ui';

export function TaskProgress({ task, initialDate, onClose }: { task: Task; initialDate: string; onClose: () => void }) {
  const { data, today, addTaskPhotos, removeTaskPhoto } = useJournal(), run = useAction();
  const [date, setDate] = useState(initialDate > today ? today : initialDate);
  const [busy, setBusy] = useState(false);
  const [opened, setOpened] = useState<string>();
  const [confirmed, setConfirmed] = useState<string>();
  const input = useRef<HTMLInputElement>(null);
  const linked = data.tasks.filter(item => taskSeries(item) === taskSeries(task));
  const days = new Map<string, { taskId: string; name: string; date?: string }[]>();
  const addDay = (day: string, taskId: string, names: string[], dated?: string) => {
    days.set(day, [...(days.get(day) ?? []), ...names.map(name => ({ taskId, name, date: dated }))]);
  };
  for (const item of linked) {
    if (item.photos?.length) addDay(item.start, item.id, item.photos);
    for (const [day, names] of Object.entries(item.progressPhotos ?? {})) addDay(day, item.id, names, day);
  }
  const checked = Object.keys(data.days).filter(day => linked.some(item => done(data, day, item.id))).length;

  async function upload(files: File[]) {
    setBusy(true);
    try { await addTaskPhotos(task.id, date, files); }
    finally { setBusy(false); }
  }

  return <Modal title="Task progress" onClose={() => { if (!busy) onClose(); }} className="task-progress-dialog">
    <h3>{task.title}</h3>
    <p className="muted">{days.size} {days.size === 1 ? 'photo day' : 'photo days'} · {checked} {checked === 1 ? 'day completed' : 'days completed'}</p>
    <div className="progress-upload">
      <label className="field"><span>Photo date</span><input type="date" value={date} max={today} onChange={event => setDate(event.target.value)} /></label>
      <Action variant="primary" icon={Camera} onClick={() => input.current?.click()} disabled={busy || !date || date > today}>{busy ? 'Saving photos…' : 'Add progress photos'}</Action>
      <input ref={input} hidden aria-label="Choose progress photos" type="file" accept="image/*" multiple onChange={event => {
        const files = Array.from(event.currentTarget.files ?? []);
        event.currentTarget.value = '';
        if (files.length) run(upload(files));
      }} />
    </div>
    {opened && <figure className="progress-viewer"><Photo name={opened} alt="Selected progress photo" /><Action onClick={() => setOpened(undefined)}>Close photo</Action></figure>}
    {!days.size && <p className="muted">Add photos as you work to build a timeline for this task.</p>}
    <div className="task-photo-timeline">
      {[...days.entries()].sort(([a], [b]) => b.localeCompare(a)).map(([day, photos]) => <section key={day}>
        <h4>{pretty(day, { dateStyle: 'long' })}</h4>
        <ul>{photos.map(({ taskId, name, date }, index) => {
          const photoKey = taskId + '/' + name;
          return <li key={photoKey}>
            <button type="button" aria-label={'View photo ' + (index + 1) + ' from ' + pretty(day, { dateStyle: 'long' })} onClick={() => setOpened(name)}><Photo name={name} alt="" /></button>
            {confirmed === photoKey ? <div className="photo-delete-options">
              <button type="button" onClick={() => run(removeTaskPhoto(taskId, name, date).then(() => { setConfirmed(undefined); if (opened === name) setOpened(undefined); }))}>Delete</button>
              <button type="button" onClick={() => setConfirmed(undefined)}>Keep</button>
            </div> : <button className="photo-remove" type="button" aria-label={'Remove progress photo ' + (index + 1)} onClick={() => setConfirmed(photoKey)}>Remove</button>}
          </li>;
        })}</ul>
      </section>)}
    </div>
  </Modal>;
}

export function JournalPage({ initialDate, drafts }: { initialDate: string; drafts: Map<string, string> }) {
  const { today, data } = useJournal();
  const [date, setDate] = useState(initialDate > today ? today : initialDate);
  const [, refresh] = useState(0);
  const dirty = drafts.has(date);
  const updateDraft = (value?: string) => {
    if (value === undefined) drafts.delete(date);
    else drafts.set(date, value);
    refresh(version => version + 1);
  };
  const entries = Object.entries(data.days).filter(([, day]) => day.journal?.trim()).sort(([a], [b]) => b.localeCompare(a));
  return <section className="journal-page">
    <header className="journal-heading"><h1>Journal</h1><div>
      <IconAction icon={ChevronLeft} label="Previous journal day" disabled={dirty} onClick={() => setDate(offset(date, -1))} />
      <IconAction icon={ChevronRight} label="Next journal day" disabled={dirty || date === today} onClick={() => setDate(offset(date, 1))} />
    </div></header>
    <JournalEntry key={date} date={date} draft={drafts.get(date)} onDraft={updateDraft} />
    {entries.length > 0 && <section className="journal-index"><h2>Past entries</h2>
      {entries.map(([day, entry]) => <button type="button" key={day} disabled={dirty} aria-current={day === date ? 'date' : undefined} onClick={() => setDate(day)}>
        <time dateTime={day}>{pretty(day, { dateStyle: 'medium' })}</time><span>{entry.journal?.trim().split('\n')[0]}</span>
      </button>)}
    </section>}
  </section>;
}

function JournalEntry({ date, draft, onDraft }: { date: string; draft?: string; onDraft: (text?: string) => void }) {
  const { data, change, notice } = useJournal(), run = useAction();
  const saved = data.days[date]?.journal ?? '';
  const text = draft ?? saved;
  const [busy, setBusy] = useState(false);
  return <form className="journal-entry" onSubmit={event => {
    event.preventDefault();
    setBusy(true);
    const journal = text.trimEnd();
    run(change(current => setDay(current, date, { journal: journal || undefined })).then(() => {
      onDraft(); notice(journal ? 'Journal entry saved.' : 'Journal entry cleared.');
    }).finally(() => setBusy(false)));
  }}>
    <label htmlFor="journal-entry"><time dateTime={date}>{pretty(date, { dateStyle: 'full' })}</time></label>
    <textarea id="journal-entry" value={text} disabled={busy} rows={9} maxLength={20000} placeholder="What do you want to remember?"
      onChange={event => { onDraft(event.target.value === saved ? undefined : event.target.value); }} />
    <div className="journal-actions">
      <Action variant="primary" type="submit" disabled={busy || text === saved}>Save entry</Action>
      {text !== saved && <Action disabled={busy} onClick={() => { onDraft(); }}>Discard changes</Action>}
    </div>
  </form>;
}
