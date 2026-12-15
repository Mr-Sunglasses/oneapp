import { GitCompareArrows } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'text-diff',
  name: 'Text diff',
  description: 'Compare two blocks of text. Unified view on phones, side-by-side merge view on desktop.',
  category: 'text',
  keywords: ['diff', 'compare', 'changes', 'patch', 'text comparison', 'merge view'],
  icon: GitCompareArrows,
  runtime: 'client',
  status: 'stable',
};

export default meta;
