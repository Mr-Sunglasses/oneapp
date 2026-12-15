import { HandCoins } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'tip-splitter',
  name: 'Tip and bill splitter',
  description: 'Work out the tip, total and per-person share for any bill, with optional rounding up.',
  category: 'math',
  keywords: ['tip', 'bill', 'split', 'restaurant', 'gratuity', 'share', 'calculator'],
  icon: HandCoins,
  runtime: 'client',
  status: 'stable',
};

export default meta;
