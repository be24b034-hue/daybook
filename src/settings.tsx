import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { Bell, Bookmark, CalendarDays, Check, ChevronRight, Download, Fingerprint, FolderOpen, ImagePlus, Laptop2, MonitorDown, Moon, PanelTop, Plus, Sun, Trash2, Upload, UserRound, type LucideIcon } from 'lucide-react';
import { desktop, enrollLock, requestReminders, unlock } from './platform';
import { exportBackup } from './data';
import { done, id, sample, streaks, tasksOn, validTime, type Category, type Settings as Preferences } from './model';
import { useAction, useJournal } from './state';
import { Action, Card, Empty, Flame, Header, Modal, NumberUp, Ring, Toggle, categoryColors, pageMotion, spring, swatches } from './ui';
import { quotes } from './quotes';
import { restoreArtwork, selectArtwork } from './artwork';

type Sheet = 'profile' | 'streak' | 'reminders' | 'categories' | 'quotes' | 'clear' | 'import';
const appearance = [{ id: 'dark', name: 'Dark', Icon: Moon }, { id: 'light', name: 'Light', Icon: Sun }, { id: 'system', name: 'System', Icon: Laptop2 }] as const;

export default function Settings({ install, installed }: { install: () => void; installed: boolean }) {
  const { data, change, today, clear, restore, notice } = useJournal(), run = useAction();
  const [sheet, setSheet] = useState<Sheet>(), [startup, setStartup] = useState(false), [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const artworkInput = useRef<HTMLInputElement>(null);
  const { settings } = data;
  const streak = streaks(data, today).current;
  const completed = Object.keys(data.days).reduce((sum, date) => sum + tasksOn(data, date).filter(task => done(data, date, task.id)).length, 0);
  useEffect(() => { if (desktop()) void import('@tauri-apps/plugin-autostart').then(plugin => plugin.isEnabled()).then(setStartup).catch(() => {}); }, []);
  const save = (patch: Partial<Preferences>) => change(current => ({ ...current, settings: { ...current.settings, ...patch } }));
  const apply = (patch: Partial<Preferences>) => run(save(patch).then(() => setSheet(undefined)));
  const toggleLock = async (enabled: boolean) => {
    if (enabled) await enrollLock();
    else if (!await unlock()) return;
    await save({ lock: enabled });
  };
  const toggleStartup = async (enabled: boolean) => {
    const plugin = await import('@tauri-apps/plugin-autostart');
    await (enabled ? plugin.enable() : plugin.disable());
    setStartup(enabled);
  };
  const exportData = async () => {
    setBusy(true);
    try { await exportBackup(data); }
    finally { setBusy(false); }
  };
  const importData = async (file: File) => {
    setBusy(true);
    try { await restore(file); notice('Backup restored.'); }
    finally { setBusy(false); }
  };
  return <motion.div {...pageMotion} className="screen settings-screen">
    <Header title="Settings" kicker="YOUR DAYBOOK" subtitle="Make the journal work the way you do." />
    <Card className="profile-card">
      <div className="profile-copy"><h2>{settings.name || 'Your Daybook'}</h2><span className="muted">Daily goal · {settings.goal} tasks</span></div>
      <div className="profile-metrics"><div><strong><NumberUp value={streak} /></strong><span>Day streak</span></div><div><strong><NumberUp value={completed} /></strong><span>Tasks done</span></div></div>
      <Action icon={UserRound} onClick={() => setSheet('profile')}>Edit profile</Action>
    </Card>
    <div className="settings-grid">
      <Card className="settings-card appearance-card">
        <h2>Appearance</h2>
        <div className="palette-control" aria-label="Color palette">
          {(['studio', 'ink', 'clay'] as const).map((palette) => <button key={palette} type="button" data-color={palette}
            aria-pressed={(settings.palette === 'ink' || settings.palette === 'clay' ? settings.palette : 'studio') === palette} onClick={() => run(save({ palette }))}>
            <span aria-hidden="true" />{{ studio: 'Studio', ink: 'Ink', clay: 'Clay' }[palette]}
          </button>)}
        </div>
        <div className="theme-radios" aria-label="Theme">{appearance.map(({ id, name }) => <label key={id}><input type="radio" name="theme" checked={id === settings.theme} onChange={() => run(save({ theme: id }))} />{name}</label>)}</div>
        <Toggle title="Background doodles" icon={ImagePlus} checked={settings.doodles !== false} onChange={doodles => run(save({ doodles }))} />
        <Toggle title="Artwork panel" icon={PanelTop} checked={settings.artwork !== false} onChange={value => run(save({ artwork: value }))} />
        <SettingRow icon={ImagePlus} title="Choose my own images" detail="" color="" onClick={() => artworkInput.current?.click()} />
        <input ref={element => { artworkInput.current = element; element?.setAttribute('webkitdirectory', ''); }} multiple hidden type="file" aria-label="Choose artwork folder" onChange={event => {
          const files = event.currentTarget.files;
          if (files?.length) run(selectArtwork(files).then(count => notice(count + ' artwork files added.')));
        }} />
        <Action variant="quiet" onClick={() => run(restoreArtwork().then(() => notice('Bundled artwork restored.')))}>Restore bundled artwork</Action>
      </Card>
      <Card className="settings-card rules-card">
        <h2>Journal rules</h2>
        <SettingRow icon={CalendarDays} title="Streak rules" detail={settings.threshold + '% completion'} color="orange" onClick={() => setSheet('streak')} />
        <SettingRow icon={Bell} title="Reminders" detail="Plan, reflect, and add a photo" color="violet" onClick={() => setSheet('reminders')} />
        <SettingRow icon={FolderOpen} title="Categories" detail={data.categories.length + ' categories'} color="green" onClick={() => setSheet('categories')} />
        <SettingRow icon={Bookmark} title="Favourite quotes" detail={data.favourites.length + ' saved'} color="peach" onClick={() => setSheet('quotes')} />
        <div className="week-start"><span>Week starts on</span><div className="segments">{[[1, 'Monday'], [0, 'Sunday']].map(([index, name]) => <button key={name} type="button" aria-pressed={settings.weekStart === index} onClick={() => run(save({ weekStart: Number(index) }))}>
          {settings.weekStart === index && <motion.span className="segment-indicator" layoutId="week-start" transition={spring} />}<span>{name}</span></button>)}</div></div>
      </Card>
      <Card className="settings-card device-card">
        <h2>Device and backup</h2>
        <Toggle title="Device lock" detail="Use this device’s authentication" icon={Fingerprint} checked={settings.lock} onChange={value => run(toggleLock(value))} />
        <Toggle title="Task sounds" icon={Bell} checked={Boolean(settings.sound)} onChange={value => run(save({ sound: value }))} />
        {desktop() ? <Toggle title="Launch on startup" detail="Start in the Windows tray" icon={PanelTop} checked={startup} onChange={value => run(toggleStartup(value))} /> :
          <SettingRow icon={MonitorDown} title={installed ? 'App installed' : 'Install app'} detail={installed ? 'Ready to open from your home screen' : 'Add Daybook to your home screen'} disabled={installed} color="orange" onClick={install} />}
        <SettingRow icon={Download} title="Export backup" detail="Tasks and photos in one ZIP" disabled={busy} color="green" onClick={() => run(exportData())} />
        <SettingRow icon={Upload} title="Import backup" detail="Restore a Daybook ZIP" disabled={busy} color="violet" onClick={() => setSheet('import')} />
        <input ref={input} type="file" hidden accept=".zip,application/zip" aria-label="Choose backup ZIP" onChange={event => {
          const file = event.target.files?.[0]; event.target.value = ''; if (file) run(importData(file));
        }} />
      </Card>
      <Card className="settings-card sample-card">
        <h2>Journal data</h2>
        <SettingRow icon={Plus} title="Load sample data" detail={data.tasks.some(task => task.id.startsWith('sample-')) ? 'Sample data already loaded' : 'Explore with a few example tasks'} color="orange"
          onClick={() => run(change(current => sample(current, today)).then(() => notice('Sample tasks are ready.')))} />
        <div className="danger-card"><div><strong>Clear all data</strong><p>Delete tasks, photos, notes, and history from this device.</p></div>
          <Action icon={Trash2} variant="danger" onClick={() => setSheet('clear')}>Clear data</Action></div>
      </Card>
    </div>

    {sheet === 'profile' && <Modal title="Your profile" onClose={() => setSheet(undefined)}><Profile settings={settings} save={apply} /></Modal>}
    {sheet === 'streak' && <Modal title="Streak rules" onClose={() => setSheet(undefined)}><StreakRules save={apply} /></Modal>}
    {sheet === 'reminders' && <Modal title="Reminders" onClose={() => setSheet(undefined)}><Reminders settings={settings} save={apply} /></Modal>}
    {sheet === 'categories' && <Modal title="Categories" onClose={() => setSheet(undefined)}><Categories /></Modal>}
    {sheet === 'quotes' && <Modal title="Favourite quotes" onClose={() => setSheet(undefined)}>
      {data.favourites.length ? <div className="saved-quotes">{data.favourites.flatMap(index => {
        const quote = quotes[index];
        return quote ? [<Card className="quote-card" key={index}><blockquote>“{quote.text}”</blockquote><cite>{quote.author} · {quote.work}{'translator' in quote ? ' · ' + quote.translator : ''}</cite>
          <div className="dialog-actions">{quote.source && <a href={quote.source} target="_blank" rel="noreferrer">Source</a>}<Action variant="quiet" onClick={() => run(change(current => ({
            ...current, favourites: current.favourites.filter(item => item !== index),
          })))}>Remove</Action></div></Card>] : [];
      })}</div> : <Empty title="Words worth keeping." text="Save a daily quote to find it here again." />}
    </Modal>}
    {sheet === 'clear' && <Modal title="Clear the journal?" onClose={() => setSheet(undefined)}><p className="muted">All tasks, photos, reviews, favourite quotes, and focus history on this device will be deleted.</p>
      <div className="dialog-actions"><Action onClick={() => setSheet(undefined)}>Cancel</Action><Action variant="danger" icon={Trash2} onClick={() => run(clear().then(() => { setSheet(undefined); notice('Journal cleared.'); }))}>Clear all</Action></div>
    </Modal>}
    {sheet === 'import' && <Modal title="Restore a backup?" onClose={() => setSheet(undefined)}><p className="muted">A valid Daybook backup will replace the journal on this device.</p>
      <div className="dialog-actions"><Action onClick={() => setSheet(undefined)}>Cancel</Action><Action variant="primary" icon={Upload} onClick={() => { setSheet(undefined); input.current?.click(); }}>Choose ZIP</Action></div>
    </Modal>}
  </motion.div>;
}
function SettingRow({ icon: Icon, title, detail, color, disabled, onClick }: { icon: LucideIcon; title: string; detail: string; color: string; disabled?: boolean; onClick: () => void }) {
  return <button type="button" className="setting-row" disabled={disabled} onClick={onClick}>
    <span className={'tile-icon ' + color}><Icon size={17} /></span><span><strong>{title}</strong><small>{detail}</small></span><ChevronRight size={16} />
  </button>;
}
function Profile({ settings, save }: { settings: Preferences; save: (value: Partial<Preferences>) => void }) {
  const [name, setName] = useState(settings.name), [goal, setGoal] = useState(settings.goal);
  return <form className="form-stack" onSubmit={event => { event.preventDefault(); if (goal > 0 && goal <= 99) save({ name: name.trim(), goal }); }}>
    <label className="field"><span>Your name</span><input autoFocus value={name} onChange={event => setName(event.target.value)} maxLength={32} /></label>
    <label className="field"><span>Daily task goal</span><input type="number" min={1} max={99} value={goal || ''} onChange={event => setGoal(Number(event.target.value))} /></label>
    <Action type="submit" variant="primary" icon={Check}>Save profile</Action>
  </form>;
}
function StreakRules({ save }: { save: (preferences: Partial<Preferences>) => void }) {
  const { data, today } = useJournal();
  const [threshold, setThreshold] = useState(data.settings.threshold);
  const [photoRequired, setPhoto] = useState(data.settings.photoRequired);
  const [freeze, setFreeze] = useState(data.settings.freeze);
  const preview = streaks({ ...data, settings: { ...data.settings, threshold, photoRequired, freeze } }, today).current;
  return <div className="form-stack streak-rules">
    <div className="threshold"><Ring value={threshold} size={124}><strong><NumberUp value={threshold} />%</strong></Ring>
      <label><strong>Completion required</strong><span>Choose how many of the day’s tasks need to be done.</span><input type="range" aria-label="Completion threshold" min={1} max={100} value={threshold} onChange={event => setThreshold(Number(event.target.value))}
        style={{ '--value': threshold + '%' } as React.CSSProperties} /><small><span>1%</span><span>100%</span></small></label></div>
    <Toggle title="Daily photo required" detail="Include the day’s progress photo in your streak." checked={photoRequired} onChange={setPhoto} />
    <Toggle title="Weekly streak freeze" detail="Automatically cover one missed day per calendar week." checked={freeze} onChange={setFreeze} />
    <div className="rule-preview"><div className="diary-tally" aria-hidden="true"><span><i /></span><span><i /></span><span><i /></span></div><p>With these rules, your streak is <strong>{preview} {preview === 1 ? 'day' : 'days'}</strong>.</p></div>
    <Action variant="primary" icon={Check} onClick={() => save({ threshold, photoRequired, freeze })}>Save streak rules</Action>
  </div>;
}
function Reminders({ settings, save }: { settings: Preferences; save: (value: Partial<Preferences>) => void }) {
  const run = useAction(), [morning, setMorning] = useState(settings.morning), [evening, setEvening] = useState(settings.evening), [photoReminder, setPhoto] = useState(settings.photoReminder);
  const commit = async () => {
    if ([morning, evening, photoReminder].some(Boolean) && !await requestReminders()) throw new Error('Allow notifications for Daybook and try again.');
    save({ morning, evening, photoReminder });
  };
  return <div className="form-stack"><p className="muted">Leave a time blank to turn its reminder off. {desktop() ? 'Reminders run while Daybook is in the Windows tray.' : 'On Android, keep Daybook running for local reminders.'}</p>
    {([[Sun, 'Plan your day', morning, setMorning], [Moon, 'Close your day', evening, setEvening], [CalendarDays, 'Daily photo', photoReminder, setPhoto]] as const).map(([Icon, label, value, change]) =>
      <label key={label} className="time-field"><span className="tile-icon"><Icon size={17} /></span><span>{label}</span><input type="time" value={value} onChange={event => change(event.target.value)} /></label>)}
    <Action variant="primary" icon={Check} disabled={[morning, evening, photoReminder].some(time => time && !validTime(time))} onClick={() => run(commit())}>Save reminders</Action>
  </div>;
}
function Categories() {
  const { data, change } = useJournal(), run = useAction();
  const empty = { id: '', name: '', color: 0 };
  const [draft, setDraft] = useState<Category>(empty);
  const duplicate = data.categories.some(cat => cat.id !== draft.id && cat.name.toLowerCase() === draft.name.trim().toLowerCase());
  const commit = () => {
    const next = { ...draft, name: draft.name.trim(), id: draft.id || id() };
    run(change(current => ({ ...current, categories: draft.id ? current.categories.map(cat => cat.id === draft.id ? next : cat) : [...current.categories, next] })).then(() => setDraft(empty)));
  };
  return <div className="form-stack">
    <div className="category-chips">{data.categories.map(cat => <Action key={cat.id} aria-pressed={cat.id === draft.id} onClick={() => setDraft(cat)}><i style={{ background: categoryColors[cat.color] }} />{cat.name}</Action>)}</div>
    <label className="field"><span>{draft.id ? 'Edit category' : 'New category'}</span><input value={draft.name} maxLength={24} onChange={event => setDraft({ ...draft, name: event.target.value })} /></label>
    <div className="accent-options">{categoryColors.map((color, index) => <button key={color} type="button" aria-label={['Violet', 'Mint', 'Apricot', 'Rose'][index]} aria-pressed={draft.color === index}
      style={{ '--swatch': color } as React.CSSProperties} onClick={() => setDraft({ ...draft, color: index })}>{draft.color === index && <Check size={14} />}</button>)}</div>
    {duplicate && <p className="muted">A category with that name already exists.</p>}
    <div className="dialog-actions">
      {draft.id && <><Action onClick={() => setDraft(empty)}>Cancel</Action><Action variant="danger" onClick={() => run(change(current => ({
        ...current, categories: current.categories.filter(cat => cat.id !== draft.id),
        tasks: current.tasks.map(task => task.category === draft.id ? { ...task, category: undefined } : task),
      })).then(() => setDraft(empty)))}>Delete category</Action></>}
      <Action variant="primary" disabled={!draft.name.trim() || duplicate} onClick={commit}>{draft.id ? 'Save category' : 'Add category'}</Action>
    </div>
  </div>;
}

