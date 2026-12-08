export type DayKey = string;
export type Repeat = { kind: 'daily' | 'weekdays' | 'days' | 'interval' | 'weekly' | 'monthly'; days?: number[]; interval?: number };
export type Task = { progressNotes?: Record<DayKey, string>; photos?: string[]; progressPhotos?: Record<DayKey, string[]>; id: string; title: string; start: DayKey; time?: string; category?: string; priority: boolean; repeat?: Repeat; remind: boolean; series?: string; effective?: DayKey; archived?: DayKey };
export const taskPhotoNames = (task: Task) => [...(task.photos ?? []), ...Object.values(task.progressPhotos ?? {}).flat()];
export const taskSeries = (task: Task) => task.series ?? task.id;
export type Occurrence = { done?: boolean; hidden?: boolean; rank?: number };
export type Sticky = { id: string; title?: string; text: string; paper?: 'cream' | 'mint' | 'rose' | 'stone'; pinned?: boolean; checklist?: boolean };
export type Day = { stickies?: Sticky[]; focusTask?: string; items: Record<string, Occurrence>; photo?: string; note?: string; journal?: string; mood?: number };
export type Category = { id: string; name: string; color: number };
export type Settings = {
  name: string; goal: number; onboarded: boolean; theme: 'system' | 'light' | 'dark'; accent: number;
  threshold: number; photoRequired: boolean; freeze: boolean; weekStart: number; lock: boolean;
  morning: string; evening: string; photoReminder: string;
  artwork?: boolean;
  doodles?: boolean;
  palette?: 'studio' | 'ink' | 'clay';
  sound?: boolean;
};
export const notePageStyles = ['plain', 'ruled', 'grid', 'dots'] as const;
export const notePageColors = ['system', 'ivory', 'sage', 'rose', 'apricot', 'lilac'] as const;
export type NoteImage = { id: string; name: string; width: number };
export const noteFonts = ['Sans', 'Serif', 'Mono'] as const;
export const noteInks = ['Auto', 'Mulberry', 'Forest', 'Sepia'] as const;
export const printInk = { Auto: '#22241d', Mulberry: '#722449', Forest: '#245643', Sepia: '#724523' };
export type NoteDocument = {
  font?: typeof noteFonts[number]; ink?: typeof noteInks[number];
  paper?: typeof notePageStyles[number]; tone?: typeof notePageColors[number]; images?: NoteImage[];
  id: string; title: string; body: string; day: DayKey; pinned?: boolean };
