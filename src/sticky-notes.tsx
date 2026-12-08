import {papers as paperStyles} from './note-style';
import { useEffect, useRef, useState } from 'react';
import { Copy, Download, ListChecks, Pin, Plus, StickyNote, Trash2 } from 'lucide-react';
import { id, type Day, type Sticky } from './model';
import { stickyDraftPrefix, useAction } from './state';
import { Action, IconAction } from './ui';

export type SaveJournalDay = (patch: (day: Day) => Partial<Day>) => Promise<void>;
const papers = ['cream', 'mint', 'rose', 'stone'] as const;

export function StickyBoard({ notes, save, download }: { notes: Sticky[]; save: SaveJournalDay; download: (note: Sticky) => void }) {
  const [newId, setNewId] = useState<string>();
  const run = useAction();
  const add = async (source?: Sticky) => {
    const noteId = id();
    await save(day => {
      const items = day.stickies ?? [];
      let n = items.length + 1;
      while (items.some(item => item.title === 'Note ' + n)) n++;
      const note: Sticky = source
        ? { ...source, id: noteId, title: ((source.title || 'Note') + ' copy').slice(0, 70), pinned: false }
        : { id: noteId, title: 'Note ' + n, text: '' };
      return { stickies: [...items, note] };
    });
    setNewId(noteId);
  };
  const ordered = [...notes].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));
  return <section className="sticky-board" aria-label="Sticky notes">
    <header><h2><StickyNote size={19} aria-hidden="true" />Sticky notes</h2>
      <Action icon={Plus} variant="quiet" onClick={() => run(add())}>Add sticky note</Action></header>
    {ordered.length > 0 && <div className="sticky-grid">{ordered.map((note, index) =>
      <StickyCard key={note.id} note={note} index={index} autoFocus={note.id === newId} save={save}
        download={download} duplicate={value => run(add(value))} />)}</div>}
  </section>;
}

const draftName = (noteId: string) => stickyDraftPrefix + noteId;
function readDraft(note: Sticky): Sticky {
  try {
    const value = localStorage.getItem(draftName(note.id));
    if (value === null) return note;
    try { return { ...note, ...JSON.parse(value), id: note.id }; }
    catch { return { ...note, text: value }; }
  } catch { return note; }
}
function clearDraft(noteId: string, value?: string) {
  try {
    const key = draftName(noteId);
    if (value === undefined || localStorage.getItem(key) === value) localStorage.removeItem(key);
  } catch { /* Saving still works without draft storage. */ }
}

