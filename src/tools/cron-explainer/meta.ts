import { Clock } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'cron-explainer',
  name: 'Cron expression explainer',
  description: 'Explain cron schedules in plain English and preview the next run times in your browser.',
  category: 'datetime',
  keywords: ['cron', 'crontab', 'schedule', 'explainer', 'expression', 'next runs', 'timer', 'job'],
  icon: Clock,
  runtime: 'client',
  status: 'stable',
};

export default meta;
