import { CodeXml } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'html-entities',
  name: 'HTML entity encoder and decoder',
  description: 'Escape HTML special characters or decode named and numeric entities safely.',
  category: 'encoding',
  keywords: ['html', 'entities', 'escape', 'unescape', 'amp', 'quot', 'encode', 'decode'],
  icon: CodeXml,
  runtime: 'client',
  status: 'stable',
};

export default meta;
