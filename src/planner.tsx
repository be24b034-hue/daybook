import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { AnimatePresence, LayoutGroup, Reorder, motion, useDragControls, useReducedMotion } from 'motion/react';
import { ArrowDown, ArrowRight, ArrowUp, Bookmark, CalendarCheck, Camera, Check, ChevronRight, Clock3, GripVertical, NotebookPen, Plus, Repeat2, SlidersHorizontal, Timer, Trash2 } from 'lucide-react';
import { counts, dateOf, delta, done, habitStreak, id, move, offset, parseEntry, pretty, qualifies, setItem, streaks, tasksOn, weekOf, type Data, type Task } from './model';
import { useAction, useJournal } from './state';
import { tap } from './platform';
import { Action, Card, DateArrows, Empty, EmptyArt, Flame, IconAction, NumberUp, Photo, PhotoActions, Ring, categoryColors, spring } from './ui';
import { MonthTally } from './diary-details';
import { DailyFocus } from './daily-focus';
import { paperTick, useReactive } from './reactive';

export type Range = 'Today' | 'Tomorrow' | 'Later';
export const ranges: Range[] = ['Today', 'Tomorrow', 'Later'];
export type EditTask = (task: Task, date: string, existing: boolean) => void;

const quickTitle = 'Add a task';
export function Planner({ taskProgress, openJournal, added, messages, range, setRange, date, setDate, edit, focus, review, progress }: {
  taskProgress: (task: Task, date: string) => void; openJournal: () => void; messages: ReactNode; added: (day: string) => void; range: Range; setRange: (mode: Range) => void; date: string; setDate: (date: string) => void;
  edit: EditTask; focus: (task: Task) => void; review: (date: string) => void; progress: () => void;
}) {
  const { data, today, change, notice } = useJournal(), run = useAction();
  const [weekOverride, setWeekOverride] = useState<string>();
  const [adding, setAdding] = useState(false);
  const [entry, setEntry] = useState(''), [horizon, setHorizon] = useState(30);
  const photoMotion = useReactive(0, 2.6);
  useEffect(() => setWeekOverride(undefined), [date, data.settings.weekStart]);
  const week = weekOverride ?? weekOf(date, data.settings.weekStart);
  const upcoming = range === 'Later';
  const isToday = date === today && !upcoming;
  const tomorrow = offset(today, 1), yesterday = offset(today, -1);
  const carry = tasksOn(data, yesterday).filter(task => !task.repeat && !done(data, yesterday, task.id));
  const stats = counts(data, date);
  const streak = useMemo(() => streaks(data, today), [data, today]);
  const present = dateOf(date);
  const month = present.toLocaleDateString(undefined, { month: 'long' });
  const parsed = parseEntry(entry, today, upcoming ? offset(today, 2) : date);
  const draft = (): Task => ({ ...parsed, id: id(), priority: false, remind: false });
  const add = (event: FormEvent) => {
    event.preventDefault();
    if (!parsed.title || adding) return;
    const task = draft();
    const submitted = entry;
    setAdding(true);
    run(change(current => ({ ...current, tasks: [...current.tasks, task] })).then(() => {
      tap(); setEntry(current => current === submitted ? '' : current); added(task.start);
    }).finally(() => setAdding(false)));
  };
  const upcomingDays = upcoming ? Array.from({ length: horizon }, (_, i) => offset(today, i + 2)).filter(day => tasksOn(data, day).length) : [];
  const photo = data.days[date]?.photo;
  const future = upcoming || date > today;
  const weekEnd = offset(week, 6);
  const monthTitle = week.slice(0, 7) === weekEnd.slice(0, 7)
    ? pretty(weekEnd, { month: 'long', year: 'numeric' })
    : pretty(week, { month: 'short' }) + ' – ' + pretty(weekEnd, { month: 'short', year: 'numeric' });
  const reviewButton = <Action icon={NotebookPen} onClick={() => review(upcoming ? today : date)}>Review</Action>;
  return <div className="planner-layout">
    <div className="planner-main">
      <header className="today-header">
        {upcoming ? <h1>The days ahead</h1> : <motion.h1 className="diary-date" aria-label={pretty(date, { dateStyle: 'full' })}>
          <AnimatePresence initial={false} mode="popLayout"><motion.span className={'diary-number ' + (isToday ? 'is-today' : '')} key={date} layoutId="diary-date"
            initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -8 }} transition={spring}>{date.slice(-2)}</motion.span></AnimatePresence>
          <span className="diary-label"><span>{month}</span><span>{pretty(date, { weekday: 'long' })} · {present.getFullYear()}</span></span>
        </motion.h1>}
        {!isToday && <Action variant="quiet" onClick={() => setRange('Today')}>Back to today <kbd>T</kbd></Action>}
        <Action icon={NotebookPen} variant="quiet" onClick={openJournal}>Journal</Action>
      </header>
      <details className="day-planning"><summary>Calendar and schedule</summary>
      <div className="planner-controls">
        <div className="segments" aria-label="Planner date range">{ranges.map(item =>
          <button type="button" key={item} aria-pressed={range === item && (item === 'Later' || date === (item === 'Today' ? today : tomorrow))} onClick={() => setRange(item)}>
            {range === item && (item === 'Later' || date === (item === 'Today' ? today : tomorrow)) && <motion.span layoutId="planner-range" className="segment-indicator" transition={spring} />}
            <span>{item}</span></button>)}</div>
        <div className="calendar-heading"><span>{monthTitle}</span><DateArrows label="week" previous={() => setWeekOverride(offset(week, -7))} next={() => setWeekOverride(offset(week, 7))} /></div>
      </div>
      <motion.div className="week-strip" onPanEnd={(_, info) => { if (Math.abs(info.offset.x) > 46) setDate(offset(date, info.offset.x < 0 ? 1 : -1)); }}>
        {Array.from({ length: 7 }, (_, index) => {
          const day = offset(week, index), active = date === day && !upcoming, activity = counts(data, day);
          return <motion.button key={day} type="button" className={'reactive-nav ' + (active ? 'active' : '')} whileTap={{ scale: 0.97 }} aria-pressed={active} aria-label={pretty(day, { weekday: 'long', month: 'long', day: 'numeric' })}
            data-today={day === today} onClick={() => setDate(day)}>
            <span>{pretty(day, { weekday: 'short' }).slice(0, 3)}</span><strong>{Number(day.slice(-2))}</strong><i className={activity.total ? activity.complete === activity.total ? 'all' : 'planned' : ''} /></motion.button>;
        })}
      </motion.div></details>

      {!upcoming && <div className="diary-progress">
        <span><NumberUp value={stats.percent} />% complete</span><span>{stats.complete}/{stats.total} · goal {data.settings.goal}</span>
      </div>}

      {isToday && carry.length > 0 && <div className="carry glass"><div className="tile-icon"><CalendarCheck size={17} /></div>
        <div><strong>Carry over?</strong><p className="muted">{carry.length} unfinished {carry.length === 1 ? 'task' : 'tasks'} from yesterday</p></div>
        <Action icon={ArrowRight} onClick={() => run(change(current => tasksOn(current, yesterday).filter(task => !task.repeat && !done(current, yesterday, task.id)).reduce((next, task) => move(next, task, yesterday, today), current)))}>Move to today</Action></div>}

      <section className="agenda">
        <div className="section-heading"><div><h2>{upcoming ? 'Upcoming' : 'Tasks'}</h2></div>
          <Action icon={Plus} variant="quiet" onClick={() => edit(draft(), parsed.start, false)}>Add</Action></div>
        <motion.form layout className="quick-add" onSubmit={add}>
          <Plus size={18} /><input aria-label="Quick add a task" placeholder={isToday || upcoming ? quickTitle + '…' : 'Add a task to ' + pretty(date, { weekday: 'long' }) + '…'} value={entry} onChange={event => setEntry(event.target.value)} maxLength={180} />
          <IconAction icon={SlidersHorizontal} label="Task details" onClick={() => edit(draft(), parsed.start, false)} />
          <IconAction icon={ArrowRight} type="submit" label="Add typed task" disabled={adding || !parsed.title} />
        </motion.form>
        {parsed.title && (parsed.start !== date || parsed.time) && <p className="entry-destination">Adds to {pretty(parsed.start, { weekday: 'short', month: 'short', day: 'numeric' })}{parsed.time && ' · ' + parsed.time}</p>}
        {messages}
        {isToday && <DailyFocus key={date} date={date} tasks={tasksOn(data, date)} start={focus} review={() => review(date)} />}
        {upcoming ? upcomingDays.length ? <div className="upcoming-list">{upcomingDays.map(day => <section key={day}>
          <h3>{pretty(day, { weekday: 'long', month: 'short', day: 'numeric' })}</h3><Tasks date={day} edit={edit} focus={focus} taskProgress={taskProgress} /></section>)}</div> :
          <Empty title="Open days ahead." text="Future tasks and habits will appear here by date." /> : <Tasks date={date} edit={edit} focus={focus} taskProgress={taskProgress} />}
        {upcoming && <Action onClick={() => setHorizon(horizon + 30)}>Show more days</Action>}
      </section>
    </div>
    <details className="day-notes"><summary>Daily photo and review</summary>
    <aside className="planner-aside" aria-label="Day journal">
      {!future && <Card className="streak-card">
        <div><h2>Streak</h2><motion.strong className="streak-value" key={streak.current} initial={{ scale: 1.15 }} animate={{ scale: 1 }} transition={spring}><NumberUp value={streak.current} /><span>{streak.current === 1 ? ' day' : ' days'}</span></motion.strong><p className="muted">Best {streak.best}</p></div>
        <MonthTally />
      </Card>}
      <Card className="photo-card">
        <div className="card-heading"><h2>{isToday ? 'Today’s photo' : 'Daily photo'}</h2>{!future && photo && <Check size={18} />}</div>
        {!future && photo && <motion.button type="button" onClick={progress} className="photo-preview mounted-photo interactive-surface" aria-label="Open photo journal" {...photoMotion.events}
          style={{ ...photoMotion.points, transformPerspective: 850 }} initial={{ opacity: 0, y: -14 }} animate={{ opacity: 1, y: 0 }} transition={spring}>
          <Photo name={photo} alt={pretty(date, { dateStyle: 'full' }) + ' progress photo'} /><span>{pretty(date, { day: '2-digit', month: 'short', year: 'numeric' })}</span><motion.i className="cursor-spot" style={photoMotion.spot} />
        </motion.button>}
        {future ? <p className="muted">Photo opens on this day</p> : <PhotoActions date={date} hasPhoto={Boolean(photo)} />}
      </Card>
    </aside>{reviewButton}
    </details>
  </div>;
}
function MiniWeek({ data, date }: { data: Data; date: string }) {
  const values = Array.from({ length: 7 }, (_, i) => counts(data, offset(date, i - 6)).percent);
  return <div className="mini-week" aria-label="Task completion over the past seven days">
    {values.map((value, i) => <motion.span key={i} initial={{ height: 4 }} animate={{ height: 4 + value * 0.24 }} transition={{ delay: 0.035 * i, duration: 0.32 }} className={value > 0 ? 'filled' : ''} />)}
    <span className="mini-caption">Last 7 days</span>
  </div>;
}

