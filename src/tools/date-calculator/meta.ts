import { CalendarDays } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'date-calculator',
  name: 'Date calculator',
  description: 'Calculate date differences, add or subtract days and months, and work out age in your browser.',
  category: 'datetime',
  keywords: ['date', 'calculator', 'difference', 'add', 'age', 'business days', 'leap year', 'weekday'],
  icon: CalendarDays,
  runtime: 'client',
  status: 'stable',
};

export default meta;
