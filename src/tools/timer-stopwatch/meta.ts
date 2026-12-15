import { Timer } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'timer-stopwatch',
  name: 'Timer, stopwatch and Pomodoro',
  description: 'Run a countdown timer, lap stopwatch and Pomodoro focus sessions in your browser.',
  category: 'datetime',
  keywords: ['timer', 'stopwatch', 'pomodoro', 'countdown', 'clock', 'focus', 'laps'],
  icon: Timer,
  runtime: 'client',
  status: 'stable',
};

export default meta;
