import { useEffect, useState } from 'react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Maximize, Minimize } from 'lucide-react';
import { desktop } from './platform';
import { IconAction } from './ui';

export function FullscreenButton() {
  const [active, setActive] = useState(false);
  const [error, setError] = useState('');
  async function toggle() {
    try {
      if (desktop()) {
        const win = getCurrentWindow();
        const next = !(await win.isFullscreen());
        await win.setFullscreen(next);
        setActive(next);
      } else if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
      setError('');
    } catch { setError('Full screen is unavailable in this window.'); }
  }
  useEffect(() => {
    const sync = () => setActive(Boolean(document.fullscreenElement));
    if (desktop()) void getCurrentWindow().isFullscreen().then(setActive).catch(() => {});
    document.addEventListener('fullscreenchange', sync);
    const key = (event: KeyboardEvent) => {
      if (!desktop()) return;
      if (event.key === 'F11' || (active && event.key === 'Escape' && !document.querySelector('[role="dialog"]'))) {
        event.preventDefault(); if (!event.repeat) void toggle();
      }
    };
    window.addEventListener('keydown', key);
    return () => { window.removeEventListener('keydown', key); document.removeEventListener('fullscreenchange', sync); };
  }, [active]);
  if (!desktop() && !document.fullscreenEnabled) return null;
  return <><IconAction icon={active ? Minimize : Maximize} label={active ? 'Exit full screen (F11)' : 'Enter full screen (F11)'} aria-pressed={active} onClick={() => void toggle()} />{error && <span role="status">{error}</span>}</>;
}

const minWidth = 20, maxWidth = 44;
const clamp = (value: number) => Math.max(minWidth, Math.min(maxWidth, value));
const storageKey = 'daybook-art-width';

export function ArtworkDivider() {
  const [width, setWidth] = useState(() => {
    try { const value = Number(localStorage.getItem(storageKey)); return value && Number.isFinite(value) ? clamp(value) : 32; }
    catch { return 32; }
  });
  useEffect(() => {
    document.documentElement.style.setProperty('--art-width', width + '%');
  }, [width]);
  function save(value: number) {
    setWidth(value);
    try { localStorage.setItem(storageKey, String(value)); } catch { /* Session resizing remains available. */ }
  }
  function pointerWidth(event: React.PointerEvent<HTMLDivElement>) {
    const shell = event.currentTarget.closest('.app-shell')!.getBoundingClientRect();
    return clamp(Math.round((shell.right - event.clientX) / shell.width * 100));
  }
  return <div className="art-divider" role="separator" tabIndex={0} aria-label="Resize artwork" aria-orientation="vertical"
    aria-valuemin={minWidth} aria-valuemax={maxWidth} aria-valuenow={width} aria-valuetext={width + ' percent'}
    title="Drag to resize artwork · Double-click to reset"
    onPointerDown={event => { if (event.button === 0) { event.currentTarget.setPointerCapture(event.pointerId); event.currentTarget.focus(); } }}
    onPointerMove={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) setWidth(pointerWidth(event)); }}
    onPointerUp={event => { if (event.currentTarget.hasPointerCapture(event.pointerId)) { event.currentTarget.releasePointerCapture(event.pointerId); save(width); } }}
    onDoubleClick={() => save(32)}
    onKeyDown={event => {
      const sizes: Record<string, number> = { ArrowLeft: width + 2, ArrowRight: width - 2, Home: minWidth, End: maxWidth };
      if (event.key in sizes) { event.preventDefault(); event.stopPropagation(); save(clamp(sizes[event.key])); }
    }} />;
}
