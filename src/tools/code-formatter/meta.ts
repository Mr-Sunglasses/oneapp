import { FileCode2 } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'code-formatter',
  name: 'Code formatter',
  description: 'Format JavaScript, TypeScript, JSON, CSS, HTML and Markdown with Prettier in a background worker.',
  category: 'data',
  keywords: ['code', 'formatter', 'prettier', 'javascript', 'typescript', 'json', 'css', 'html', 'markdown', 'beautify'],
  icon: FileCode2,
  runtime: 'client',
  status: 'stable',
};

export default meta;
