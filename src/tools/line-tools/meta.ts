import { ListOrdered } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'line-tools',
  name: 'Line tools',
  description: 'Sort, deduplicate, reverse, trim, number or remove empty lines, with optional case-insensitive matching.',
  category: 'text',
  keywords: ['lines', 'sort', 'dedupe', 'unique', 'reverse', 'trim', 'number lines', 'blank lines'],
  icon: ListOrdered,
  runtime: 'client',
  status: 'stable',
};

export default meta;
