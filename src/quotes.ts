import original from './quotes.json';
import additional from './bonus-quotes.json';
import { delta } from './model';

export const quotes = [...original, ...additional];
const mod = (value: number, size: number) => ((value % size) + size) % size;

export function quoteIndex(date: string) {
  const day = delta(date, '2025-01-01');
  // Keep the original quotation IDs so existing favourites and backups still resolve.
  if (day % 2 === 0) return original.length + mod(day / 2, additional.length);
  return mod(day, original.length);
}

