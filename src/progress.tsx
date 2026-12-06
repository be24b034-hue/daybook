import { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Camera, Check, Columns2, Download, Pause, Play, RotateCcw } from 'lucide-react';
import { GIFEncoder, applyPalette, quantize } from 'gifenc';
import { getPhoto, saveFile } from './data';
import { dateOf, key, offset, pretty, taskSeries, weekOf, type Task } from './model';
import { useAction, useJournal } from './state';
import { Action, Card, DateArrows, EmptyArt, Header, Modal, Photo, PhotoActions, pageMotion } from './ui';

type Frame = { date: string; name: string };
const dateLabel = (date: string) => pretty(date, { month: 'long', day: 'numeric', year: 'numeric' });
export default function Progress({ initialPhoto, taskProgress }: { initialPhoto?: string; taskProgress: (task: Task) => void }) {
  const { data, today } = useJournal(), run = useAction();
  const [tab, setTab] = useState<'tasks' | 'days'>(initialPhoto ? 'days' : 'tasks');
  const [query, setQuery] = useState('');
  const histories = useMemo(() => {
    const groups = new Map<string, { task: Task; latest: string }>();
    const completionDates = new Map<string, string>();
    for (const [date, day] of Object.entries(data.days)) {
      for (const [taskId, occurrence] of Object.entries(day.items)) {
        if (occurrence.done && date > (completionDates.get(taskId) ?? '')) completionDates.set(taskId, date);
      }
    }
    for (const task of data.tasks) {
      const group = taskSeries(task);
      const dates = [
        groups.get(group)?.latest ?? '', completionDates.get(task.id) ?? '',
        ...Object.keys(task.progressPhotos ?? {}), ...Object.keys(task.progressNotes ?? {}),
      ];
      if (task.photos?.length) dates.push(task.start);
      groups.set(group, { task, latest: dates.reduce((last, date) => date > last ? date : last, '') });
    }
    return [...groups.values()].sort((a, b) => b.latest.localeCompare(a.latest) || a.task.title.localeCompare(b.task.title));
  }, [data.tasks, data.days]);
  const tracked = histories.filter(({ task }) => task.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase()));
  const [month, setMonth] = useState((initialPhoto ?? today).slice(0, 7) + '-01');
  const [mode, setMode] = useState<'viewer' | 'compare' | 'timelapse' | undefined>(initialPhoto ? 'viewer' : undefined);
  const [index, setIndex] = useState(() => Math.max(0, Object.keys(data.days).filter(day => data.days[day].photo).sort().indexOf(initialPhoto ?? ''))), [selection, setSelection] = useState<string[]>([]), [selecting, setSelecting] = useState(false);
  const [playing, setPlaying] = useState(false), [split, setSplit] = useState(52), [busy, setBusy] = useState(false);
  const frames: Frame[] = useMemo(() => Object.entries(data.days).flatMap(([date, day]) => day.photo ? [{ date, name: day.photo }] : []).sort((a, b) => a.date.localeCompare(b.date)), [data.days]);
  const active = frames[index];
  const compare = selection.flatMap(date => frames.filter(frame => frame.date === date)).sort((a, b) => a.date.localeCompare(b.date));
  const first = weekOf(month, data.settings.weekStart);
  const shift = (by: number) => { const date = dateOf(month); setMonth(key(new Date(date.getFullYear(), date.getMonth() + by, 1))); };
  const next = (by: number) => setIndex(value => Math.min(frames.length - 1, Math.max(0, value + by)));
  useEffect(() => {
    if (mode !== 'timelapse' || !playing) return;
    const timer = window.setTimeout(() => {
      if (index >= frames.length - 1) setPlaying(false);
      else next(1);
    }, 750);
    return () => clearTimeout(timer);
  }, [frames.length, index, mode, playing]);
  const select = (date: string) => {
    const item = frames.findIndex(frame => frame.date === date);
    if (item < 0) return;
    if (selecting) setSelection(current => current.includes(date) ? current.filter(day => day !== date) : [...current.slice(-1), date]);
    else { setIndex(item); setMode('viewer'); }
  };
  const makeGif = async () => {
    setBusy(true);
    try { await exportGif(frames); } finally { setBusy(false); }
  };
  return <motion.div {...pageMotion} className="screen progress-screen">
    <Header title="Progress" subtitle="A little change, captured every day." kicker="PHOTO JOURNAL" action={tab === 'days' && <span className="header-count"><Camera size={16} /> {frames.length} {frames.length === 1 ? 'photo' : 'photos'}</span>} />
    <div className="chip-row" aria-label="Progress views">
      <Action aria-pressed={tab === 'tasks'} onClick={() => setTab('tasks')}>By task</Action>
      <Action aria-pressed={tab === 'days'} onClick={() => setTab('days')}>Daily photos</Action>
    </div>
    {tab === 'tasks' && <section className="progress-task-list" aria-label="Task histories">
      <label className="field"><span>Find a task</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search task titles" /></label>
      {tracked.length ? tracked.map(({ task, latest }) => <button key={task.id} type="button" aria-label={'View progress for ' + task.title} onClick={() => taskProgress(task)}>
        <span>{task.title}</span><span className="muted">{latest ? pretty(latest, { month: 'short', day: 'numeric' }) : 'View progress'}</span>
      </button>) : <p className="muted">{data.tasks.length ? 'No matching tasks.' : 'Add a task to start tracking it here.'}</p>}
    </section>}
    {tab === 'days' && <div className="progress-layout">
      <Card className="photo-calendar">
        <div className="card-heading"><div><p className="eyebrow">MONTH VIEW</p><h2>{pretty(month, { month: 'long', year: 'numeric' })}</h2></div>
          <DateArrows label="month" previous={() => shift(-1)} next={() => shift(1)} /></div>
        <div className="photo-grid">
          {Array.from({ length: 7 }, (_, i) => <div className="photo-weekday" key={i}>{pretty(offset(first, i), { weekday: 'short' })}</div>)}
          {Array.from({ length: 42 }, (_, i) => {
            const date = offset(first, i), photo = data.days[date]?.photo, inMonth = date.slice(0, 7) === month.slice(0, 7);
            const selected = selection.includes(date);
            return <motion.button type="button" key={date} className={['photo-day', photo ? 'with-photo' : '', date === today ? 'today-cell' : '', !inMonth ? 'outside' : '', selected ? 'selected' : ''].join(' ')}
              aria-label={dateLabel(date) + (photo ? ', photo saved' : ', no photo')} aria-pressed={selecting ? selected : undefined}
              disabled={!photo} whileTap={{ scale: 0.95 }} onClick={() => select(date)}>
              {photo && <Photo name={photo} alt="" />}<span>{Number(date.slice(-2))}</span>{selected && <Check className="photo-selected" size={13} />}
            </motion.button>;
          })}
        </div>
      </Card>
      <aside className="progress-tools">
        <Card className="photo-tools-card">
          <span className="tile-icon"><Camera size={19} /></span><h2>{data.days[today]?.photo ? 'Today, captured.' : 'Today’s frame'}</h2>
          <p className="muted">{data.days[today]?.photo ? 'Open today’s date to revisit it.' : 'Add a progress photo from your camera or gallery.'}</p>
          {!data.days[today]?.photo && <EmptyArt kind="photo" />}
          {data.days[today]?.photo && <Photo className="tool-thumbnail" name={data.days[today]?.photo} alt="Today’s progress photo" />}
          <PhotoActions date={today} hasPhoto={Boolean(data.days[today]?.photo)} />
        </Card>
        <Card className="photo-tools-card">
          <h2>Look back</h2>
          <Action icon={Columns2} disabled={frames.length < 2} aria-pressed={selecting} onClick={() => { setSelecting(!selecting); setSelection([]); }}>{selecting ? 'Cancel comparison' : 'Compare two dates'}</Action>
          {selecting && <><p className="muted">Select two photo dates on the calendar.</p><Action variant="primary" disabled={selection.length !== 2} onClick={() => { setMode('compare'); setSplit(52); }}>Open comparison ({selection.length}/2)</Action></>}
          <Action icon={Play} disabled={frames.length < 2} onClick={() => { setIndex(0); setMode('timelapse'); setPlaying(true); }}>Play timelapse</Action>
          <Action icon={Download} disabled={frames.length < 2 || busy} onClick={() => run(makeGif())}>{busy ? 'Exporting…' : 'Export GIF'}</Action>
        </Card>
      </aside>
    </div>}
    {mode && <Modal className="photo-dialog" title={mode === 'compare' ? 'Compare photos' : mode === 'timelapse' ? 'Timelapse' : 'Photo journal'} onClose={() => { setPlaying(false); setMode(undefined); }}>
      {mode === 'compare' && compare.length === 2 ? <>
        <div className="comparison">
          <Photo name={compare[1].name} alt={dateLabel(compare[1].date)} />
          <div className="comparison-front" style={{ clipPath: 'inset(0 ' + (100 - split) + '% 0 0)' }}><Photo name={compare[0].name} alt={dateLabel(compare[0].date)} /></div>
          <span className="comparison-line" style={{ left: split + '%' }}><span><Columns2 size={16} /></span></span>
          <input aria-label="Comparison split" type="range" min={0} max={100} value={split} onChange={event => setSplit(Number(event.target.value))} />
        </div><div className="comparison-dates"><span>{dateLabel(compare[0].date)}</span><span>{dateLabel(compare[1].date)}</span></div>
      </> : active && <>
        <motion.div key={active.date} initial={{ opacity: 0.2 }} animate={{ opacity: 1 }} className="full-photo" onPanEnd={(_, info) => {
          if (mode === 'viewer' && Math.abs(info.offset.x) > 48) next(info.offset.x < 0 ? 1 : -1);
        }}><Photo name={active.name} alt={dateLabel(active.date)} /></motion.div>
        <div className="photo-dialog-footer"><div><strong>{dateLabel(active.date)}</strong><p className="muted">{index + 1} / {frames.length}</p></div>
          {mode === 'viewer' ? <DateArrows label="photo" previous={() => next(-1)} next={() => next(1)} /> :
            <Action icon={playing ? Pause : index === frames.length - 1 ? RotateCcw : Play} onClick={() => {
              if (playing) { setPlaying(false); return; }
              if (index === frames.length - 1) setIndex(0);
              setPlaying(true);
            }}>{playing ? 'Pause' : index === frames.length - 1 ? 'Replay' : 'Resume'}</Action>}
        </div>
      </>}
    </Modal>}
  </motion.div>;
}
async function exportGif(frames: Frame[]) {
  const size = 240, gif = GIFEncoder(), canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('GIF export needs a 2D canvas.');
  for (const frame of frames) {
    const blob = await getPhoto(frame.name);
    if (!blob) throw new Error('A progress photo is missing.');
    const image = await createImageBitmap(blob);
    try {
      const scale = size / Math.max(image.width, image.height);
      const width = image.width * scale, height = image.height * scale;
      context.fillStyle = '#0B0B0C';
      context.fillRect(0, 0, size, size);
      context.drawImage(image, (size - width) / 2, (size - height) / 2, width, height);
      const rgba = new Uint8Array(context.getImageData(0, 0, size, size).data.buffer);
      const palette = quantize(rgba, 128);
      gif.writeFrame(applyPalette(rgba, palette), size, size, { palette, delay: 750, repeat: 0 });
    } finally { image.close(); }
  }
  gif.finish();
  await saveFile('Daybook-timelapse.gif', gif.bytes(), 'image/gif');
}

