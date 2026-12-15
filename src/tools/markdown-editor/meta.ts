import { BookOpen } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'markdown-editor',
  name: 'Markdown editor and preview',
  description: 'Write Markdown with a live, sanitised preview rendered inside a sandboxed frame.',
  category: 'text',
  keywords: ['markdown', 'md', 'editor', 'preview', 'readme', 'gfm'],
  icon: BookOpen,
  runtime: 'client',
  status: 'stable',
};

export default meta;
