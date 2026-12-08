import { useEffect, useRef, useState } from 'react';
import { Download, FolderOpen } from 'lucide-react';
import type { NoteDocument, Sticky } from './model';
import { getPhoto } from './data';
import { Action } from './ui';
import {
  chooseJournalFolder, disconnectJournalFolder, documentPdfName, downloadJournalPdf, journalFolderStatus,
  journalPdfName, reconnectJournalFolder, stickyPdfName, supportsJournalFolder, writeJournalPdf,
} from './journal-files';

type FolderState = { name: string | null; ready: boolean };
type ExportFile = { day: string; name: string; text: string; title?: string; previous?: string; stickyPaper?: Sticky['paper']; document?: NoteDocument };
let writes: Promise<void> = Promise.resolve();
const daily = (day: string, text: string): ExportFile => ({ day, name: journalPdfName(day), text });
const sticky = (day: string, note: Sticky, previous?: Sticky): ExportFile => ({
  day, stickyPaper: note.paper ?? 'cream', text: note.text, title: note.title?.trim() || 'Note', name: stickyPdfName(day, note),
  previous: previous && stickyPdfName(day, previous),
});
const documentFile = (note: NoteDocument, previous?: NoteDocument): ExportFile => ({
  day: note.day, text: note.body, title: note.title.trim() || 'Untitled note', name: documentPdfName(note),
  previous: previous && documentPdfName(previous), document: note,
});

const hasContent = (file: ExportFile) => Boolean(file.text.trim() || file.document?.images?.length);
async function createPdf(file: ExportFile) {
  const { journalPdf } = await import('./journal-pdf');
  const images = await Promise.all((file.document?.images ?? []).map(async image => {
    const photo = await getPhoto(image.id);
    if (!photo) throw new Error('An image is missing from this note.');
    return { ...image, bytes: new Uint8Array(await photo.arrayBuffer()) };
  }));
  return journalPdf(file.day, file.text, file.title, { stickyPaper:file.stickyPaper, font: file.document?.font, ink: file.document?.ink, tone: file.document?.tone, paper: file.document?.paper, images });
}

export function useJournalPdf() {
  const [folder, setFolder] = useState<FolderState>({ name: null, ready: false });
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  const active = useRef(true);
  useEffect(() => {
    active.current = true;
    void journalFolderStatus().then(value => { if (active.current) setFolder(value); })
      .catch(() => { if (active.current) setStatus('Could not check the PDF folder.'); });
    return () => { active.current = false; };
  }, []);

  function exportToFolder(file: ExportFile) {
    const work = writes.catch(() => {}).then(async () => {
      await writeJournalPdf(file.name, await createPdf(file), file.previous);
    });
    writes = work;
    void work.then(() => { if (active.current) setStatus(file.title ? 'PDF updated for ' + file.title + '.' : 'PDF updated for ' + file.day + '.'); }, async () => {
      if (!active.current) return;
      const current = await journalFolderStatus().catch(() => null);
      if (!active.current) return;
      if (current) setFolder(current);
      setStatus('PDF could not be saved. Check or reconnect the export folder.');
    });
  }
  const auto = (file: ExportFile) => { if (folder.name && folder.ready) exportToFolder(file); };

  async function connect(files: ExportFile[], reconnect = false) {
    setBusy(true);
    try {
      const name = reconnect && await reconnectJournalFolder()
        ? folder.name : reconnect ? null : await chooseJournalFolder();
      if (!name) { if (reconnect) setStatus('Folder permission is still needed.'); return; }
      setFolder({ name, ready: true });
      setStatus('Auto-export is on.');
      for (const file of files) if (hasContent(file)) exportToFolder(file);
    } catch { setStatus('Could not connect that folder.'); }
    finally { setBusy(false); }
  }
  async function disconnect() {
    try {
      await disconnectJournalFolder();
      setFolder({ name: null, ready: false });
      setStatus('Auto-export is off.');
    } catch { setStatus('Could not disconnect that folder.'); }
  }
  async function download(file: ExportFile) {
    setBusy(true);
    try {
      await downloadJournalPdf(file.name, await createPdf(file));
    } catch { setStatus('Could not export this note.'); }
    finally { setBusy(false); }
  }
  function controls(main: ExportFile, extra: ExportFile[], message: string) {
    return <details className="journal-pdf-panel">
      <summary>PDF export{folder.name && folder.ready ? ' · Auto-export on' : ''}</summary>
      <div className="journal-pdf-body">
        <p>{folder.name ? <>{folder.ready ? 'Export folder ' : 'Folder needs permission '}<strong>{folder.name}</strong></>
          : supportsJournalFolder() ? message
            : 'Use Export PDF on this device. Automatic folder saving is available in Windows Daybook and supported desktop browsers.'}</p>
        <div className="journal-actions">
          <Action icon={Download} disabled={!hasContent(main) || busy} onClick={() => void download(main)}>Export PDF</Action>
          {supportsJournalFolder() && <Action icon={FolderOpen} disabled={busy} onClick={() => void connect([main, ...extra])}>{folder.name ? 'Change folder' : 'Choose PDF folder'}</Action>}
          {folder.name && !folder.ready && <Action disabled={busy} onClick={() => void connect([main, ...extra], true)}>Reconnect folder</Action>}
          {folder.name && <Action variant="quiet" disabled={busy} onClick={() => void disconnect()}>Disconnect</Action>}
        </div>
      </div>
    </details>;
  }

  return {
    autoExport: (date: string, text: string) => auto(daily(date, text)),
    autoSticky: (date: string, note: Sticky, previous?: Sticky) => auto(sticky(date, note, previous)),
    autoDocument: (note: NoteDocument, previous?: NoteDocument) => auto(documentFile(note, previous)),
    downloadSticky: (date: string, note: Sticky) => void download(sticky(date, note)),
    controls: (date: string, text: string, notes: Sticky[]) => controls(daily(date, text), notes.map(note => sticky(date, note)), 'Choose a folder to update one PDF per day and one for each sticky note.'),
    documentControls: (note: NoteDocument) => controls(documentFile(note), [], 'Choose a folder to keep a separate PDF for this note.'),
    status,
  };
}
