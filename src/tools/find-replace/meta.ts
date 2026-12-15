import { Replace } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'find-replace',
  name: 'Find and replace',
  description: 'Replace text with literal strings or regular expressions, including flags and capture groups.',
  category: 'text',
  keywords: ['find', 'replace', 'regex', 'regular expression', 'substitute', 'search', 'capture group'],
  icon: Replace,
  runtime: 'client',
  status: 'stable',
};

export default meta;
