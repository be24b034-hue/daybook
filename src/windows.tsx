import { useEffect, useRef, useState } from 'react';
import { emitTo, listen } from '@tauri-apps/api/event';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { ArrowRight, X } from 'lucide-react';
import { Action, IconAction, Mark } from './ui';

export function QuickPopup() {
  const [entry, setEntry] = useState(''), [error, setError] = useState(''), [busy, setBusy] = useState(false);
  const field = useRef<HTMLInputElement>(null);
  const hide = () => { setEntry(''); setError(''); setBusy(false); void getCurrentWindow().hide(); };
  useEffect(() => {
    let ended = false;
    const pending = [
      listen<string>('quick-saved', message => {
        if (!message.payload) hide();
        else { setError(message.payload); setBusy(false); }
      }),
      listen('quick-ready', () => field.current?.focus()),
    ];
    const key = (event: KeyboardEvent) => { if (event.key === 'Escape') hide(); };
    addEventListener('keydown', key);
    void Promise.all(pending).then(stop => { if (ended) stop.forEach(unlisten => unlisten()); });
    return () => { ended = true; removeEventListener('keydown', key); void Promise.all(pending).then(stop => stop.forEach(unlisten => unlisten())); };
  }, []);
  return <main className="quick-popup">
    <header data-tauri-drag-region><Mark size={24} /><h1>Quick add</h1><IconAction icon={X} label="Close quick add" onClick={hide} /></header>
    <form onSubmit={event => {
      event.preventDefault();
      if (!entry.trim() || busy) return;
      setBusy(true); setError('');
      void emitTo('main', 'quick-submit', entry).catch(() => { setBusy(false); setError('Open Daybook and try again.'); });
    }}>
      <input ref={field} autoFocus aria-label="Task" placeholder="What needs doing?" value={entry} onChange={event => setEntry(event.target.value)} maxLength={180} />
      <Action icon={ArrowRight} variant="primary" type="submit" disabled={!entry.trim() || busy}>Add</Action>
    </form>
    {error ? <p role="alert">{error}</p> : <p>Try “read tomorrow at 7pm”.</p>}
  </main>;
}

