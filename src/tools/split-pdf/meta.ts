import { Scissors } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'split-pdf',
  name: 'Split PDF',
  description: 'Extract page ranges, split every N pages, or save each page as its own PDF. Files never leave your device.',
  category: 'pdf',
  keywords: ['pdf', 'split', 'extract', 'pages', 'ranges', 'divide'],
  icon: Scissors,
  runtime: 'client',
  status: 'stable',
};

export default meta;
