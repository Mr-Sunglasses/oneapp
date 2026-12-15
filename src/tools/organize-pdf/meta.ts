import { LayoutList } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'organize-pdf',
  name: 'Organize PDF pages',
  description: 'Reorder, rotate and delete pages in a PDF, then save a clean copy. Files never leave your device.',
  category: 'pdf',
  keywords: ['pdf', 'organize', 'reorder', 'rotate', 'delete', 'pages'],
  icon: LayoutList,
  runtime: 'client',
  status: 'stable',
};

export default meta;
