import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Copy, FileText, Pin, Plus, Trash2 } from 'lucide-react';
import { id, type NoteDocument } from './model';
import { NoteFormatting, NotePreview } from './note-formatting';
import { useJournalPdf } from './journal-export';
import { documentDraftPrefix, useAction, useJournal } from './state';
import { Action, IconAction } from './ui';

export default function NotesLibrary() {
  const { data, change, today } = useJournal();
  const run = useAction();
  const pdf = useJournalPdf();
  const [selected, select] = useState<string>();
  const [query, setQuery] = useState('');
  const notes = data.documents ?? [];
  const note = notes.find(item => item.id === selected);
  const search = query.trim().toLocaleLowerCase();
  const visible = [...notes].filter(item => (item.title + ' ' + item.body).toLocaleLowerCase().includes(search))
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

  async function save(document: NoteDocument) {
    let previous: NoteDocument | undefined;
    await change(current => {
      previous = current.documents?.find(item => item.id === document.id);
      if (!previous) return current;
      return { ...current, documents: current.documents?.map(item => item.id === document.id ? document : item) };
    });
    if (previous && (document.body.trim() || previous.body.trim()) &&
      (document.body !== previous.body || document.title !== previous.title)) {
      pdf.autoDocument(document, previous.body.trim() ? previous : undefined);
    }
  }
  async function add(source?: NoteDocument) {
    const noteId = id();
    let created: NoteDocument | undefined;
    await change(current => {
      const items = current.documents ?? [];
      let n = items.length + 1;
      while (items.some(item => item.title === 'Note ' + n)) n++;
      created = { id: noteId, title: source ? ((source.title.trim() || 'Note') + ' copy').slice(0,70) : 'Note ' + n,
        body: source?.body ?? '', day: today };
      return { ...current, documents: [...items, created] };
    });
    if (created?.body.trim()) pdf.autoDocument(created);
    setQuery('');
    select(noteId);
  }
  async function remove(noteId: string) {
    await change(current => ({ ...current, documents: current.documents?.filter(item => item.id !== noteId) }));
    clearDraft(noteId);
    select(undefined);
  }
  return <section className={'notes-library ' + (note ? 'has-note' : '')}>
    <header><h1 className="depth-title">Notes</h1><Action variant="primary" icon={Plus} onClick={() => run(add())}>New note</Action></header>
    <div className="notes-columns">
      <aside className="notes-index" aria-label="Saved notes">
        <input type="search" aria-label="Search notes" placeholder="Search notes" value={query} onChange={event => setQuery(event.target.value)} />
        {visible.length ? visible.map(item => <button key={item.id} type="button" aria-current={item.id === selected ? 'page' : undefined} onClick={() => select(item.id)}>
          {item.pinned ? <Pin size={16} aria-hidden="true" /> : <FileText size={16} aria-hidden="true" />}
          <span>{item.title.trim() || 'Untitled note'}</span>
        </button>) : <p className="muted">{notes.length ? 'No matching notes.' : 'Create a note for a class, a project, or an idea.'}</p>}
      </aside>
      {note && <div className="notes-workspace">
        <Action className="notes-back" variant="quiet" icon={ArrowLeft} onClick={() => select(undefined)}>All notes</Action>
        <DocumentEditor key={note.id} document={note} save={save} remove={() => remove(note.id)} duplicate={value => run(add(value))}
          exportControls={pdf.documentControls} exportStatus={pdf.status} />
      </div>}
    </div>
  </section>;
}

function clearDraft(id: string, expected?: string) {
  try {
    const key = documentDraftPrefix + id;
    if (expected === undefined || localStorage.getItem(key) === expected) localStorage.removeItem(key);
  } catch { /* The document is still stored in the journal database. */ }
}

function loadDraft(document: NoteDocument) {
  try {
    const raw = localStorage.getItem(documentDraftPrefix + document.id);
    return raw ? { ...document, ...JSON.parse(raw), id: document.id } : document;
  } catch { return document; }
}

function DocumentEditor({ document, save, remove, duplicate, exportControls, exportStatus }: {
  document: NoteDocument;
  save: (value: NoteDocument) => Promise<void>;
  remove: () => Promise<void>;
  duplicate: (value: NoteDocument) => void;
  exportControls: (value: NoteDocument) => React.ReactNode;
  exportStatus: string;
}) {
  const [value, setValue] = useState(() => loadDraft(document));
  const [status, setStatus] = useState('');
  const [preview, setPreview] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const inFlight = useRef<string | undefined>(undefined);
  const removed = useRef(false);
  const persist = useRef(() => {});
  const run = useAction();

  function update(patch: Partial<NoteDocument>) {
    const next = { ...value, ...patch };
    setValue(next);
    setStatus('Editing');
    try { localStorage.setItem(documentDraftPrefix + document.id, JSON.stringify(next)); }
    catch { setStatus('Draft storage is unavailable. Save before closing.'); }
  }
  persist.current = () => {
    const signature = JSON.stringify(value);
    if (removed.current || (!inFlight.current && signature === JSON.stringify(document)) || inFlight.current === signature) return;
    inFlight.current = signature;
    setStatus('Saving…');
    void save(value).then(() => {
      clearDraft(document.id, signature);
      setStatus('Saved on this device');
    }).catch(() => setStatus('Could not save. Your draft is still here.'))
      .finally(() => { if (inFlight.current === signature) inFlight.current = undefined; });
  };
  useEffect(() => {
    const timer = window.setTimeout(() => persist.current(), 550);
    return () => window.clearTimeout(timer);
  }, [value, document]);
  useEffect(() => () => persist.current(), []);

  return <div className="notes-editor">
    <input className="document-name" aria-label="Note title" value={value.title} placeholder="Untitled note" maxLength={70}
      onChange={event => update({ title: event.target.value })} onBlur={() => persist.current()} />
    <div className="document-tools">
      <IconAction icon={Pin} label="Pin note" aria-pressed={Boolean(value.pinned)} onClick={() => update({ pinned: !value.pinned })} />
      <IconAction icon={Copy} label="Duplicate note" onClick={() => duplicate(value)} />
      <IconAction icon={Trash2} label="Delete note" onClick={() => setConfirm(true)} />
    </div>
    {confirm && <div className="document-confirm">
      <Action onClick={() => {
        removed.current = true;
        run(remove().catch(error => { removed.current = false; throw error; }));
      }}>Confirm delete</Action>
      <Action variant="quiet" onClick={() => setConfirm(false)}>Keep note</Action>
    </div>}
    <NoteFormatting input={input} text={value.body} update={body => update({ body })} preview={preview} toggle={() => setPreview(!preview)} />
    {preview ? <NotePreview text={value.body} /> : <textarea ref={input} aria-label="Note body" value={value.body} maxLength={20000}
      placeholder="Start writing…" onChange={event => update({ body: event.target.value })} onBlur={() => persist.current()} />}
    <div className="journal-actions"><Action variant="quiet" onClick={() => persist.current()}>Save now</Action>
      <span role="status">{status}</span></div>
    {exportControls(value)}
    <p className="journal-export-status" role="status">{exportStatus}</p>
  </div>;
}
