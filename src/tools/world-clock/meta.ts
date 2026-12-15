import { Globe } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'world-clock',
  name: 'World clock',
  description: 'See the live local time, date, GMT offset and day difference in cities around the world.',
  category: 'datetime',
  keywords: ['world clock', 'time zone', 'timezone', 'clock', 'utc', 'gmt', 'cities', 'time'],
  icon: Globe,
  runtime: 'client',
  status: 'stable',
};

export default meta;