const repeatName: Record<string, string> = { daily: 'Daily', weekdays: 'Weekdays', days: 'Selected days', interval: 'Repeats', weekly: 'Weekly', monthly: 'Monthly' };
function Tasks({ date, edit, focus, taskProgress }: { date: string; edit: EditTask; taskProgress: (task: Task, date: string) => void; focus: (task: Task) => void }) {
  const { data, today, change, notice } = useJournal(), run = useAction();
  const stable = useMemo(() => tasksOn(data, date), [data, date]);
  const [order, setOrder] = useState(stable);
  const orderRef = useRef(order);
  useEffect(() => { setOrder(stable); orderRef.current = stable; }, [stable]);
  const reorder = (list: Task[]) => { orderRef.current = list; setOrder(list); };
  const persist = () => {
    const order = orderRef.current;
    if (order.every((task, index) => task.id === stable[index]?.id)) return;
    run(change(current => order.reduce((next, task, rank) => setItem(next, date, task.id, { rank }), current)));
  };
  const nudge = (task: Task, shift: number) => {
    const copy = [...orderRef.current], start = copy.findIndex(item => item.id === task.id);
    const next = Math.max(0, Math.min(copy.length - 1, start + shift));
    copy.splice(next, 0, ...copy.splice(start, 1));
    reorder(copy); persist();
  };
  if (!order.length) return <Empty title="A fresh page." text="Add the first thing you want to get done." />;
  const groups = [order.filter(task => !done(data, date, task.id)), order.filter(task => done(data, date, task.id))];
  return <LayoutGroup id={'diary-' + date}>{groups.map((items, group) => Boolean(items.length) &&
    <section key={group} className={group ? 'done-section' : ''}>
    {group === 1 && <h3 className="done-title">Done</h3>}
    <Reorder.Group axis="y" values={items} onReorder={list => reorder(group ? [...groups[0], ...list] : [...list, ...groups[1]])} className="task-list" aria-label={group ? 'Done' : 'Tasks'}>
    {items.map((task, index) => <TaskRow key={task.id} task={task} index={index} date={date} checked={done(data, date, task.id)}
      complete={onlyComplete => {
        const wasDone = done(data, date, task.id), next = onlyComplete || !wasDone;
        run(change(current => setItem(current, date, task.id, { done: next })).then(() => {
          if (next && !wasDone) notice('Task completed.', () => run(change(current => setItem(current, date, task.id, { done: false }))));
        }));
      }}
      edit={() => edit(task, date, true)} progress={() => taskProgress(task, date)} onDragEnd={persist}
      actions={<>
        <Action icon={Timer} onClick={() => focus(task)}>Focus</Action>
        <Action icon={ArrowRight} onClick={() => run(change(current => move(current, task, date, offset(date > today ? date : today, 1))).then(() => notice('Task moved.')))}>Next day</Action>
        <IconAction icon={ArrowUp} label="Move task up" onClick={() => nudge(task, -1)} disabled={index === 0} />
        <IconAction icon={ArrowDown} label="Move task down" onClick={() => nudge(task, 1)} disabled={index === order.length - 1} />
        <IconAction icon={Trash2} label="Delete this occurrence" onClick={() => run(change(current => setItem(current, date, task.id, { hidden: true })).then(() => notice('Task removed.', () => run(change(current => setItem(current, date, task.id, { hidden: false }))))))} />
      </>} />)}
  </Reorder.Group></section>)}</LayoutGroup>;
}

