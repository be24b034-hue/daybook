import { useEffect, useRef, useState } from 'react';
import { Download, FolderOpen } from 'lucide-react';
import { Action } from './ui';
import {
  chooseJournalFolder, disconnectJournalFolder, downloadJournalPdf, journalFolderStatus,
  reconnectJournalFolder, supportsJournalFolder, writeJournalPdf,
} from './journal-files';

type FolderState = { name: string | null; ready: boolean };
let writes: Promise<void> = Promise.resolve();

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

  function exportToFolder(date: string, text: string) {
    const work = writes.catch(() => {}).then(async () => {
      const { journalPdf } = await import('./journal-pdf');
      await writeJournalPdf(date, journalPdf(date, text));
    });
    writes = work;
    void work.then(() => { if (active.current) setStatus('PDF updated for ' + date + '.'); }, async () => {
      if (!active.current) return;
      const current = await journalFolderStatus().catch(() => null);
      if (!active.current) return;
      if (current) setFolder(current);
      setStatus('PDF could not be saved. Check or reconnect the export folder.');
    });
  }

  async function connect(date: string, text: string, reconnect = false) {
    setBusy(true);
    try {
      const name = reconnect && await reconnectJournalFolder()
        ? folder.name
        : reconnect ? null : await chooseJournalFolder();
      if (!name) { if (reconnect) setStatus('Folder permission is still needed.'); return; }
      setFolder({ name, ready: true });
      setStatus('Auto-export is on.');
      if (text.trim()) exportToFolder(date, text);
    } catch {
      setStatus('Could not connect that folder.');
    } finally { setBusy(false); }
  }

  async function disconnect() {
    try {
      await disconnectJournalFolder();
      setFolder({ name: null, ready: false });
      setStatus('Auto-export is off.');
    } catch { setStatus('Could not disconnect that folder.'); }
  }

  async function download(date: string, text: string) {
    setBusy(true);
    try {
      const { journalPdf } = await import('./journal-pdf');
      await downloadJournalPdf(date, journalPdf(date, text));
    } catch { setStatus('Could not export this note.'); }
    finally { setBusy(false); }
  }

  return {
    autoExport: (date: string, text: string) => { if (folder.name && folder.ready) exportToFolder(date, text); },
    controls: (date: string, text: string) => <details className="journal-pdf-panel">
      <summary>PDF export{folder.name && folder.ready ? ' · Auto-export on' : ''}</summary>
      <div className="journal-pdf-body">
        <p>{folder.name ? <>{folder.ready ? 'Export folder ' : 'Folder needs permission '}<strong>{folder.name}</strong></>
          : supportsJournalFolder() ? 'Choose a folder to update one PDF per day as you write.'
            : 'This browser or device supports individual PDF exports. Automatic folder saving is available in Windows Daybook and supported desktop browsers.'}</p>
        <div className="journal-actions">
          <Action icon={Download} disabled={!text.trim() || busy} onClick={() => void download(date, text)}>Export PDF</Action>
          {supportsJournalFolder() && <Action icon={FolderOpen} disabled={busy} onClick={() => void connect(date, text)}>{folder.name ? 'Change folder' : 'Choose PDF folder'}</Action>}
          {folder.name && !folder.ready && <Action disabled={busy} onClick={() => void connect(date, text, true)}>Reconnect folder</Action>}
          {folder.name && <Action variant="quiet" disabled={busy} onClick={() => void disconnect()}>Disconnect</Action>}
        </div>
      </div>
    </details>,
    status,
  };
}
