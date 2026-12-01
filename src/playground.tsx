import { useState } from 'react';
import { AnimatePresence, Reorder, motion } from 'motion/react';
import { ArrowLeft, ArrowRight, CalendarDays, Check, Image, Plus, Search, Trash2 } from 'lucide-react';
import { Action, Card, EmptyArt, Mark, Modal, NumberUp, spring } from './ui';
import { paperTick, useReactive } from './reactive';

export default function Playground() {
  const [tasks, setTasks] = useState(['Sketch a new idea', 'Read ten pages', 'Take a short walk']);
  const [done, setDone] = useState<string[]>([]), [draft, setDraft] = useState(''), [date, setDate] = useState(1);
  const [palette, setPalette] = useState(false), [filter, setFilter] = useState(''), [selected, setSelected] = useState(0);
  const [undo, setUndo] = useState<() => void>(), [message, setMessage] = useState(''), [stamp, setStamp] = useState(0), [sound, setSound] = useState(false);
  const [tab, setTab] = useState('Today'), [art, setArt] = useState(0);
  const image = useReactive(0, 2.6), highlights = useReactive(0);
  const coverArt = Object.values(import.meta.glob('./assets/art/today/*.webp', { eager: true, query: '?url', import: 'default' })) as string[];
  const dismiss = () => { setMessage(''); setUndo(undefined); };
  const show = (label: string, undo: () => void) => { setMessage(label); setUndo(() => undo); };
  const complete = (task: string) => {
    if (sound) paperTick();
    setDone(current => [...current, task]); setTasks(current => current.filter(item => item !== task));
    show('Task completed.', () => { setDone(current => current.filter(item => item !== task)); setTasks(current => [...current, task]); });
  };
  const tabs = ['Today', 'Progress', 'Insights'];
  return <main className="playground">
    <header className="page-header"><div><Mark size={34} /><h1>Interaction playground</h1></div><a href="/app/">Back to Daybook</a></header>
    <p className="muted">Development preview. These interactions use sample data.</p>
    <div className="playground-grid">
      <Card><h2>01. Cursor, press, and tilt</h2><motion.div className="playground-sample interactive-surface" {...highlights.events}>
        <motion.i className="cursor-spot" style={highlights.spot} /><Action variant="primary">Magnetic button</Action>
        <motion.div {...image.events} style={{ ...image.points, transformPerspective: 700 }}><img src={coverArt[0]} alt="Film still for tilt preview" /></motion.div>
      </motion.div><label className="floating-field"><input placeholder=" " /><span>Focus the input</span></label></Card>
      <Card><h2>02. Task layout, reorder, and undo</h2><p className="muted"><NumberUp value={done.length} /> complete</p>
        <form className="quick-add" onSubmit={event => { event.preventDefault(); if (draft.trim()) { setTasks([...tasks, draft.trim()]); setDraft(''); } }}>
          <input aria-label="Sample task name" value={draft} onChange={event => setDraft(event.target.value)} placeholder="New task…" /><Action type="submit" icon={Plus}>Add</Action>
        </form>
        <Reorder.Group axis="y" className="task-list" values={tasks} onReorder={setTasks}>{tasks.map((task, index) =>
          <Reorder.Item key={task} value={task} className="task-row" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .18, delay: index * .03 }}>
            <Action icon={Check} onClick={() => complete(task)}>Complete</Action><span>{task}</span>
            <Action icon={Trash2} onClick={() => { setTasks(tasks.filter(item => item !== task)); show('Task removed.', () => setTasks(current => [...current, task])); }}>Delete</Action>
          </Reorder.Item>)}</Reorder.Group>
        {!!done.length && <div className="done-section"><h3>Done</h3>{done.map(task => <motion.p layout key={task} className="checked-playground">{task}</motion.p>)}</div>}</Card>
      <Card><h2>03. Diary turns and tally</h2><div className="chip-row">
        <Action icon={ArrowLeft} onClick={() => setDate(date - 1)}>Previous day</Action>
        <Action icon={ArrowRight} onClick={() => setDate(date + 1)}>Next day</Action>
        <Action icon={Check} onClick={() => setStamp(stamp + 1)}>Stamp streak</Action>
      </div><motion.div onPanEnd={(_, info) => { if (Math.abs(info.offset.x) > 30) setDate(date + (info.offset.x < 0 ? 1 : -1)); }} className="playground-day">
        <AnimatePresence mode="popLayout"><motion.strong key={date} initial={{ x: 8, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -8, opacity: 0 }} transition={spring}><NumberUp value={date} /></motion.strong></AnimatePresence>
        <motion.span key={stamp} initial={{ scale: 1.15 }} animate={{ scale: 1 }} transition={spring}><NumberUp value={stamp} /> tally marks</motion.span>
      </motion.div></Card>
      <Card><h2>04. Navigation, artwork, and palette</h2><div className="segments">{tabs.map(item => <button key={item} type="button" aria-pressed={item === tab} onClick={() => setTab(item)}>
        {item === tab && <motion.i layoutId="playground-nav" className="segment-indicator" />}<CalendarDays size={14} /> {item}</button>)}</div>
        <div className="chip-row"><Action icon={Search} onClick={() => setPalette(true)}>Open command palette</Action><Action icon={Image} onClick={() => setArt(art + 1)}>Change artwork</Action></div>
        <div className="playground-cover"><AnimatePresence initial={false}><motion.img key={art} src={coverArt[art % coverArt.length]} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: .22 }} alt="Film artwork crossfade sample" /></AnimatePresence></div>
      </Card>
      <Card><h2>05. Line drawings and optional sound</h2><EmptyArt /><label><input type="checkbox" checked={sound} onChange={event => setSound(event.target.checked)} /> Task sound</label><Action variant="quiet" disabled={!sound} onClick={paperTick}>Play paper tick</Action></Card>
    </div>
    {palette && <Modal title="Command palette" onClose={() => setPalette(false)}><div className="form-stack">
      <label className="palette-search"><Search size={17} /><input aria-label="Filter sample commands" autoFocus value={filter} onChange={event => { setFilter(event.target.value); setSelected(0); }}
        onKeyDown={event => { if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); setSelected(current => current + (event.key === 'ArrowDown' ? 1 : -1)); } }} /></label>
      <motion.div layout className="palette-results">{['New task', 'Open Today', 'Open Progress', 'Open Insights'].filter(item => item.toLowerCase().includes(filter.toLowerCase())).map((item, i) =>
        <Action key={item} className="palette-option" variant="quiet" onPointerEnter={() => setSelected(i)} onClick={() => setPalette(false)}>
          {selected === i && <motion.i layoutId="playground-palette" className="palette-highlight" />}{item}</Action>)}</motion.div>
    </div></Modal>}
    {message && <div className="toast-stack"><motion.div className="toast" drag="x" dragConstraints={{ left: 0, right: 0 }} onDragEnd={(_, info) => { if (Math.abs(info.offset.x) > 55) dismiss(); }}>
      {message}<button onClick={() => { undo?.(); dismiss(); }}>Undo</button></motion.div></div>}
  </main>;
}

