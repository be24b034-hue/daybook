import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Bell, Check, Clock3, Flag, Pause, Play, Plus } from 'lucide-react';
import { counts, done, parseEntry, id, key, offset, pad, pretty, setDay, tasksOn, validDay, validTime, type Repeat, type Task } from './model';
import { requestReminders, tap } from './platform';
import { useAction, useJournal } from './state';
import { deletePhoto, preparePhoto, putPhoto } from './data';
import { Photo, Action, Card, Modal, Ring, Toggle } from './ui';

const repeatOptions: { name: string; value: Repeat['kind'] | '' }[] = [
  { name: 'Never', value: '' }, { name: 'Daily', value: 'daily' }, { name: 'Weekdays', value: 'weekdays' }, { name: 'Specific days', value: 'days' },
  { name: 'Every X days', value: 'interval' }, { name: 'Weekly', value: 'weekly' }, { name: 'Monthly', value: 'monthly' },
];
export function TaskEditor({ task, existing, remove, onClose, save }: { remove: () => Promise<void>; task: Task; existing: boolean; onClose: () => void; save: (task: Task) => Promise<void> }) {
  const { today, data, notice } = useJournal(), run = useAction();
  const [draft, setDraft] = useState(task), [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [files, setFiles] = useState<File[]>([]);
  const picker = useRef<HTMLInputElement>(null);
  const [previews, setPreviews] = useState<string[]>([]);
  useEffect(() => {
    const urls = files.map(file => URL.createObjectURL(file));
    setPreviews(urls);
    return () => urls.forEach(url => URL.revokeObjectURL(url));
  }, [files]);
  const patch = (values: Partial<Task>) => setDraft(current => ({ ...current, ...values }));
  const valid = draft.title.trim() && validDay(draft.start) && (!draft.time || validTime(draft.time)) &&
    (draft.repeat?.kind !== 'days' || (draft.repeat.days?.length ?? 0) > 0) &&
    (draft.repeat?.kind !== 'interval' || Number.isInteger(draft.repeat.interval) && (draft.repeat.interval ?? 0) >= 1 && (draft.repeat.interval ?? 0) <= 365);
  const submit = async () => {
    setBusy(true);
    try {
      const parsed = existing ? draft : parseEntry(draft.title, today, draft.start);
      if (!parsed.title.trim()) { notice('Enter a task name.'); return; }
      const item = { ...draft, ...parsed, time: parsed.time ?? draft.time, repeat: parsed.repeat ?? draft.repeat };
      let remind = Boolean(item.time && draft.remind);
      if (remind && !await requestReminders()) {
        remind = false;
        notice('The task was saved without a reminder. Allow notifications to add one.');
      }
      const staged: string[] = [];
      try {
        for (const file of files) staged.push(await putPhoto(await preparePhoto(file)));
        await save({ ...item, photos: [...(draft.photos ?? []), ...staged], title: item.title.trim(), remind });
      } catch (error) {
        await Promise.allSettled(staged.map(deletePhoto));
        throw error;
      }
    } finally { setBusy(false); }
  };
  return <Modal title={existing ? 'Edit task' : 'New task'} onClose={() => { if (!busy) onClose(); }}>
    <form className="form-stack task-editor" onSubmit={event => { event.preventDefault(); if (valid) run(submit()); }}>
      <label className="floating-field"><input autoFocus placeholder=" " required value={draft.title} maxLength={180} onChange={event => patch({ title: event.target.value })} /><span>Task name</span></label>
      <div className="editor-grid">
        <label className="field"><span>Date</span><input type="date" required value={draft.start} onChange={event => patch({ start: event.target.value })} /></label>
        <label className="field"><span>Time</span><input type="time" value={draft.time ?? ''} onChange={event => patch({ time: event.target.value || undefined })} /></label>
      </div>
      <div className="chip-row"><Action aria-pressed={draft.start === today} onClick={() => patch({ start: today })}>Today</Action><Action aria-pressed={draft.start === offset(today, 1)} onClick={() => patch({ start: offset(today, 1) })}>Tomorrow</Action></div>
      <div className="editor-grid">
        <label className="field"><span>Category</span><select value={draft.category ?? ''} onChange={event => patch({ category: event.target.value || undefined })}><option value="">None</option>{data.categories.map(item => <option value={item.id} key={item.id}>{item.name}</option>)}</select></label>
        <label className="field"><span>Repeat</span><select value={draft.repeat?.kind ?? ''} onChange={event => {
          const kind = event.target.value as Repeat['kind'] | '';
          patch({ repeat: kind ? { kind, interval: kind === 'interval' ? 2 : undefined, days: kind === 'days' ? [] : undefined } : undefined });
        }}>{repeatOptions.map(option => <option value={option.value} key={option.name}>{option.name}</option>)}</select></label>
      </div>
      {draft.repeat?.kind === 'days' && <div className="chip-row" aria-label="Repeat days">{['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((name, day) => {
        const selected = draft.repeat?.days ?? [], active = selected.includes(day);
        return <Action key={name} aria-pressed={active} onClick={() => patch({ repeat: { kind: 'days', days: active ? selected.filter(item => item !== day) : [...selected, day] } })}>{name}</Action>;
      })}</div>}
      {draft.repeat?.kind === 'interval' && <label className="field"><span>Repeat every how many days?</span><input type="number" min={1} max={365} value={draft.repeat.interval || ''} onChange={event => patch({ repeat: { kind: 'interval', interval: Number(event.target.value) } })} /></label>}
      <section className="task-photos" aria-label="Task photos">
        <div><span>Task photos</span><Action variant="quiet" disabled={busy} onClick={() => picker.current?.click()}>Add photos</Action></div>
        <input ref={picker} type="file" multiple hidden accept="image/*" aria-label="Choose task photos" onChange={event => {
          const selected = Array.from(event.currentTarget.files ?? []); event.currentTarget.value = '';
          setFiles(current => [...current, ...selected]);
        }} />
        <ul>{draft.photos?.map((name, i) => <li key={name}><Photo name={name} alt={'Task photo ' + (i + 1)} />
          <button type="button" disabled={busy} aria-label={'Remove task photo ' + (i + 1)} onClick={() => patch({ photos: draft.photos?.filter(id => id !== name) })}>Remove</button></li>)}
          {previews.map((src, i) => <li key={src}><img src={src} alt={'New photo ' + (i + 1)} />
          <button type="button" disabled={busy} aria-label={'Remove new photo ' + (i + 1)} onClick={() => setFiles(current => current.filter((_, index) => index !== i))}>Remove</button></li>)}</ul>
      </section>
      {existing && (confirmDelete ? <div className="chip-row"><span>Delete task and its photos?</span>
        <Action disabled={busy} onClick={() => run(remove())}>Confirm delete</Action><Action onClick={() => setConfirmDelete(false)}>Keep task</Action></div>
        : <Action variant="quiet" disabled={busy} onClick={() => task.repeat ? run(remove()) : setConfirmDelete(true)}>{task.repeat ? 'Delete this occurrence' : 'Delete task'}</Action>)}
      <Toggle title="Priority" icon={Flag} checked={draft.priority} onChange={priority => patch({ priority })} />
      {draft.time && <Toggle title="Task reminder" icon={Bell} checked={draft.remind} onChange={remind => patch({ remind })} />}
      <Action type="submit" variant="primary" icon={existing ? Check : Plus} disabled={!valid || busy}>{existing ? 'Save changes' : 'Add task'}</Action>
    </form>
  </Modal>;
}
const moods = [
  ['Difficult', 'M12 3 21 20H3Z'], ['Low', 'M5 5H19V19H5Z'], ['Steady', 'M12 3 21 12 12 21 3 12Z'],
  ['Good', 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z'], ['Bright', 'M12 2l3 6 7 4-7 4-3 6-3-6-7-4 7-4z'],
];
export function Review({ date, onClose }: { date: string; onClose: () => void }) {
  const { data, change, notice } = useJournal(), run = useAction();
  const [note, setNote] = useState(data.days[date]?.note ?? ''), [mood, setMood] = useState(data.days[date]?.mood);
  const stats = counts(data, date), tasks = tasksOn(data, date).filter(task => done(data, date, task.id));
  return <Modal title="Daily review" onClose={onClose} className="review-dialog">
    <p className="muted">{pretty(date, { weekday: 'long', month: 'long', day: 'numeric' })}</p>
    <Card className="review-summary"><Ring value={stats.percent} size={77}><strong>{stats.percent}%</strong></Ring><div><h3>{stats.total ? stats.complete + ' of ' + stats.total + ' tasks done' : 'A quiet day'}</h3>
      {tasks.map(task => <p key={task.id}><Check size={14} />{task.title}</p>)}</div></Card>
    <form className="form-stack" onSubmit={event => {
      event.preventDefault(); run(change(current => setDay(current, date, { note: note.trim() || undefined, mood })).then(() => { tap(); onClose(); notice('Review saved.'); }));
    }}>
      <label className="floating-field"><input placeholder=" " value={note} onChange={event => setNote(event.target.value)} maxLength={240} /><span>How was today?</span></label>
      <div className="mood-options" aria-label="Mood">{moods.map(([label, path], index) => <motion.button type="button" key={label} aria-pressed={mood === index} whileTap={{ scale: 0.92 }} onClick={() => { setMood(mood === index ? undefined : index); tap(); }}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d={path} fill={mood === index ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" /></svg><span>{label}</span>
      </motion.button>)}</div>
      <Action type="submit" variant="primary" icon={Check}>Save review</Action>
    </form>
  </Modal>;
}
const duration = 25 * 60;
export function Focus({ task, onClose }: { task: Task; onClose: () => void }) {
  const { change, notice } = useJournal(), run = useAction();
  const [remaining, setRemaining] = useState(duration), [deadline, setDeadline] = useState<number>(), [logged, setLogged] = useState(false);
  const writing = useRef(false);
  const getRemaining = () => deadline ? Math.max(0, Math.ceil((deadline - Date.now()) / 1000)) : remaining;
  const record = async (seconds: number) => {
    if (logged || writing.current || seconds < 60) return;
    writing.current = true;
    try {
      const minutes = Math.floor(seconds / 60);
      await change(current => ({ ...current, sessions: [...current.sessions, { id: id(), task: task.id, date: key(), minutes }] }));
      setLogged(true);
      tap();
      notice(minutes + ' focus ' + (minutes === 1 ? 'minute' : 'minutes') + ' saved.');
    } finally { writing.current = false; }
  };
  useEffect(() => {
    if (!deadline) return;
    const timer = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) { setDeadline(undefined); run(record(duration)); }
    }, 200);
    return () => clearInterval(timer);
  });
  const stop = async () => {
    const left = getRemaining();
    setRemaining(left); setDeadline(undefined);
    await record(duration - left);
  };
  return <Modal title="Focus" className="focus-dialog" onClose={() => run(stop().then(onClose))}>
    <p className="muted focus-task"><Clock3 size={16} />{task.title}</p>
    <Ring value={(1 - remaining / duration) * 100} size={238}><strong>{pad(Math.floor(remaining / 60))}:{pad(remaining % 60)}</strong><small>{logged ? 'SESSION SAVED' : deadline ? 'IN FOCUS' : remaining !== duration ? 'PAUSED' : 'POMODORO'}</small></Ring>
    <div className="dialog-actions">
      <Action variant="primary" icon={deadline ? Pause : Play} onClick={() => {
        if (deadline) { setRemaining(getRemaining()); setDeadline(undefined); }
        else if (logged || !remaining) { setLogged(false); setRemaining(duration); setDeadline(Date.now() + duration * 1000); }
        else setDeadline(Date.now() + remaining * 1000);
      }}>{deadline ? 'Pause' : logged ? 'Start again' : remaining === duration ? 'Start focus' : 'Resume'}</Action>
      {remaining <= duration - 60 && !logged && <Action icon={Check} onClick={() => run(stop())}>Log minutes</Action>}
    </div>
  </Modal>;
}

