import Dexie, { type EntityTable } from 'dexie';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import { isTauri, invoke } from '@tauri-apps/api/core';
import { Capacitor } from '@capacitor/core';
import type Database from '@tauri-apps/plugin-sql';
import { defaults, fresh, id, validDay, attachmentNames, notePageStyles, notePageColors, noteFonts, noteInks, type Data } from './model';

type Snapshot = { key: string; data: Data };
type Photo = { id: string; image: Blob };
export type Artwork = Photo & { mood: string };
const database = new Dexie('daybook') as Dexie & {
  journal: EntityTable<Snapshot, 'key'>;
  photos: EntityTable<Photo, 'id'>;
  artwork: EntityTable<Artwork, 'id'>;
};
database.version(1).stores({ journal: 'key', photos: 'id' });
database.version(2).stores({ journal: 'key', photos: 'id', artwork: 'id' });
const journalKey = 'v1';
let connection: Promise<Database> | undefined;
const native = () => connection ??= import('@tauri-apps/plugin-sql').then(({ default: Database }) => Database.load('sqlite:daybook.db'));
async function encode(image: Blob) {
  const bytes = new Uint8Array(await image.arrayBuffer());
  const parts: string[] = [];
  for (let i = 0; i < bytes.length; i += 8192) parts.push(String.fromCharCode(...bytes.subarray(i, i + 8192)));
  return btoa(parts.join(''));
}
const decode = (data: string, type: string) => new Blob([Uint8Array.from(atob(data), character => character.charCodeAt(0)).buffer], { type });
export async function read() {
  if (!isTauri()) return (await database.journal.get(journalKey))?.data ?? fresh();
  const db = await native();
  const rows = await db.select<{ snapshot: string }[]>('SELECT snapshot FROM journal WHERE id = $1', [journalKey]);
  if (rows[0]) return JSON.parse(rows[0].snapshot) as Data;
  const existing = (await database.journal.get(journalKey))?.data;
  if (!existing) return fresh();
  for (const { id, image } of await database.photos.toArray()) await db.execute('INSERT OR IGNORE INTO photos VALUES ($1,$2)', [id, await encode(image)]);
  await write(existing);
  return existing;
}
export async function write(data: Data) {
  if (!isTauri()) { await database.journal.put({ key: journalKey, data }); return; }
  await (await native()).execute('INSERT INTO journal VALUES ($1,$2) ON CONFLICT(id) DO UPDATE SET snapshot=excluded.snapshot', [journalKey, JSON.stringify(data)]);
}
export async function getPhoto(id: string) {
  if (!isTauri()) return (await database.photos.get(id))?.image;
  const rows = await (await native()).select<{ image: string }[]>('SELECT image FROM photos WHERE id = $1', [id]);
  return rows[0] ? decode(rows[0].image, 'image/jpeg') : undefined;
}
export async function deletePhoto(id: string) {
  if (!isTauri()) return database.photos.delete(id);
  await (await native()).execute('DELETE FROM photos WHERE id = $1', [id]);
}
export async function putPhoto(image: Blob) {
  const filename = id() + '.jpg';
  if (isTauri()) await (await native()).execute('INSERT INTO photos VALUES ($1,$2)', [filename, await encode(image)]);
  else await database.photos.put({ id: filename, image });
  return filename;
}
export async function listArtwork(): Promise<Artwork[]> {
  if (!isTauri()) return database.artwork.toArray();
  return (await (await native()).select<{ id: string; image: string; mood: string }[]>('SELECT id,image,mood FROM artwork ORDER BY id'))
    .map(row => ({ ...row, image: decode(row.image, 'image/webp') }));
}
export async function replaceArtwork(images: Artwork[]) {
  if (!isTauri()) {
    await database.transaction('rw', database.artwork, async () => {
      await database.artwork.clear();
      if (images.length) await database.artwork.bulkPut(images);
    });
    return;
  }
  const items = await Promise.all(images.map(async item => ({ id: item.id, mood: item.mood, image: await encode(item.image) })));
  await (await native()).execute('INSERT INTO artwork(id,mood,image) SELECT json_extract(value,\'$.id\'), json_extract(value,\'$.mood\'), json_extract(value,\'$.image\') FROM json_each($1) WHERE 1 ON CONFLICT(id) DO UPDATE SET mood=excluded.mood,image=excluded.image', [JSON.stringify(items)]);
  await (await native()).execute('DELETE FROM artwork WHERE id NOT IN (SELECT value FROM json_each($1))', [JSON.stringify(items.map(item => item.id))]);
}
export async function preparePhoto(file: File) {
  if (file.size > 50_000_000) throw new Error('Choose an image smaller than 50 MB.');
  const url = URL.createObjectURL(file);
  try {
    const input = new Image();
    input.src = url;
    await input.decode();
    const scale = Math.min(1, 1600 / Math.max(input.naturalWidth, input.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(input.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(input.naturalHeight * scale));
    const drawing = canvas.getContext('2d');
    if (!drawing) throw new Error('Couldn’t open this photo.');
    drawing.fillStyle = '#141414';
    drawing.fillRect(0, 0, canvas.width, canvas.height);
    drawing.drawImage(input, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) => canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('Couldn’t save the photo.')), 'image/jpeg', 0.86));
  } finally { URL.revokeObjectURL(url); }
}
export async function saveFile(name: string, bytes: Uint8Array, type: string) {
  if (isTauri()) {
    await invoke('save_file', Uint8Array.from(bytes), { headers: { 'x-daybook-filename': name } });
    return;
  }
  const blob = new Blob([Uint8Array.from(bytes).buffer], { type });
  if (Capacitor.getPlatform() === 'android') {
    const [{ Filesystem, Directory }, { Share }] = await Promise.all([import('@capacitor/filesystem'), import('@capacitor/share')]);
    const path = 'daybook-exports/' + name;
    const result = await Filesystem.writeFile({ path, directory: Directory.Cache, data: await encode(blob), recursive: true });
    await Share.share({ title: name, files: [result.uri] });
    return;
  }
  const href = URL.createObjectURL(blob);
  const anchor = Object.assign(document.createElement('a'), { href, download: name });
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(href), 3000);
}
export async function exportBackup(data: Data) {
  const manifest: Data = { ...data, days: {} };
  const entries: Record<string, Uint8Array> = {};
  for (const [date, day] of Object.entries(data.days)) {
    manifest.days[date] = { ...day };
    if (!day.photo) continue;
    const photo = await getPhoto(day.photo);
    if (!photo) throw new Error('A saved photo is missing. The backup was not exported.');
    const filename = date + '.jpg';
    entries['photos/' + filename] = new Uint8Array(await photo.arrayBuffer());
    manifest.days[date].photo = filename;
  }
  for (const name of new Set(attachmentNames(data))) {
    const photo = await getPhoto(name);
    if (!photo) throw new Error('An attached image is missing. The backup was not exported.');
    entries['photos/' + name] = new Uint8Array(await photo.arrayBuffer());
  }
  entries['daybook.json'] = strToU8(JSON.stringify(manifest));
  await saveFile('Daybook-backup.zip', zipSync(entries, { level: 0 }), 'application/zip');
}
const photoPath = /^photos\/[\w-]+\.jpg$/;
const record = (value: unknown) => Boolean(value && typeof value === 'object' && !Array.isArray(value));
const strings = (value: unknown) => typeof value === 'string';
const finite = (value: unknown) => typeof value === 'number' && Number.isFinite(value);
export async function importBackup(source: File) {
  if (source.size > 250_000_000) throw new Error('The backup exceeds 250 MB.');
  let uncompressed = 0;
  const files = unzipSync(new Uint8Array(await source.arrayBuffer()), { filter: file => {
    const included = file.name === 'daybook.json' || photoPath.test(file.name);
    if (!included) return false;
    uncompressed += file.originalSize;
    if (uncompressed > 300_000_000 || (file.name === 'daybook.json' && file.originalSize > 20_000_000)) throw new Error('The backup is too large.');
    return true;
  } });
  if (!files['daybook.json']) throw new Error('Choose a Daybook backup ZIP.');
  const data = JSON.parse(strFromU8(files['daybook.json'])) as Data;
  if (!data || data.version !== 1 || !record(data.settings) || !record(data.days) ||
      !Array.isArray(data.tasks) || data.tasks.some(task => !task || !strings(task.id) || !strings(task.title) || !validDay(task.start) ||
        (task.progressNotes !== undefined && (!record(task.progressNotes) || Object.entries(task.progressNotes)
          .some(([date, note]) => !validDay(date) || typeof note !== 'string' || note.length > 4000)))) ||
      !Array.isArray(data.categories) || data.categories.some(cat => !cat || !strings(cat.id) || !strings(cat.name) || !finite(cat.color)) ||
      !Array.isArray(data.favourites) || !data.favourites.every(finite) || !Array.isArray(data.sessions) ||
      data.sessions.some(session => !session || !validDay(session.date) || !finite(session.minutes)) ||
      !Array.isArray(data.milestones) || !finite(data.best) ||
      Object.entries(data.days).some(([date, day]) => !validDay(date) || !day || !record(day.items) || (day.journal !== undefined && (typeof day.journal !== 'string' || day.journal.length > 20000)) ||
        (day.stickies !== undefined && (!Array.isArray(day.stickies) || day.stickies.some(note =>
          !note || typeof note.id !== 'string' || !/^[a-z0-9]{1,30}$/i.test(note.id) || typeof note.text !== 'string' || note.text.length > 1000 ||
          (note.title !== undefined && (typeof note.title !== 'string' || note.title.length > 70))) ||
          new Set(day.stickies.map(note => note.id)).size !== day.stickies.length)) ||
        (day.photo && (!photoPath.test('photos/' + day.photo) || !files['photos/' + day.photo])))) {
    throw new Error('The backup is incomplete or uses an unsupported format.');
  }
  if (data.documents !== undefined && (!Array.isArray(data.documents) || data.documents.some(note =>
    !note || typeof note.id !== 'string' || !/^[a-z0-9]{1,30}$/i.test(note.id) ||
    typeof note.title !== 'string' || note.title.length > 70 || typeof note.body !== 'string' ||
    note.body.length > 20000 || !validDay(note.day) ||
    (note.font !== undefined && !noteFonts.includes(note.font)) ||
    (note.ink !== undefined && !noteInks.includes(note.ink)) ||
    (note.paper !== undefined && !notePageStyles.includes(note.paper)) ||
    (note.tone !== undefined && !notePageColors.includes(note.tone)) ||
    (note.images !== undefined && (!Array.isArray(note.images) || note.images.some(image =>
      !image || typeof image.id !== 'string' || typeof image.name !== 'string' ||
      !Number.isFinite(image.width) || image.width < 25 || image.width > 100) ||
      new Set(note.images.map(image => image.id)).size !== note.images.length))) || new Set(data.documents.map(note => note.id)).size !== data.documents.length)) {
    throw new Error('Invalid standalone notes in backup.');
  }
  data.settings = { ...defaults, ...data.settings, lock: false, onboarded: true };
  const images: Photo[] = [];
  const restored = new Map<string, string>();
  for (const task of data.tasks) {
    const restoreNames = (names: string[]) => {
      if (!Array.isArray(names)) throw new Error('Invalid task photos in backup.');
      return names.map(name => {
        if (typeof name !== 'string' || !photoPath.test('photos/' + name) || !files['photos/' + name]) throw new Error('Missing task photo in backup.');
        const prior = restored.get(name);
        if (prior) return prior;
        const filename = id() + '.jpg';
        images.push({ id: filename, image: new Blob([Uint8Array.from(files['photos/' + name]).buffer], { type: 'image/jpeg' }) });
        restored.set(name, filename);
        return filename;
      });
    };
    if (task.photos !== undefined) task.photos = restoreNames(task.photos);
    if (task.progressPhotos !== undefined) {
      if (!record(task.progressPhotos)) throw new Error('Invalid task progress in backup.');
      task.progressPhotos = Object.fromEntries(Object.entries(task.progressPhotos).map(([date, names]) => {
        if (!validDay(date)) throw new Error('Invalid task progress date in backup.');
        return [date, restoreNames(names)];
      }));
    }
  }
  for (const note of data.documents ?? []) {
    if (!note.images?.length) continue;
    for (const image of note.images) {
      if (!photoPath.test('photos/' + image.id) || !files['photos/' + image.id]) throw new Error('A note image is missing from the backup.');
      const existing = restored.get(image.id);
      if (existing) { image.id = existing; continue; }
      const name = id() + '.jpg';
      const bytes = files['photos/' + image.id];
      restored.set(image.id, name);
      images.push({ id: name, image: new Blob([Uint8Array.from(bytes).buffer], { type: 'image/jpeg' }) });
      image.id = name;
    }
  }
  for (const day of Object.values(data.days)) {
    if (!day.photo) continue;
    const bytes = files['photos/' + day.photo];
    const filename = id() + '.jpg';
    images.push({ id: filename, image: new Blob([Uint8Array.from(bytes).buffer], { type: 'image/jpeg' }) });
    day.photo = filename;
  }
  return { data, images };
}
export async function replace(data: Data, images: Photo[]) {
  if (isTauri()) {
    const db = await native();
    const staged: string[] = [];
    try {
      for (const image of images) {
        await db.execute('INSERT INTO photos VALUES ($1,$2)', [image.id, await encode(image.image)]);
        staged.push(image.id);
      }
      await write(data);
    } catch (error) {
      await Promise.allSettled(staged.map(deletePhoto));
      throw error;
    }
    await db.execute('DELETE FROM photos WHERE id NOT IN (SELECT value FROM json_each($1))', [JSON.stringify(staged)]).catch(() => {});
    return;
  }
  await database.transaction('rw', [database.journal, database.photos], async () => {
    await database.photos.clear();
    if (images.length) await database.photos.bulkAdd(images);
    await write(data);
  });
}

