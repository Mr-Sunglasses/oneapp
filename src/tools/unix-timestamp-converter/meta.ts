import { Clock3 } from 'lucide-react';
import type { ToolMeta } from '../_types';

function looksLikeTimestamp(pasted: string): number {
  const value = pasted.trim();
  if (/^\d{10}$/.test(value) || /^\d{13}$/.test(value)) {
    const year = new Date(value.length === 10 ? Number(value) * 1000 : Number(value)).getUTCFullYear();
    return year >= 1990 && year <= 2200 ? 0.9 : 0;
  }
  return 0;
}

const meta: ToolMeta = {
  slug: 'unix-timestamp-converter',
  name: 'Unix timestamp converter',
  description: 'Convert Unix timestamps in seconds or milliseconds to readable dates and back, in local and UTC time.',
  category: 'datetime',
  keywords: ['unix', 'timestamp', 'epoch', 'time', 'date', 'convert', 'iso 8601', 'utc'],
  icon: Clock3,
  runtime: 'client',
  status: 'stable',
  accepts: looksLikeTimestamp,
};

export default meta;