function StickyCard({ note, index, autoFocus, save, duplicate, download }: {
  note: Sticky; index: number; autoFocus: boolean; save: SaveJournalDay;
  duplicate: (note: Sticky) => void; download: (note: Sticky) => void;
}) {
  const [draft, setDraft] = useState(() => readDraft(note));
  const [confirm, setConfirm] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const pending = useRef<string | undefined>(undefined);
  const removed = useRef(false);
  const persist = useRef(() => {});
  const run = useAction();
  useEffect(() => { if (autoFocus) input.current?.focus(); }, [autoFocus]);
  const update = (patch: Partial<Sticky>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    try { localStorage.setItem(draftName(note.id), JSON.stringify(next)); } catch { /* The journal remains available. */ }
  };
  persist.current = () => {
    const value = JSON.stringify(draft);
    if (removed.current || (!pending.current && value === JSON.stringify(note)) || pending.current === value) return;
    pending.current = value;
    run(save(day => ({ stickies: day.stickies?.map(item => item.id === note.id ? draft : item) }))
      .then(() => clearDraft(note.id, value)).finally(() => { if (pending.current === value) pending.current = undefined; }));
  };
  useEffect(() => {
    const timer = window.setTimeout(() => persist.current(), 480);
    return () => window.clearTimeout(timer);
  }, [draft, note]);
  useEffect(() => () => persist.current(), []);

  async function remove() {
    removed.current = true;
    setDeleting(true);
    try {
      await save(day => ({ stickies: day.stickies?.filter(item => item.id !== note.id) }));
      clearDraft(note.id);
    } catch (error) {
      removed.current = false;
      setDeleting(false);
      throw error;
    }
  }

  const rows = draft.text.split('\n').map(line => ({ checked: /^- \[x\]/i.test(line), text: line.replace(/^- \[[ x]\] ?/i, '') }));
  const setRows = (values: typeof rows) => {
    const text = values.map(item => '- [' + (item.checked ? 'x' : ' ') + '] ' + item.text).join('\n');
    if (text.length <= 1000) update({ text });
  };
  return <article className="sticky-card" data-paper={draft.paper ?? 'cream'}>
    <div className="sticky-toolbar">
      <IconAction icon={Pin} label={'Pin sticky note ' + (index + 1)} aria-pressed={Boolean(draft.pinned)} onClick={() => update({ pinned: !draft.pinned })} />
      <IconAction icon={ListChecks} label={'Checklist for sticky note ' + (index + 1)} aria-pressed={Boolean(draft.checklist)}
        onClick={() => update({ checklist: !draft.checklist, text: draft.checklist ? rows.map(item => item.text).join('\n') : draft.text })} />
      <IconAction icon={Copy} label={'Duplicate sticky note ' + (index + 1)} onClick={() => duplicate(draft)} />
      <IconAction icon={Download} label={'Export sticky note ' + (index + 1)} disabled={!draft.text.trim()} onClick={() => download(draft)} />
      <IconAction icon={Trash2} label={'Remove sticky note ' + (index + 1)} onClick={() => setConfirm(true)} disabled={deleting} />
    </div>
    <input ref={input} className="sticky-name" aria-label={'Rename sticky note ' + (index + 1)} value={draft.title ?? ''}
      placeholder={'Note ' + (index + 1)} maxLength={70} disabled={deleting}
      onBlur={() => persist.current()} onChange={event => update({ title: event.target.value })} />
    {draft.checklist ? <ul className="sticky-checklist">{rows.map((row, i) => <li key={i}>
      <input type="checkbox" aria-label={'Complete checklist item ' + (i + 1)} checked={row.checked}
        onChange={event => setRows(rows.map((item, j) => i === j ? { ...item, checked: event.target.checked } : item))} />
      <input aria-label={'Checklist item ' + (i + 1)} value={row.text} maxLength={200}
        onChange={event => setRows(rows.map((item, j) => i === j ? { ...item, text: event.target.value } : item))} />
      <button type="button" aria-label={'Remove checklist item ' + (i + 1)} onClick={() => setRows(rows.filter((_, j) => i !== j))}>×</button>
    </li>)}</ul> : <textarea aria-label={'Sticky note ' + (index + 1)} placeholder="A quick thought…" rows={4}
      maxLength={1000} value={draft.text} disabled={deleting}
      onBlur={() => persist.current()} onChange={event => update({ text: event.target.value })} />}
    {draft.checklist && <Action variant="quiet" onClick={() => setRows([...rows, { checked: false, text: '' }])}>Add checklist item</Action>}
    <div className="sticky-papers" aria-label="Paper color">{papers.map(paper => <button key={paper} type="button" data-paper={paper}
      title={paperStyles[paper].name} aria-label={paperStyles[paper].name + ' paper'} aria-pressed={(draft.paper ?? 'cream') === paper} onClick={() => update({ paper })} />)}</div>
    {confirm && <div className="sticky-confirm">
      <Action onClick={() => run(remove())} disabled={deleting}>Delete note</Action>
      <Action variant="quiet" onClick={() => setConfirm(false)} disabled={deleting}>Keep</Action>
    </div>}
  </article>;
}

export function dayNotesText(day?: Day, draft?: string) {
  const main = draft ?? day?.journal ?? '';
  const items = (day?.stickies ?? []).filter(note => note.text.trim()).map(note => (note.title?.trim() || 'Note') + '\n' + note.text.trim());
  return [main.trimEnd(), items.length ? 'Sticky notes\n\n' + items.join('\n\n') : ''].filter(Boolean).join('\n\n');
}
