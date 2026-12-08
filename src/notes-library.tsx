import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Copy, FileText, ImagePlus, Pin, Plus, Trash2 } from 'lucide-react';
import { id, notePageStyles, notePageColors, noteFonts, noteInks, printInk, type NoteDocument } from './model';
import { NoteFormatting, NotePreview } from './note-formatting';
import { NotePicture } from './note-pictures';
import { useJournalPdf } from './journal-export';
import { documentDraftPrefix, useAction, useJournal } from './state';
import { Action, IconAction } from './ui';

export default function NotesLibrary() {
  const { data, change, today, addDocumentImages } = useJournal();
  const run = useAction();
  const pdf = useJournalPdf();
  const [selected, select] = useState<string>();
  const [query, setQuery] = useState('');
  const notes = data.documents ?? [];
  const note = notes.find(item => item.id === selected);
  const search = query.trim().toLocaleLowerCase();
  const visible = [...notes].filter(item => (item.title + ' ' + item.body).toLocaleLowerCase().includes(search))
    .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)));

  async function updateDocument(noteId: string, patch: (document: NoteDocument) => NoteDocument) {
    let previous: NoteDocument | undefined;
    let updated: NoteDocument | undefined;
    await change(current => {
      previous = current.documents?.find(item => item.id === noteId);
      if (!previous) return current;
      updated = patch(previous);
      return { ...current, documents: current.documents?.map(item => item.id === noteId ? updated! : item) };
    });
    if (previous && updated && (updated.body.trim() || previous.body.trim() || updated.images?.length || previous.images?.length) &&
      (updated.body !== previous.body || updated.title !== previous.title || updated.paper !== previous.paper ||
        updated.font !== previous.font || updated.ink !== previous.ink || updated.tone !== previous.tone || updated.images !== previous.images)) {
      pdf.autoDocument(updated, previous.body.trim() || previous.images?.length ? previous : undefined);
    }
  }
  const save = (fields: DocumentFields) => updateDocument(fields.id, current => ({ ...current, ...fields }));
  const addImages = async (noteId: string, files: File[]) => {
    const updated = await addDocumentImages(noteId, files);
    if (updated) pdf.autoDocument(updated);
  };
  async function add(source?: NoteDocument) {
    const noteId = id();
    let created: NoteDocument | undefined;
    await change(current => {
      const items = current.documents ?? [];
      let n = items.length + 1;
      while (items.some(item => item.title === 'Note ' + n)) n++;
      created = { ...source, id: noteId, pinned: false, title: source ? ((source.title.trim() || 'Note') + ' copy').slice(0,70) : 'Note ' + n,
        body: source?.body ?? '', day: today };
      return { ...current, documents: [...items, created] };
    });
    if (created && (created.body.trim() || created.images?.length)) pdf.autoDocument(created);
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
          exportControls={pdf.documentControls} exportStatus={pdf.status}
          addImages={files => addImages(note.id, files)}
          resizeImage={(imageId, width) => updateDocument(note.id, current => ({ ...current, images: current.images?.map(image => image.id === imageId ? { ...image, width } : image) }))}
          removeImage={imageId => updateDocument(note.id, current => ({ ...current, images: current.images?.filter(image => image.id !== imageId) }))} />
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

type DocumentFields = Omit<NoteDocument, 'images'>;
function fieldsOf({ images, ...fields }: NoteDocument): DocumentFields { return fields; }

function loadDraft(document: NoteDocument): DocumentFields {
  try {
    const raw = localStorage.getItem(documentDraftPrefix + document.id);
    return raw ? fieldsOf({ ...document, ...JSON.parse(raw), id: document.id }) : fieldsOf(document);
  } catch { return fieldsOf(document); }
}

function DocumentEditor({ document, save, remove, duplicate, exportControls, exportStatus, addImages, resizeImage, removeImage }: {
  document: NoteDocument;
  save: (value: DocumentFields) => Promise<void>;
  remove: () => Promise<void>;
  duplicate: (value: NoteDocument) => void;
  exportControls: (value: NoteDocument) => React.ReactNode;
  exportStatus: string;
  addImages: (files: File[]) => Promise<void>;
  resizeImage: (id: string, width: number) => Promise<void>;
  removeImage: (id: string) => Promise<void>;
}) {
  const [value, setValue] = useState(() => loadDraft(document));
  const [status, setStatus] = useState('');
  const [preview, setPreview] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const inFlight = useRef<string | undefined>(undefined);
  const removed = useRef(false);
  const persist = useRef(() => {});
  const run = useAction();

  async function attach(files: File[]) {
    if (!files.length || uploading) return;
    setUploading(true);
    try { await addImages(files); }
    finally { setUploading(false); }
  }

  function update(patch: Partial<DocumentFields>) {
    const next = { ...value, ...patch };
    setValue(next);
    setStatus('Editing');
    try { localStorage.setItem(documentDraftPrefix + document.id, JSON.stringify(next)); }
    catch { setStatus('Draft storage is unavailable. Save before closing.'); }
  }
  persist.current = () => {
    const signature = JSON.stringify(value);
    if (removed.current || (!inFlight.current && signature === JSON.stringify(fieldsOf(document))) || inFlight.current === signature) return;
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
      <IconAction icon={Copy} label="Duplicate note" onClick={() => duplicate({ ...value, images: document.images })} />
      <IconAction icon={Trash2} label="Delete note" onClick={() => setConfirm(true)} />
    </div>
    {confirm && <div className="document-confirm">
      <Action onClick={() => {
        removed.current = true;
        run(remove().catch(error => { removed.current = false; throw error; }));
      }}>Confirm delete</Action>
      <Action variant="quiet" onClick={() => setConfirm(false)}>Keep note</Action>
    </div>}
    <div className="notes-page-options">
      <label>Typeface <select value={value.font ?? 'Sans'} onChange={event => update({ font: event.target.value as NoteDocument['font'] })}>
        {noteFonts.map(font => <option key={font}>{font}</option>)}
      </select></label>
      <label>Text color <select value={value.ink ?? 'Auto'} onChange={event => update({ ink: event.target.value as NoteDocument['ink'] })}>
        {noteInks.map(ink => <option key={ink}>{ink}</option>)}
      </select></label>
      <label>Page style <select aria-label="Page style" value={value.paper ?? 'plain'} onChange={event => update({ paper: event.target.value as NoteDocument['paper'] })}>
        {notePageStyles.map(style => <option key={style} value={style}>{style[0].toUpperCase() + style.slice(1)}</option>)}
      </select></label>
      <label>Paper color <select aria-label="Paper color" value={value.tone ?? 'system'} onChange={event => update({ tone: event.target.value as NoteDocument['tone'] })}>
        {notePageColors.map(tone => <option key={tone} value={tone}>{tone[0].toUpperCase() + tone.slice(1)}</option>)}
      </select></label>
      <Action icon={ImagePlus} disabled={uploading} onClick={() => picker.current?.click()}>{uploading ? 'Adding images…' : 'Add images'}</Action>
      <input ref={picker} hidden type="file" accept="image/*" multiple aria-label="Choose note images"
        onChange={event => { const files = Array.from(event.target.files ?? []); event.target.value = ''; run(attach(files)); }} />
    </div>
    <NoteFormatting input={input} text={value.body} update={body => update({ body })} preview={preview} toggle={() => setPreview(!preview)} />
    <div className="document-sheet" data-font={value.font ?? 'Sans'} data-ink={value.ink ?? 'Auto'} style={{ color: value.ink && value.ink !== 'Auto' ? printInk[value.ink] : undefined }} data-paper={value.paper ?? 'plain'} data-tone={value.tone ?? 'system'}>
      {preview ? <NotePreview text={value.body} /> : <textarea ref={input} aria-label="Note body" value={value.body} maxLength={20000}
        placeholder="Start writing…" onChange={event => update({ body: event.target.value })} onBlur={() => persist.current()}
        onPaste={event => {
          const files = Array.from(event.clipboardData.files).filter(file => file.type.startsWith('image/'));
          if (!files.length) return;
          event.preventDefault(); run(attach(files));
        }} />}
      {document.images?.map((image, index) => <NotePicture key={image.id} image={image} index={index}
        resize={width => resizeImage(image.id, width)} remove={() => removeImage(image.id)} />)}
    </div>
    <div className="journal-actions"><Action variant="quiet" onClick={() => persist.current()}>Save now</Action>
      <span role="status">{status}</span></div>
    {exportControls({ ...value, images: document.images })}
    <p className="journal-export-status" role="status">{exportStatus}</p>
  </div>;
}
