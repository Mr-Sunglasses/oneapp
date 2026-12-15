import { Globe2 } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'timezone-converter',
  name: 'Timezone converter and meeting planner',
  description: 'Convert times between time zones and find overlapping working hours for meetings, in your browser.',
  category: 'datetime',
  keywords: ['timezone', 'time zone', 'converter', 'meeting', 'planner', 'utc', 'dst', 'world clock'],
  icon: Globe2,
  runtime: 'client',
  status: 'stable',
};

export default meta;