export type Data = { version: 1; documents?: NoteDocument[]; tasks: Task[]; days: Record<DayKey, Day>; categories: Category[]; settings: Settings;
  favourites: number[]; sessions: { id: string; task?: string; date: DayKey; minutes: number }[];
  best: number; milestones: number[];
};
/** Progress groups recurring versions and carried copies by their stable series id. */
export function deleteTrackedProgress(data: Data, series: string, date?: DayKey): Data {
  const linked = new Set(data.tasks.filter(task => taskSeries(task) === series).map(task => task.id));
  const days = { ...data.days };
  for (const [day, entry] of Object.entries(days)) {
    if (date && date !== day) continue;
    const items = { ...entry.items };
    for (const id of linked) {
      if (!date) delete items[id];
      else if (items[id]?.done) items[id] = { ...items[id], done:false };
    }
    days[day] = { ...entry, items, focusTask: !date && entry.focusTask === series ? undefined : entry.focusTask };
  }
  if (!date) return { ...data, days, tasks:data.tasks.filter(task => !linked.has(task.id)),
    sessions:data.sessions.map(session => session.task && linked.has(session.task) ? {...session, task:undefined} : session) };
  return { ...data, days, tasks:data.tasks.map(task => {
    if (!linked.has(task.id)) return task;
    const progressPhotos = {...task.progressPhotos}, progressNotes = {...task.progressNotes};
    delete progressPhotos[date];
    delete progressNotes[date];
    return {...task, photos:task.start === date ? undefined : task.photos, progressPhotos, progressNotes};
  }) };
}
export const attachmentNames = (data: Data) => [
  ...data.tasks.flatMap(taskPhotoNames),
  ...(data.documents ?? []).flatMap(note => (note.images ?? []).map(image => image.id)),
];
export const defaults: Settings = {
  name: '', goal: 3, onboarded: false, theme: 'dark', accent: 0, threshold: 80,
  photoRequired: false, freeze: false, weekStart: 1, lock: false, morning: '', evening: '', photoReminder: '', artwork: true, sound: false,
};
export const fresh = (): Data => ({
  version: 1, tasks: [], days: {}, settings: { ...defaults }, favourites: [], sessions: [], best: 0, milestones: [],
  categories: ['Study', 'Health', 'Work', 'Personal'].map((name, color) => ({ id: name.toLowerCase(), name, color })),
});
export const pad = (n: number) => String(n).padStart(2, '0');
export const key = (date = new Date()) => [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join('-');
export const dateOf = (value: DayKey) => new Date(value + 'T12:00:00');
export const offset = (value: DayKey, days: number) => {
  const date = dateOf(value);
  date.setDate(date.getDate() + days);
  return key(date);
};
export const delta = (a: DayKey, b: DayKey) => (Date.parse(a) - Date.parse(b)) / 86400000;
const dateFormats = new Map<string, Intl.DateTimeFormat>();
export function pretty(value: DayKey, options: Intl.DateTimeFormatOptions) {
  const signature = JSON.stringify(options);
  let format = dateFormats.get(signature);
  if (!format) {
    format = new Intl.DateTimeFormat(undefined, options);
    dateFormats.set(signature, format);
  }
  return format.format(dateOf(value));
}
export const weekOf = (value: DayKey, start: number) => offset(value, -((dateOf(value).getDay() - start + 7) % 7));
export const validDay = (value: string) => /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(+dateOf(value)) && key(dateOf(value)) === value;
export const validTime = (value: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
export const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 11);
export const emptyDay = (): Day => ({ items: {} });
export function setDay(data: Data, day: DayKey, patch: Partial<Day>): Data {
  return { ...data, days: { ...data.days, [day]: { ...(data.days[day] ?? emptyDay()), ...patch } } };
}
export function setItem(data: Data, day: DayKey, task: string, patch: Occurrence) {
  const items = data.days[day]?.items ?? {};
  return setDay(data, day, { items: { ...items, [task]: { ...items[task], ...patch } } });
}
export function occurs(task: Task, day: DayKey) {
  if (day < task.start || (task.effective && day < task.effective) || (task.archived && day >= task.archived)) return false;
  if (!task.repeat) return day === task.start;
  switch (task.repeat.kind) {
    case 'daily': return true;
    case 'weekdays': {
      const weekday = dateOf(day).getDay();
      return weekday > 0 && weekday < 6;
    }
    case 'days': return task.repeat.days?.includes(dateOf(day).getDay()) ?? false;
    case 'interval': return delta(day, task.start) % (task.repeat.interval || 1) === 0;
    case 'weekly': return delta(day, task.start) % 7 === 0;
    case 'monthly': {
      const date = dateOf(day);
      const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
      return date.getDate() === Math.min(last, dateOf(task.start).getDate());
    }
  }
}
type TaskIndex = { byDay: Map<DayKey, Task[]>; recurring: Task[]; order: Map<Task, number> };
const taskIndexes = new WeakMap<Task[], TaskIndex>();
function getTaskIndex(tasks: Task[]) {
  const cached = taskIndexes.get(tasks);
  if (cached) return cached;
  const index: TaskIndex = { byDay: new Map(), recurring: [], order: new Map() };
  for (const [position, task] of tasks.entries()) {
    index.order.set(task, position);
    if (task.repeat) index.recurring.push(task);
    else {
      const day = index.byDay.get(task.start);
      if (day) day.push(task);
      else index.byDay.set(task.start, [task]);
    }
  }
  taskIndexes.set(tasks, index);
  return index;
}
function matchingTasks(data: Data, day: DayKey) {
  const { byDay, recurring } = getTaskIndex(data.tasks);
  const items = data.days[day]?.items;
  return [...(byDay.get(day) ?? []), ...recurring].filter(task => !items?.[task.id]?.hidden && occurs(task, day));
}
const daysBySnapshot = new WeakMap<Data, Map<DayKey, Task[]>>();
export function tasksOn(data: Data, day: DayKey) {
  let cache = daysBySnapshot.get(data);
  if (!cache) { cache = new Map(); daysBySnapshot.set(data, cache); }
  const cached = cache.get(day);
  if (cached) return cached;
  const items = data.days[day]?.items;
  const { order } = getTaskIndex(data.tasks);
  const tasks = matchingTasks(data, day).sort((a, b) =>
    (items?.[a.id]?.rank ?? Infinity) - (items?.[b.id]?.rank ?? Infinity) ||
    (a.time ?? '99:99').localeCompare(b.time ?? '99:99') ||
    (order.get(a) ?? 0) - (order.get(b) ?? 0));
  cache.set(day, tasks);
  return tasks;
}
export const done = (data: Data, day: DayKey, task: string) => Boolean(data.days[day]?.items[task]?.done);
type DayCounts = { total: number; complete: number; percent: number };
const countsBySnapshot = new WeakMap<Data, Map<DayKey, DayCounts>>();
export function counts(data: Data, day: DayKey): DayCounts {
  let cache = countsBySnapshot.get(data);
  if (!cache) { cache = new Map(); countsBySnapshot.set(data, cache); }
  const cached = cache.get(day);
  if (cached) return cached;
  const tasks = matchingTasks(data, day);
  const complete = tasks.filter(task => done(data, day, task.id)).length;
  const result = { total: tasks.length, complete, percent: tasks.length ? Math.round(complete * 100 / tasks.length) : 0 };
  cache.set(day, result);
  return result;
}
export function qualifies(data: Data, day: DayKey) {
  if (data.settings.photoRequired && !data.days[day]?.photo) return false;
  const { total, complete } = counts(data, day);
  return total > 0 && complete * 100 >= data.settings.threshold * total;
}
const streakCache = new WeakMap<Data, { day: DayKey; current: number; best: number }>();
export function streaks(data: Data, today: DayKey) {
  const cached = streakCache.get(data);
  if (cached?.day === today) return { current: cached.current, best: cached.best };
  // With a positive threshold, only days with a completed item can qualify.
  const days = data.settings.threshold > 0
    ? Object.keys(data.days).filter(day => day < today && Object.values(data.days[day].items).some(item => item.done)).sort()
    : allPastDates(data, today);
  let current = 0, best = data.best, lastFreeze = '';
  let previous: DayKey | undefined;
  const bridgeGap = (next: DayKey) => {
    if (!previous || !current) return;
    if (delta(next, previous) <= 1) return;
    if (!data.settings.freeze) { current = 0; return; }
    // One freeze per week can cover adjacent dates at a week boundary.
    for (let day = offset(previous, 1); day < next && current; day = offset(day, 1)) {
      const week = weekOf(day, data.settings.weekStart);
      if (week === lastFreeze) current = 0;
      else lastFreeze = week;
    }
  };
  for (const day of days) {
    if (!qualifies(data, day)) continue;
    bridgeGap(day);
    previous = day;
    current++;
    best = Math.max(best, current);
  }
  bridgeGap(today);
  if (qualifies(data, today)) current++;
  best = Math.max(best, current);
  streakCache.set(data, { day: today, current, best });
  return { current, best };
}
function allPastDates(data: Data, today: DayKey) {
  const first = data.tasks.reduce((min, task) => task.start < min ? task.start : min, today);
  const dates: DayKey[] = [];
  for (let day = first; day < today; day = offset(day, 1)) dates.push(day);
  return dates;
}
export function habitStreak(data: Data, task: Task, today: DayKey) {
  const series = task.series ?? task.id;
  const revisions = data.tasks.filter(revision => (revision.series ?? revision.id) === series);
  const first = revisions.reduce((min, revision) => revision.start < min ? revision.start : min, task.start);
  let count = 0;
  let day = done(data, today, task.id) ? today : offset(today, -1);
  for (; day >= first; day = offset(day, -1)) {
    const revision = revisions.find(item => occurs(item, day));
    if (!revision || data.days[day]?.items[revision.id]?.hidden) continue;
    if (!done(data, day, revision.id)) break;
    count++;
  }
  return count;
}
const weekdays = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
export function parseEntry(text: string, today: DayKey, date: DayKey): Partial<Task> & { title: string; start: DayKey } {
  let title = text.trim(), start = date;
  let repeat: Repeat | undefined, time: string | undefined;
  const recurring = title.match(/\s+every\s+(day|weekday|week|month|[1-9]\d?\s+days)\b/i);
  if (recurring) {
    const value = recurring[1].toLowerCase();
    const kinds: Record<string, Repeat['kind']> = { day: 'daily', weekday: 'weekdays', week: 'weekly', month: 'monthly' };
    repeat = kinds[value] ? { kind: kinds[value] } : { kind: 'interval', interval: parseInt(value, 10) };
    title = title.replace(recurring[0], '');
  }
  const timeMatch = title.match(/\s+(?:at\s+)?(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b|\s+(?:at\s+)?([01]?\d|2[0-3]):([0-5]\d)\b/i);
  if (timeMatch) {
    const [, twelve, minutes, meridiem, military, militaryMinutes] = timeMatch;
    time = twelve ? pad(Number(twelve) % 12 + (meridiem.toLowerCase() === 'pm' ? 12 : 0)) + ':' + (minutes ?? '00') : pad(Number(military)) + ':' + militaryMinutes;
    title = title.replace(timeMatch[0], '');
  }
  const dayMatch = title.match(/\s+(today|tomorrow|sun(?:day)?|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?)$/i);
  if (dayMatch) {
    const given = dayMatch[1].toLowerCase();
    start = given === 'today' ? today : given === 'tomorrow' ? offset(today, 1) :
      offset(today, (weekdays.indexOf(given.slice(0, 3)) - dateOf(today).getDay() + 7) % 7 || 7);
    title = title.slice(0, -dayMatch[0].length).trim();
  }
  return { title, start, repeat, time };
}
export function move(data: Data, task: Task, from: DayKey, to: DayKey) {
  if (from === to) return data;
  const copy = { ...task, id: id(), start: to, repeat: undefined, photos: undefined, progressPhotos: undefined, progressNotes: undefined, series: taskSeries(task), effective: undefined, archived: undefined };
  return { ...setItem(data, from, task.id, { hidden: true }), tasks: [...data.tasks, copy] };
}
export function revise(data: Data, draft: Task, day: DayKey) {
  const existing = data.tasks.find(task => task.id === draft.id);
  if (!existing) return data;
  if (!existing.repeat || day <= (existing.effective ?? existing.start)) {
    const next = { ...data, tasks: data.tasks.map(task => task.id === draft.id ? draft : task) };
    if (existing.repeat || draft.start === existing.start) return next;
    const item = data.days[existing.start]?.items[existing.id];
    return item ? setItem(next, draft.start, draft.id, { done: item.done }) : next;
  }
  const revision = {
    ...draft, id: id(), series: taskSeries(existing), progressPhotos: undefined, progressNotes: undefined,
    start: draft.repeat ? draft.start : draft.start === existing.start ? day : draft.start,
    effective: day, archived: existing.archived,
  };
  let next = {
    ...data,
    tasks: [...data.tasks.map(task => task.id === draft.id ? { ...task, photos: undefined, archived: day } : task), revision],
  };
  for (const [date, entry] of Object.entries(data.days)) {
    if (date >= day && entry.items[draft.id] && occurs(revision, date)) next = setItem(next, date, revision.id, entry.items[draft.id]);
  }
  return next;
}
export function sample(data: Data, today: DayKey) {
  if (data.tasks.some(task => task.id.startsWith('sample-'))) return data;
  const examples: Task[] = [
    { id: 'sample-read', title: 'Read ten pages', start: offset(today, -6), category: 'personal', repeat: { kind: 'daily' }, priority: false, remind: false },
    { id: 'sample-walk', title: 'Take a long walk', start: offset(today, -6), time: '07:30', category: 'health', repeat: { kind: 'daily' }, priority: false, remind: false },
    { id: 'sample-plan', title: 'Outline next week', start: today, category: 'work', priority: true, remind: false },
    { id: 'sample-desk', title: 'Clear the desk', start: offset(today, -1), category: 'personal', priority: false, remind: false },
    { id: 'sample-study', title: 'Review field notes', start: offset(today, 1), time: '18:00', category: 'study', priority: false, remind: false },
  ];
  let result = { ...data, tasks: [...data.tasks, ...examples] };
  for (let n = -6; n <= 0; n++) {
    result = setItem(result, offset(today, n), 'sample-read', { done: true });
    if (n < 0) result = setItem(result, offset(today, n), 'sample-walk', { done: true });
  }
  return result;
}
