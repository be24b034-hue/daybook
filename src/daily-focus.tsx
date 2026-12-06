import { useState } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { Check, Crosshair, Timer } from 'lucide-react';
import { done, setDay, taskSeries, type Task } from './model';
import { useAction, useJournal } from './state';
import { Action } from './ui';

export function DailyFocus({ date, tasks, start, review }: {
  date: string;
  tasks: Task[];
  start: (task: Task) => void;
  review: () => void;
}) {
  const { data, change } = useJournal();
  const run = useAction();
  const reduced = useReducedMotion();
  const [choosing, setChoosing] = useState(false);
  const chosen = tasks.find(task => taskSeries(task) === data.days[date]?.focusTask);
  const complete = chosen && done(data, date, chosen.id);
  const candidates = tasks.filter(task => !done(data, date, task.id));
  if (!chosen && !candidates.length) return null;

  function pick(task?: Task) {
    run(change(current => setDay(current, date, { focusTask: task && taskSeries(task) })).then(() => setChoosing(false)));
  }

  return <motion.aside className="daily-focus" aria-label="Daily focus" initial={reduced ? false : { opacity: 0, y: 5 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: .18 }}>
    <div className="daily-focus-lead">
      {complete ? <Check size={19} aria-hidden="true" /> : <Crosshair size={19} aria-hidden="true" />}
      <div>
        <h2>{complete ? 'Focus complete' : 'One thing to focus on'}</h2>
        {chosen && <p>{chosen.title}</p>}
      </div>
    </div>
    <div className="daily-focus-actions">
      {chosen && (complete
        ? <Action variant="quiet" onClick={review}>Reflect on today</Action>
        : <Action icon={Timer} onClick={() => start(chosen)}>Start focus</Action>)}
      {(candidates.length > 0 || chosen) && <Action variant="quiet" aria-expanded={choosing} onClick={() => setChoosing(!choosing)}>
        {choosing ? 'Close choices' : chosen ? 'Change' : 'Pick a task'}
      </Action>}
    </div>
    {choosing && <div className="daily-focus-choices" aria-label="Choose today’s focus">
      {candidates.map(task => <button key={task.id} type="button" aria-pressed={task.id === chosen?.id} onClick={() => pick(task)}>{task.title}</button>)}
      {chosen && <button type="button" onClick={() => pick()}>Clear focus</button>}
    </div>}
  </motion.aside>;
}
