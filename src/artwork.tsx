import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { listArtwork, replaceArtwork, type Artwork } from './data';
import { delta } from './model';
import { quoteIndex, quotes } from './quotes';
import { ArtworkDivider } from './view-controls';
import { ChevronRight } from 'lucide-react';
import { useReactive } from './reactive';

const images = import.meta.glob('./assets/art/*/*.{webp,png}', { eager: true, query: '?url', import: 'default' }) as Record<string, string>;
export const quoteFor = (date: string) => quotes[quoteIndex(date)];
const symbol = 'daybook-artwork';
export async function selectArtwork(files: FileList) {
  const accepted = [...files].filter(file => /^image\/(jpeg|png|webp|avif)$/i.test(file.type) && file.size <= 30_000_000).slice(0, 24);
  if (!accepted.length) throw new Error('That folder has no supported images.');
  const batch: Artwork[] = [];
  for (const file of accepted) {
    const bitmap = await createImageBitmap(file);
    try {
      const height = Math.min(bitmap.height, 1600), width = Math.min(Math.round(height * 2 / 3), bitmap.width);
      const scale = Math.max(width / bitmap.width, height / bitmap.height);
      const canvas = Object.assign(document.createElement('canvas'), { width, height });
      const context = canvas.getContext('2d');
      if (!context) throw new Error('The image could not be prepared.');
      context.drawImage(bitmap, (width - bitmap.width * scale) / 2, (height - bitmap.height * scale) / 2, bitmap.width * scale, bitmap.height * scale);
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob(value => value ? resolve(value) : reject(new Error('The image could not be saved.')), 'image/webp', 0.8));
      const relative = file.webkitRelativePath || file.name;
      const mood = relative.toLowerCase().split('/').slice(0, -1).reverse().find(part => ['today', 'progress', 'insights', 'settings'].includes(part)) ?? '*';
      batch.push({ id: relative, mood, image: blob });
    } finally { bitmap.close(); }
  }
  await replaceArtwork(batch);
  window.dispatchEvent(new Event(symbol));
  return batch.length;
}
export async function restoreArtwork() {
  await replaceArtwork([]);
  window.dispatchEvent(new Event(symbol));
}
export function ArtworkPanel({ mood, date }: { mood: string; date: string }) {
  const reactive = useReactive(-10);
  const [local, setLocal] = useState<Artwork[]>([]);
  useEffect(() => {
    let active = true;
    const apply = () => { void listArtwork().then(value => { if (active) setLocal(value); }).catch(() => {}); };
    apply();
    window.addEventListener(symbol, apply);
    return () => { active = false; window.removeEventListener(symbol, apply); };
  }, []);
  const localItems = useMemo(() => local.filter(item => item.mood === mood || item.mood === '*').sort((a, b) => a.id.localeCompare(b.id)), [local, mood]);
  const bundled = useMemo(() => Object.entries(images).filter(([name]) => name.includes('/' + mood + '/')).sort(([a], [b]) => a.localeCompare(b)).map(([, url]) => url), [mood]);
  const rotation = mood + date;
  const [choice, choose] = useState({ rotation, offset: 0 });
  const offset = choice.rotation === rotation ? choice.offset : 0;
  const count = localItems.length || bundled.length;
  const index = offset + Math.abs(delta(date, '2025-01-01'));
  const item = localItems[index % localItems.length];
  const [preferred, setPreferred] = useState<{ id: string; url: string }>();
  useEffect(() => {
    if (!item) { setPreferred(undefined); return; }
    const url = URL.createObjectURL(item.image);
    setPreferred({ id: item.id, url });
    return () => URL.revokeObjectURL(url);
  }, [item]);
  const image = preferred?.id === item?.id && preferred ? preferred.url : bundled[index % bundled.length];
  const quote = quoteFor(date);
  return <aside className="artwork-panel" data-mood={mood} aria-label="Daily artwork" {...reactive.events}>
    <AnimatePresence initial={false}>{image && <motion.img key={image} src={image} alt="" loading="lazy" style={reactive.points}
      initial={{ opacity: 0, filter: 'blur(3px)' }} animate={{ opacity: 1, filter: 'blur(0px)' }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }} />}</AnimatePresence>
    <ArtworkDivider />
    {count > 1 && <button className="next-art" aria-label="Next photograph" title="Next photograph" onClick={() => choose({ rotation, offset: (offset + 1) % count })}><ChevronRight size={17} /></button>}
    <div className="artwork-quote"><blockquote>“{quote.text}”</blockquote><cite>— {quote.author}</cite></div>
  </aside>;
}

