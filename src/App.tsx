import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, MotionConfig, useReducedMotion } from 'motion/react';
import { Activity, ArrowDownToLine, CalendarDays, CalendarRange, CheckCircle2, Command, Image, LockKeyhole, BookOpen, NotebookPen, Minus, PanelRight, Plus, Search, Settings as SettingsIcon, Square, X, type LucideIcon } from 'lucide-react';
import { getCurrentWindow } from '@tauri-apps/api/window';
import { Capacitor } from '@capacitor/core';
import { emitTo, listen } from '@tauri-apps/api/event';
import { desktop, syncNotifications, unlock } from './platform';
import { dateOf, id, key, offset, parseEntry, pretty, qualifies, revise, setItem, streaks, tasksOn, weekOf, type Task } from './model';
import { StoreProvider, useAction, useJournal } from './state';
import { Action, IconAction, Mark, Modal, pageMotion, spring, swatches } from './ui';
import { Onboarding } from './onboarding';
import { Planner, ranges, type Range } from './planner';
import { Focus, Review, TaskEditor } from './dialogs';
import { FullscreenButton } from './view-controls';
import { DailyQuote, MonthTally } from './diary-details';
import { ArtworkPanel } from './artwork';
import { QuickPopup } from './windows';
import { useReactive } from './reactive';
import { usePageEntrance } from './entrance';

const JournalPage = lazy(() => import('./journal-views').then(module => ({ default: module.JournalPage })));
const TaskProgress = lazy(() => import('./journal-views').then(module => ({ default: module.TaskProgress })));
const Progress = lazy(() => import('./progress'));
const NotesLibrary = lazy(() => import('./notes-library'));
const Insights = lazy(() => import('./insights'));
const Settings = lazy(() => import('./settings'));
const Playground = import.meta.env.DEV ? lazy(() => import('./playground')) : null;

type Screen = 'today' | 'progress' | 'journal' | 'notes' | 'insights' | 'settings';
type Overlay = { kind: 'task-progress'; task: Task; date: string } | { kind: 'task'; task: Task; date: string; existing: boolean } | { kind: 'review'; date: string } |
  { kind: 'focus'; task: Task } | { kind: 'palette' } | { kind: 'install' };
type InstallPrompt = Event & { prompt: () => Promise<unknown>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> };
const navigation: { id: Screen; name: string; Icon: LucideIcon }[] = [
  { id: 'today', name: 'Today', Icon: CalendarDays }, { id: 'progress', name: 'Progress', Icon: Image },
  { id: 'journal', name: 'Journal', Icon: BookOpen },
  { id: 'notes', name: 'Notes', Icon: NotebookPen },
  { id: 'insights', name: 'Insights', Icon: Activity }, { id: 'settings', name: 'Settings', Icon: SettingsIcon },
];
const currentScreen = () => {
  const hash = location.hash.slice(1);
  return navigation.find(item => item.id === hash)?.id ?? 'today';
};
const standalone = () => desktop() || Capacitor.isNativePlatform() || matchMedia('(display-mode: standalone)').matches;

export default function App() {
  if (desktop() && getCurrentWindow().label === 'quick-add') return <QuickPopup />;
  if (Playground && location.pathname === '/playground') return <MotionConfig reducedMotion="user"><Suspense><Playground /></Suspense></MotionConfig>;
  return <MotionConfig reducedMotion="user">
    <StoreProvider loading={<div className="boot-status" role="status"><Mark size={28} /> Opening Daybook…</div>}><Journal /></StoreProvider>
  </MotionConfig>;
}

