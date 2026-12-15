import { Pilcrow } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'word-counter',
  name: 'Word and character counter',
  description: 'Count words, characters, sentences and paragraphs, with reading time. Works offline.',
  category: 'text',
  keywords: ['word count', 'character count', 'letters', 'counter', 'reading time', 'essay', 'text length'],
  icon: Pilcrow,
  runtime: 'client',
  status: 'stable',
};

export default meta;
