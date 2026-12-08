import { invoke, isTauri } from '@tauri-apps/api/core';
import { Capacitor } from '@capacitor/core';
import { saveFile } from './data';

type Permission = 'granted' | 'denied' | 'prompt';
type Folder = FileSystemDirectoryHandle & {
  queryPermission(options: { mode: 'readwrite' }): Promise<Permission>;
  requestPermission(options: { mode: 'readwrite' }): Promise<Permission>;
};
const options = { mode: 'readwrite' } as const;
const picker = () => (window as Window & { showDirectoryPicker?: (options: { mode: 'readwrite'; id: string }) => Promise<Folder> }).showDirectoryPicker;
export const supportsJournalFolder = () => isTauri() || Boolean(picker());

function folderRecord(mode: 'readonly' | 'readwrite', update?: Folder): Promise<Folder | undefined> {
  return new Promise((resolve, reject) => {
    const opening = indexedDB.open('daybook-journal-pdf', 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore('preferences');
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      const tx = db.transaction('preferences', mode);
      const store = tx.objectStore('preferences');
      const request = update ? store.put(update, 'folder') : mode === 'readwrite' ? store.delete('folder') : store.get('folder');
      tx.oncomplete = () => { db.close(); resolve(mode === 'readonly' ? request.result : undefined); };
      tx.onabort = () => { db.close(); reject(tx.error ?? new Error('Could not remember the export folder.')); };
    };
  });
}

let selected: Folder | undefined;
export async function journalFolderStatus() {
  if (isTauri()) return { name: await invoke<string | null>('journal_folder'), ready: true };
  if (!supportsJournalFolder()) return { name: null, ready: false };
  selected ??= await folderRecord('readonly');
  return { name: selected?.name ?? null, ready: Boolean(selected && await selected.queryPermission(options) === 'granted') };
}

export async function chooseJournalFolder() {
  if (isTauri()) return invoke<string | null>('choose_journal_folder');
  const choose = picker();
  if (!choose) return null;
  try {
    selected = await choose.call(window, { ...options, id: 'daybook-daily-pdf' });
    await folderRecord('readwrite', selected);
    return selected.name;
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return null;
    throw error;
  }
}

export async function reconnectJournalFolder() {
  if (!selected) return false;
  return await selected.requestPermission(options) === 'granted';
}

export async function disconnectJournalFolder() {
  if (isTauri()) await invoke('disconnect_journal_folder');
  else { await folderRecord('readwrite'); selected = undefined; }
}

export const journalPdfName = (day: string) => `Daybook-${day}.pdf`;

export async function downloadJournalPdf(day: string, bytes: Uint8Array<ArrayBuffer>) {
  const name = journalPdfName(day);
  if (isTauri() || Capacitor.isNativePlatform()) return saveFile(name, bytes, 'application/pdf');
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const link = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(link);
  link.click(); link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 3000);
}

export async function writeJournalPdf(day: string, bytes: Uint8Array<ArrayBuffer>) {
  const name = journalPdfName(day);
  if (isTauri()) {
    await invoke('write_journal_pdf', bytes, { headers: { 'x-daybook-filename': name } });
    return;
  }
  if (!selected || await selected.queryPermission(options) !== 'granted') throw new Error('Reconnect the PDF folder to resume exports.');
  const file = await selected.getFileHandle(name, { create: true });
  const writer = await file.createWritable();
  try { await writer.write(bytes); await writer.close(); }
  catch (error) { await writer.abort().catch(() => {}); throw error; }
}
