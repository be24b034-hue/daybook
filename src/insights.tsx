import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { CheckCheck, Flame, Timer, TrendingUp } from 'lucide-react';
import { counts, done, offset, pretty, streaks, tasksOn, weekOf } from './model';
import { useJournal } from './state';
import { Card, DateArrows, Header, NumberUp, categoryColors, pageMotion } from './ui';

export default function Insights() {
  const { data, today } = useJournal();
  const [shift, setShift] = useState(0);
  const first = weekOf(today, data.settings.weekStart), week = offset(first, shift * 7);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const date = offset(week, i);
    return { date, ...counts(data, date) };
  }), [data, week]);
  const heat = useMemo(() => Array.from({ length: 371 }, (_, i) => {
    const date = offset(first, i - 364);
    return { date, ...counts(data, date) };
  }), [data, first]);
  const completed = Object.keys(data.days).filter(day => day <= today).flatMap(day => tasksOn(data, day).filter(task => done(data, day, task.id)));
  const minutes = data.sessions.reduce((sum, session) => sum + session.minutes, 0);
  const best = streaks(data, today).best;
  const sum = days.reduce((acc, day) => acc + day.complete, 0), total = days.reduce((acc, day) => acc + day.total, 0);
  const percent = total ? Math.round(sum / total * 100) : 0;
  const bestDay = [...days].sort((a, b) => b.complete - a.complete || b.percent - a.percent)[0];
  const peak = Math.max(1, ...days.map(day => day.complete));
  const categories = [
    ...data.categories.map(category => ({ ...category, count: completed.filter(task => task.category === category.id).length })),
    { id: 'none', name: 'Uncategorized', color: -1, count: completed.filter(task => !data.categories.some(category => category.id === task.category)).length },
  ];
  const months = heat.filter((day, i) => i % 7 === 0 && Number(day.date.slice(-2)) <= 7);
  return <motion.div {...pageMotion} className="screen insights-screen">
    <Header title="Insights" kicker="YOUR ACTIVITY" subtitle="See how the small things add up." />
    <div className="metric-grid">
      {[
        { Icon: CheckCheck, title: 'Tasks completed', amount: completed.length, unit: '', color: 'accent' },
        { Icon: Flame, title: 'Best streak', amount: best, unit: ' days', color: 'peach' },
        { Icon: Timer, title: 'Focus time', amount: minutes, unit: ' min', color: 'violet' },
      ].map(({ Icon, title, amount, unit, color }, index) => <motion.div key={title} initial={{ opacity: 0, y: 9 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.08 * index }} className={'glass metric ' + color}>
        <span className="tile-icon"><Icon size={20} /></span><strong><NumberUp value={amount} /><small>{unit}</small></strong><span className="muted">{title}</span>
      </motion.div>)}
    </div>
    <div className="insights-bento">
      <Card className="weekly-card">
        <div className="card-heading"><div><p className="eyebrow">TASKS COMPLETED</p><h2>Weekly rhythm</h2><span className="muted">{pretty(week, { month: 'short', day: 'numeric' })} – {pretty(offset(week, 6), { month: 'short', day: 'numeric' })}</span></div>
          <DateArrows label="statistics week" previous={() => setShift(shift - 1)} next={() => setShift(Math.min(0, shift + 1))} /></div>
        <svg className="weekly-chart" viewBox="0 0 420 160" role="img" aria-label={days.map(day => pretty(day.date, { weekday: 'long' }) + ': ' + day.complete).join(', ')}>
          {[22, 58, 94, 130].map(y => <path key={y} d={'M5 ' + y + 'H415'} stroke="var(--line)" strokeDasharray="3 5" />)}
          {days.map((day, i) => <g key={day.date}><motion.rect x={17 + i * 59} width="24" rx="1" fill={day.complete ? 'var(--text)' : 'var(--line)'}
            initial={{ height: 3, y: 127 }} animate={{ height: day.complete ? 10 + day.complete / peak * 89 : 3, y: day.complete ? 120 - day.complete / peak * 89 : 127 }} transition={{ duration: 0.47, delay: i * 0.038 }} />
            <text x={32 + i * 59} y="150" textAnchor="middle">{pretty(day.date, { weekday: 'short' })}</text></g>)}
        </svg>
      </Card>
      <Card className="completion-card">
        <div className="tile-icon"><TrendingUp size={19} /></div>
        <h2>Completion</h2><strong><NumberUp value={percent} />%</strong><p className="muted">{sum} of {total} tasks this week</p>
        <span className="completion-best">{bestDay.complete ? 'Best day · ' + pretty(bestDay.date, { weekday: 'long' }) : 'Best day · —'}</span>
      </Card>
      <Card className="heat-card"><div className="card-heading"><div><h2>The past year</h2></div><div className="heat-legend"><span>Less</span>{[0, 0.25, 0.45, 0.68, 1].map(level => <i key={level} style={{ background: level ? 'var(--text)' : 'var(--line)', opacity: level || 1 }} />)}<span>More</span></div></div>
        <div className="heat-scroll"><svg viewBox="0 0 744 110" role="img" aria-label="Yearly task completion heatmap">
          {months.map(day => <text key={day.date} x={Math.min(707, heat.indexOf(day) * 2)} y="11">{pretty(day.date, { month: 'short' })}</text>)}
          {heat.map((day, i) => <motion.rect key={day.date} x={Math.floor(i / 7) * 14} y={22 + i % 7 * 12} width="10" height="9.5" rx="2.4"
            fill={day.percent ? 'var(--text)' : 'var(--line)'} initial={{ opacity: 0 }} animate={{ opacity: day.date > today ? 0.35 : day.percent ? 0.23 + day.percent * 0.0077 : 1 }}
            transition={{ duration: 0.23, delay: Math.floor(i / 7) * 0.005 }}><title>{day.date}: {day.percent}%</title></motion.rect>)}
        </svg></div></Card>
      <Card className="category-card">
        <div><p className="eyebrow">FINISHED TASKS</p><h2>By category</h2></div>
        {categories.filter(category => category.color >= 0 || category.count).map(category => <div className="category-stat" key={category.id}>
          <div><span><i style={{ background: categoryColors[category.color] ?? 'var(--accent)' }} />{category.name}</span><strong>{category.count}</strong></div>
          <svg viewBox="0 0 100 4" preserveAspectRatio="none" aria-hidden="true"><rect width="100" height="4" rx="1" fill="var(--line)" />
            <motion.rect initial={{ width: 0 }} animate={{ width: completed.length ? category.count / completed.length * 100 : 0 }} height="4" rx="1" fill="var(--text)" /></svg>
        </div>)}
        {!data.categories.length && !completed.length && <p className="muted">Add categories in Settings to see a breakdown.</p>}
      </Card>
    </div>
  </motion.div>;
}

