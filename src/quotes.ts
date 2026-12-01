import original from './quotes.json';
import additional from './bonus-quotes.json';
import { delta } from './model';

export const quotes = [...original, ...additional];
const mod = (value: number, size: number) => ((value % size) + size) % size;

export function quoteIndex(date: string) {
  const day = delta(date, '2025-01-01');
  // Saved favourites use the original numeric IDs. Rotate only the curated desk notes.
  const selected = [0, 3, 6, 9, 10, 13, 14, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25];
  return original.length + selected[mod(day, selected.length)];
}