function TaskRow({ task, index, date, checked, complete, edit, progress, onDragEnd, actions }: {
  task: Task; index: number; date: string; checked: boolean; complete: (swipe: boolean) => void;
  edit: () => void; progress: () => void; onDragEnd: () => void; actions: ReactNode;
}) {
  const { data } = useJournal(), drag = useDragControls(), reduced = useReducedMotion(), [expanded, setExpanded] = useState(false), [dragging, setDragging] = useState(false);
  const reactive = useReactive(0);
  const photos = [...(task.photos ?? []), ...(task.progressPhotos?.[date] ?? [])];
  const category = data.categories.find(item => item.id === task.category);
  const toggle = (swipe = false) => {
    if (!checked) { tap(); if (data.settings.sound) paperTick(); }
    if (!swipe || !checked) complete(swipe);
  };
  return <Reorder.Item value={task} layoutId={'task-' + task.id} dragListener={false} dragControls={drag}
    onDragStart={() => setDragging(true)} onDragEnd={() => { setDragging(false); onDragEnd(); }}
    data-dragging={dragging} initial={reduced ? false : { opacity: 0, y: 6 }} animate={{ opacity: checked ? 0.52 : 1, y: checked ? 2 : 0 }}
    transition={{ layout: spring, opacity: { duration: .18, delay: Math.min(index, 7) * .03 } }} className={'task-item ' + (checked ? 'is-done' : '')}>
    <motion.div className={'task-row interactive-surface ' + (checked ? 'checked' : '')} {...reactive.events} onPanEnd={(_, info) => {
      if (Math.abs(info.offset.x) < 42 || Math.abs(info.offset.y) > Math.abs(info.offset.x) * 0.5) return;
      if (info.offset.x > 0) toggle(true); else { setExpanded(true); tap(); }
    }}>
      <motion.i className="cursor-spot" style={reactive.spot} />
      <button type="button" className="task-check" aria-label={'Complete ' + task.title} role="checkbox" aria-checked={checked} onClick={() => toggle()}>
        <span className="check-box">{checked && <svg viewBox="0 0 24 24" aria-hidden="true"><motion.path d="M4.8 12.6q2.1 1.6 4.7 4.4Q15.1 10.4 21 5.8" initial={reduced ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.2 }} /></svg>}</span>
      </button>
      <button type="button" className="task-copy" aria-label={'Edit ' + task.title} onClick={edit}>
        <span className="task-title">{task.title}{checked && <motion.i initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} />}</span>
        {Boolean(photos.length) && <span className="task-photo-strip">{photos.slice(0, 3).map((name, i) => <Photo key={name} name={name} alt={'Task photo ' + (i + 1)} />)}<small>{photos.length} {photos.length === 1 ? 'photo' : 'photos'}</small></span>}
        {(category || task.time || task.repeat || task.priority) && <span className="task-meta">
          {category && <span><i style={{ background: categoryColors[category.color % categoryColors.length] }} />{category.name}</span>}
          {task.time && <span><Clock3 size={12} />{task.time}</span>}
          {task.priority && <span className="priority">Priority</span>}
          {task.repeat && <span><Repeat2 size={12} />{repeatName[task.repeat.kind]} · {habitStreak(data, task, date)}</span>}
        </span>}
        {task.repeat && <span className="habit-mini" aria-label="Past seven days">
          {Array.from({ length: 7 }, (_, i) => <i key={i} className={done(data, offset(date, i - 6), task.id) ? 'hit' : ''} />)}</span>}
      </button>
      <button type="button" aria-label={'Drag to reorder ' + task.title} className="drag-handle icon-action" onPointerDown={event => { drag.start(event); tap(); }} title="Drag to reorder"><GripVertical size={16} /></button>
      <IconAction icon={Camera} label={'Progress for ' + task.title} onClick={progress} />
      <IconAction icon={ChevronRight} label={'Actions for ' + task.title} aria-expanded={expanded} onClick={() => setExpanded(!expanded)} />
    </motion.div>
    <AnimatePresence>{expanded && <motion.div className="task-actions" initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }}>{actions}</motion.div>}</AnimatePresence>
  </Reorder.Item>;
}

