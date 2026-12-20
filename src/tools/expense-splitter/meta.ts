import { Users } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'expense-splitter',
  name: 'Group expense splitter',
  description: 'Track who paid what on a trip or shared house, and get the fewest payments needed to settle up.',
  category: 'math',
  keywords: ['split', 'expenses', 'settle up', 'group', 'trip', 'roommates', 'who owes', 'iou', 'debts', 'shared costs', 'bill'],
  icon: Users,
  runtime: 'client',
  status: 'stable',
};

export default meta;
