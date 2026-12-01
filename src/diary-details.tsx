import { Bookmark } from 'lucide-react';
import { useAction, useJournal } from './state';
import { dateOf, key, offset, pretty, qualifies } from './model';
import { quoteIndex, quotes } from './quotes';
import { IconAction } from './ui';

export function DailyQuote({ date, panel = false }: { date: string; panel?: boolean }) {
  const { data, change } = useJournal(), run = useAction();
  const index = quoteIndex(date), quote = quotes[index], saved = data.favourites.includes(index);
  return <section className={panel ? 'artwork-quote' : 'quote-card page-epigraph'}>
    <blockquote>“{quote.text}”</blockquote><cite>— {quote.author}</cite>
    <IconAction icon={Bookmark} label={saved ? 'Remove daily quote from favourites' : 'Save daily quote'} aria-pressed={saved}
      onClick={() => run(change(current => ({ ...current, favourites: current.favourites.includes(index)
        ? current.favourites.filter(id => id !== index) : [...current.favourites, index] })))} />
  </section>;
}

export function MonthTally() {
  const { data, today } = useJournal();
  const now = dateOf(today);
  const first = key(new Date(now.getFullYear(), now.getMonth(), 1));
  const length = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  return <figure className="month-tally">
    <div aria-label="Daily streak tally">{Array.from({ length }, (_, i) => {
      const day = offset(first, i);
      const filled = day <= today && qualifies(data, day);
      const label = pretty(day, { month: 'short', day: 'numeric' }) + ' · ' + (day > today ? 'Upcoming' : filled ? 'Completed' : 'Incomplete');
      return <i key={day} title={label} role="img" aria-label={label} className={filled ? 'filled' : ''} />;
    })}</div>
    <figcaption>{pretty(today, { month: 'short' })} · Ink marks completed days</figcaption>
  </figure>;
}
