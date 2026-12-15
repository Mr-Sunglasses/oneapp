import { Regex } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'regex-tester',
  name: 'Regex tester',
  description: 'Test a JavaScript regular expression against text and inspect matches, indexes and capture groups.',
  category: 'web',
  keywords: ['regex', 'regular expression', 'javascript', 'match', 'groups', 'test', 'pattern'],
  icon: Regex,
  runtime: 'client',
  status: 'stable',
};

export default meta;