function Journal() {
  const { data, today, change, attach, toasts, dismissToast, celebrate, notice } = useJournal(), run = useAction();
  const [photoDate, setPhotoDate] = useState<string>();
  const upload = useRef<HTMLInputElement>(null);
  const [screen, setScreen] = useState<Screen>(currentScreen), [range, setRange] = useState<Range>('Today'), [chosen, setChosen] = useState<string>();
  const [overlay, setOverlay] = useState<Overlay>(), [installPrompt, setInstallPrompt] = useState<InstallPrompt>(), [installed, setInstalled] = useState(standalone);
  const [locked, setLocked] = useState(data.settings.lock), [authenticating, setAuthenticating] = useState(false);
  const pageEntrance = usePageEntrance(data.settings.onboarded ? screen : 'onboarding');
  const date = chosen ?? (range === 'Tomorrow' ? offset(today, 1) : today);
  const go = useCallback((next: Screen) => {
    if (next !== 'progress') setPhotoDate(undefined);
    setScreen(next);
    if (currentScreen() !== next) location.hash = next;
    window.scrollTo({ top: 0, behavior: 'instant' });
  }, []);
  const pickRange = useCallback((value: Range) => { setRange(value); setChosen(undefined); }, []);
  const pickDate = (value: string) => {
    setChosen(value === today ? undefined : value);
    setRange(value === offset(today, 1) ? 'Tomorrow' : 'Today');
  };
  const newTask = useCallback((date: string) => setOverlay({ kind: 'task', date, existing: false, task: { id: id(), start: date, title: '', priority: false, remind: false } }), []);
  const tryUnlock = async () => {
    setAuthenticating(true);
    try { if (await unlock()) setLocked(false); }
    finally { setAuthenticating(false); }
  };
  useEffect(() => {
    const onHash = () => setScreen(currentScreen());
    const onPrompt = (event: Event) => { event.preventDefault(); setInstallPrompt(event as InstallPrompt); };
    const onInstall = () => { setInstalled(true); setInstallPrompt(undefined); };
    window.addEventListener('hashchange', onHash);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstall);
    return () => { window.removeEventListener('hashchange', onHash); window.removeEventListener('beforeinstallprompt', onPrompt); window.removeEventListener('appinstalled', onInstall); };
  }, []);
  useEffect(() => {
    const style = (system?: boolean) => {
      const useDark = data.settings.theme === 'dark' || data.settings.theme === 'system' && system;
      document.documentElement.dataset.theme = useDark ? 'dark' : 'light';
      document.documentElement.dataset.palette = data.settings.palette === 'ink' || data.settings.palette === 'clay' ? data.settings.palette : 'studio';
      document.querySelector('meta[name=theme-color]')?.setAttribute('content', useDark ? '#191a18' : '#f7f7f2');
    };
    const media = matchMedia('(prefers-color-scheme: dark)');
    const listener = () => style(media.matches);
    listener();
    media.addEventListener('change', listener);
    return () => media.removeEventListener('change', listener);
  }, [data.settings.theme, data.settings.palette]);
  useEffect(() => {
    if (!data.settings.onboarded) return;
    const refresh = () => { void syncNotifications(data, today).catch(() => {}); };
    refresh();
    const timer = window.setInterval(refresh, 24000);
    return () => clearInterval(timer);
  }, [data, today]);
  useEffect(() => {
    if (!data.settings.lock) { setLocked(false); return; }
    const redact = () => { if (document.hidden && !authenticating) { setOverlay(undefined); setLocked(true); } };
    document.addEventListener('visibilitychange', redact);
    return () => document.removeEventListener('visibilitychange', redact);
  }, [data.settings.lock, authenticating]);
  useEffect(() => {
    if (!data.settings.onboarded || locked) return;
    const keyboard = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const editing = ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName) || target.isContentEditable;
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'n') { event.preventDefault(); newTask(range === 'Later' ? offset(today, 2) : date); }
      else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') { event.preventDefault(); setOverlay({ kind: 'palette' }); }
      else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'p') { event.preventDefault(); upload.current?.click(); }
      else if ((event.ctrlKey || event.metaKey) && event.code === 'Backslash') { event.preventDefault(); run(change(current => ({ ...current, settings: { ...current.settings, artwork: current.settings.artwork === false } }))); }
      else if (!event.ctrlKey && !event.metaKey && !event.altKey && !editing && !overlay && event.key.toLowerCase() === 't') { pickRange('Today'); go('today'); }
      else if (!event.altKey && !editing && !overlay && /^[123]$/.test(event.key)) {
        pickRange(ranges[Number(event.key) - 1]); go('today');
      } else if (!event.ctrlKey && !event.metaKey && !event.altKey && !editing && !overlay && screen === 'today' && range !== 'Later' && ['ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault(); pickDate(offset(date, event.key === 'ArrowLeft' ? -1 : 1));
      } else if (!editing && !overlay && screen === 'today' && event.code === 'Space' && (!target.closest('button,a') || target.closest('.task-copy'))) {
        const selected = target.closest('.task-row')?.querySelector<HTMLElement>('[role=checkbox]') ?? document.querySelector<HTMLElement>('.agenda [role=checkbox]');
        if (selected) { event.preventDefault(); selected.click(); selected.focus(); }
      }
    };
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  }, [change, data.settings.onboarded, date, go, locked, newTask, overlay, pickRange, range, screen, today]);
  useEffect(() => {
    if (!desktop()) return;
    let ended = false;
    let unlisten: (() => void)[] = [];
    void Promise.all([
      listen('open-today', () => { pickRange('Today'); go('today'); }),
      listen<string>('quick-submit', async ({ payload }) => {
        if (!data.settings.onboarded || locked) {
          await emitTo('quick-add', 'quick-saved', 'Open and unlock Daybook to add a task.');
          return;
        }
        try {
          const task = parseEntry(payload, today, today);
          if (!task.title) throw new Error('Enter a task name.');
          await change(current => ({ ...current, tasks: [...current.tasks, { ...task, id: id(), priority: false, remind: false }] }));
          await emitTo('quick-add', 'quick-saved', '');
        } catch (error) { await emitTo('quick-add', 'quick-saved', error instanceof Error ? error.message : 'Could not save task.'); }
      }),
      listen<[string, number[]]>('photo-drop', ({ payload: [name, bytes] }) => {
        if (!locked && data.settings.onboarded) run(attach(today, new File([Uint8Array.from(bytes).buffer], name)).then(() => notice('Photo saved.')));
      }),
    ]).then(stop => { if (ended) stop.forEach(remove => remove()); else unlisten = stop; }).catch(() => {});
    return () => { ended = true; unlisten.forEach(remove => remove()); };
  }, [data.settings.onboarded, locked, today, change, notice, go, pickRange, attach]);

  const install = async () => {
    if (!installPrompt) { setOverlay({ kind: 'install' }); return; }
    await installPrompt.prompt();
    if ((await installPrompt.userChoice).outcome === 'accepted') setInstalled(true);
    setInstallPrompt(undefined);
  };
  const close = () => setOverlay(undefined);
  const draftDate = range === 'Later' ? offset(today, 2) : date;
  const art = data.settings.artwork !== false;
  const [wide, setWide] = useState(() => matchMedia('(min-width:1100px)').matches);
  useEffect(() => {
    const query = matchMedia('(min-width:1100px)');
    const update = () => setWide(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  const showArt = art && wide && screen !== 'notes';
  const journalDate = screen === 'today' && range !== 'Later' ? date : today;
  const added = (day: string) => notice('Added to ' + dateOf(day).toLocaleDateString('en-GB', { weekday: 'short' }) + ', ' + dateOf(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }),
    () => { pickDate(day); go('today'); }, 'View');
  const editTask = (task: Task, date: string, existing: boolean) => setOverlay({ kind: 'task', task, date, existing });
  const saveTask = async (item: Task) => {
    if (overlay?.kind !== 'task') return;
    await change(current => overlay.existing ? revise(current, { ...item, progressPhotos: current.tasks.find(task => task.id === item.id)?.progressPhotos, progressNotes: current.tasks.find(task => task.id === item.id)?.progressNotes }, overlay.date) : { ...current, tasks: [...current.tasks, item] });
    close();
    if (overlay.existing) notice('Task updated.'); else added(item.start);
  };
  const messages = <div className="toast-stack" aria-live="polite"><AnimatePresence>{toasts.map(item => <motion.div layout key={item.id} className="toast" role="status"
      initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: 26 }} transition={spring}
      drag="x" dragConstraints={{ left: 0, right: 0 }} onDragEnd={(_, info) => { if (Math.abs(info.offset.x) > 55) dismissToast(item.id); }}>
      <span>{item.message}</span>{item.action && <button type="button" onClick={() => { item.action?.(); dismissToast(item.id); }}>{item.label}</button>}
      <button type="button" className="toast-close" aria-label="Dismiss message" onClick={() => dismissToast(item.id)}><X size={15} /></button>
    </motion.div>)}</AnimatePresence></div>;
  return <>
    {desktop() && <TitleBar artwork={art} toggle={() => run(change(current => ({ ...current, settings: { ...current.settings, artwork: !art } })))} />}
    {!data.settings.onboarded ? <Onboarding /> : locked ? <div className="locked"><Mark size={75} animated /><h1>Daybook is locked.</h1><Action variant="primary" icon={LockKeyhole} disabled={authenticating} onClick={() => run(tryUnlock())}>Unlock Daybook</Action></div> :
      <div data-doodles={data.settings.doodles !== false} className={'app-shell ' + (desktop() ? 'is-desktop-app ' : '') + (showArt ? 'with-art' : '')}>
        <input ref={upload} type="file" hidden accept="image/*" aria-label="Add today’s photo" onChange={event => {
          const file = event.currentTarget.files?.[0]; event.currentTarget.value = '';
          if (file) run(attach(today, file).then(() => notice('Photo saved.')));
        }} />
        <aside className="sidebar">
          <button className="brand" type="button" onClick={() => { pickRange('Today'); go('today'); }}><Mark /><span>Daybook</span></button>
          <Action icon={Plus} variant="primary" className="sidebar-add" onClick={() => newTask(draftDate)}>New task <kbd>Ctrl N</kbd></Action>
          <nav aria-label="Desktop navigation">{navigation.flatMap(({ id, name, Icon }) => [
            <NavItem key={id} Icon={Icon} name={name} active={screen === id && (id !== 'today' || (range !== 'Later' && date === today))} onClick={() => { if (id === 'today') pickRange('Today'); go(id); }} />,
            ...(id === 'today' ? [<NavItem key="upcoming" Icon={CalendarRange} name="Upcoming" active={screen === 'today' && range === 'Later'} onClick={() => { pickRange('Later'); go('today'); }} />] : []),
          ])}</nav>
          <RailCalendar showStreak={screen !== 'today' || (range !== 'Later' && date <= today)} date={date} select={value => { pickDate(value); go('today'); }} />
          <div className="sidebar-bottom">{!desktop() && <FullscreenButton />}
            <Action icon={Search} variant="quiet" onClick={() => setOverlay({ kind: 'palette' })}>Command palette <kbd>Ctrl K</kbd></Action>
            {!desktop() && !installed && <Action icon={ArrowDownToLine} variant="quiet" onClick={() => run(install())}>Install app</Action>}
            <button type="button" className="sidebar-profile" onClick={() => go('settings')}><span className="avatar">{data.settings.name.charAt(0).toLocaleUpperCase() || 'D'}</span><span><strong>{data.settings.name || 'My journal'}</strong><small>Stored on this device</small></span></button>
          </div>
        </aside>
        <main ref={pageEntrance} className={'main-area ' + (screen === 'today' ? 'today-area' : '')}>
          <div className="mobile-brand"><button type="button" className="brand" onClick={() => { pickRange('Today'); go('today'); }}><Mark size={26} /><span>Daybook</span></button>{!desktop() && <FullscreenButton />}<IconAction icon={Search} label="Open command palette" onClick={() => setOverlay({ kind: 'palette' })} /></div>
          {!desktop() && <IconAction className="art-toggle" icon={PanelRight} label="Toggle artwork panel" onClick={() => run(change(current => ({ ...current, settings: { ...current.settings, artwork: !art } })))} />}
          {screen !== 'today' && messages}
          <div key={screen} className="screen-content"><Suspense fallback={<div className="page-skeleton" />}>
              {screen === 'today' && <motion.div key="today" {...pageMotion}><Planner taskProgress={(task, date) => setOverlay({ kind: 'task-progress', task, date })} openJournal={() => go('journal')} messages={messages} added={added} range={range} setRange={pickRange} date={date} setDate={pickDate} edit={editTask} focus={task => setOverlay({ kind: 'focus', task })} review={date => setOverlay({ kind: 'review', date })} progress={() => { setPhotoDate(date); go('progress'); }} /></motion.div>}
              {screen === 'notes' && <NotesLibrary key="notes" />}
              {screen === 'journal' && <motion.div key="journal" {...pageMotion}><JournalPage initialDate={date} /></motion.div>}
              {screen === 'progress' && <Progress key="progress" initialPhoto={photoDate} taskProgress={task => setOverlay({ kind: 'task-progress', task, date: today })} />}
              {screen === 'insights' && <Insights key="insights" />}
              {screen === 'settings' && <Settings key="settings" install={() => run(install())} installed={installed} />}
          </Suspense></div>
          {!showArt && screen !== 'notes' && <DailyQuote date={journalDate} />}
        </main>
        {showArt && <ArtworkPanel mood={screen === 'journal' ? 'settings' : screen} date={journalDate} />}
        <nav className="mobile-nav" aria-label="Mobile navigation">
          {navigation.map(({ id, name, Icon }, index) => <div className="mobile-nav-slot" key={id} style={{ gridColumn: index + 1 }}>
            <NavItem mobile Icon={Icon} name={name} active={screen === id && (id !== 'today' || (date === today && range !== 'Later'))} onClick={() => { if (id === 'today') pickRange('Today'); go(id); }} /></div>)}

        </nav>
      </div>}
    {(!data.settings.onboarded || locked) && messages}
    {!locked && overlay?.kind === 'task' && <TaskEditor key={overlay.task.id} task={overlay.task} existing={overlay.existing} onClose={close} save={saveTask} remove={async () => {
      const { date, task } = overlay;
      if (!task.repeat) {
        await change(current => ({ ...current, tasks: current.tasks.filter(item => item.id !== task.id),
          days: Object.fromEntries(Object.entries(current.days).map(([day, entry]) => {
            if (!(task.id in entry.items)) return [day, entry];
            const items = { ...entry.items }; delete items[task.id]; return [day, { ...entry, items }];
          })) }));
        close(); notice('Task deleted.'); return;
      }
      await change(current => setItem(current, date, task.id, { hidden: true }));
      close(); notice('Task deleted.', () => run(change(current => setItem(current, date, task.id, { hidden: false }))));
    }} />}
    {!locked && overlay?.kind === 'task-progress' && <Suspense fallback={null}><TaskProgress task={overlay.task} initialDate={overlay.date} onClose={close} /></Suspense>}
    {!locked && overlay?.kind === 'review' && <Review date={overlay.date} onClose={close} />}
    {!locked && overlay?.kind === 'focus' && <Focus task={overlay.task} onClose={close} />}
    {!locked && overlay?.kind === 'palette' && <Palette date={date} go={next => { go(next); close(); }} newTask={() => newTask(draftDate)} review={() => setOverlay({ kind: 'review', date })} edit={task => editTask(task, date, true)} close={close} />}
    {!locked && overlay?.kind === 'install' && <Modal title="Install Daybook" onClose={close}><p className="muted">On Android, open Daybook in Chrome. In Chrome’s menu, choose <strong>Install app</strong> or <strong>Add to Home screen</strong>. Open the icon once while online so the journal can start offline.</p><Action variant="primary" onClick={close}>Done</Action></Modal>}

    <AnimatePresence>{Boolean(celebrate) && !locked && <motion.div className="milestone" initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
      <InkBurst />
      <Mark size={42} /><h2>{celebrate} days in a row</h2>
    </motion.div>}</AnimatePresence>
  </>;
}
function NavItem({ name, Icon, active, mobile, onClick }: { name: string; Icon: LucideIcon; active: boolean; mobile?: boolean; onClick: () => void }) {
  const reactive = useReactive(mobile ? 0 : 4);
  const reduced = useReducedMotion();
  return <motion.button type="button" className="reactive-nav" aria-current={active ? 'page' : undefined} onClick={onClick} {...reactive.events}
    whileTap={reduced ? undefined : { scale: .97 }} style={reactive.points} transition={spring}>
    <Icon size={mobile ? 18 : 17} /><span>{name}</span>
    {active && <motion.i layoutId={mobile ? 'mobile-underline' : 'rail-underline'} className="nav-line" transition={spring} />}
  </motion.button>;
}
function InkBurst() {
  const reduced = useReducedMotion();
  return reduced ? null : <>{Array.from({ length: 8 }, (_, index) => <motion.i key={index} initial={{ x: 0, y: 0, opacity: .48 }}
    animate={{ x: Math.cos(index * .785) * 67, y: Math.sin(index * .785) * 43, opacity: 0 }} transition={{ duration: .27 }} />)}</>;
}
function Palette({ date, go, newTask, review, edit, close }: {
  date: string; go: (screen: Screen) => void; newTask: () => void; review: () => void; edit: (task: Task) => void; close: () => void;
}) {
  const { data } = useJournal(), [search, setSearch] = useState(''), [selected, setSelected] = useState(0);
  const commands = [
    { title: 'New task', Icon: Plus, action: newTask, key: 'Ctrl N' },
    ...navigation.map(({ id, name, Icon }) => ({ title: 'Open ' + name, Icon, action: () => go(id), key: '' })),
    { title: 'Daily review', Icon: CalendarDays, action: review, key: '' },
    ...tasksOn(data, date).map(task => ({ title: task.title, Icon: CheckCircle2, action: () => edit(task), key: '' })),
  ].filter(item => item.title.toLowerCase().includes(search.trim().toLowerCase()));
  return <Modal title="Command palette" onClose={close} className="palette-dialog">
    <form className="form-stack" onSubmit={event => { event.preventDefault(); commands[selected]?.action(); }}>
      <label className="palette-search"><Search size={19} /><input autoFocus aria-label="Search commands" value={search}
        onChange={event => { setSearch(event.target.value); setSelected(0); }} onKeyDown={event => {
          if (!['ArrowDown', 'ArrowUp'].includes(event.key) || !commands.length) return;
          event.preventDefault();
          const index = (selected + (event.key === 'ArrowDown' ? 1 : -1) + commands.length) % commands.length;
          setSelected(index);
          document.getElementById('palette-result-' + index)?.scrollIntoView({ block: 'nearest' });
        }} placeholder="Search actions and tasks…" /><Command size={17} /></label>
      <motion.div layout className="palette-results">{commands.map(({ title, Icon, action, key }, index) => <Action id={'palette-result-' + index} key={title + index} className="palette-option" variant="quiet" icon={Icon} onClick={action} onPointerEnter={() => setSelected(index)}>
        {selected === index && <motion.i className="palette-highlight" layoutId="palette-selection" transition={spring} />}{title}{key && <kbd>{key}</kbd>}</Action>)}
        {!commands.length && <p className="muted">No matching actions or tasks.</p>}</motion.div>
    </form>
  </Modal>;
}
function RailCalendar({ date, select, showStreak }: { showStreak: boolean; date: string; select: (value: string) => void }) {
  const { data, today } = useJournal();
  const [month, setMonth] = useState(date.slice(0, 7) + '-01');
  useEffect(() => { setMonth(date.slice(0, 7) + '-01'); }, [date]);
  const base = dateOf(month), start = weekOf(month, data.settings.weekStart);
  const shift = (amount: number) => setMonth(key(new Date(base.getFullYear(), base.getMonth() + amount, 1)));
  const streak = streaks(data, today).current;
  return <div className="rail-calendar">
    <div className="rail-month"><button type="button" aria-label="Previous sidebar month" onClick={() => shift(-1)}>‹</button><span>{pretty(month, { month: 'long', year: 'numeric' })}</span><button type="button" aria-label="Next sidebar month" onClick={() => shift(1)}>›</button></div>
    <div className="rail-grid">{Array.from({ length: 7 }, (_, i) => <span key={'head' + i}>{pretty(offset(start, i), { weekday: 'narrow' })}</span>)}
      {Array.from({ length: 42 }, (_, i) => {
        const day = offset(start, i);
        return <button type="button" key={day} data-current={day === today} data-selected={day === date} className={day.slice(0, 7) !== month.slice(0, 7) ? 'outside' : ''} aria-label={pretty(day, { dateStyle: 'full' })} onClick={() => select(day)}>{Number(day.slice(-2))}</button>;
      })}</div>
    {showStreak && <div className="rail-streak"><span>Streak</span><strong>{streak} {streak === 1 ? 'day' : 'days'}</strong><MonthTally /></div>}
  </div>;
}
function TitleBar({ artwork, toggle }: { artwork: boolean; toggle: () => void }) {
  const window = getCurrentWindow();
  return <header className="titlebar" data-tauri-drag-region onDoubleClick={event => { if (event.target === event.currentTarget) void window.toggleMaximize(); }}>
    <span><Mark size={18} />Daybook</span>
    <div><FullscreenButton /><IconAction icon={PanelRight} label="Toggle artwork panel" aria-pressed={artwork} onClick={toggle} /><IconAction icon={Minus} label="Minimize window" onClick={() => { void window.minimize(); }} />
      <IconAction icon={Square} label="Maximize or restore window" onClick={() => { void window.toggleMaximize(); }} />
      <IconAction icon={X} label="Close to tray" onClick={() => { void window.hide(); }} /></div>
  </header>;
}

