import { CaseUpper } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'case-converter',
  name: 'Case converter',
  description: 'Convert text between lower, UPPER, Title, Sentence, camelCase, PascalCase, snake_case and kebab-case.',
  category: 'text',
  keywords: ['case', 'uppercase', 'lowercase', 'title case', 'camel case', 'snake case', 'kebab', 'convert'],
  icon: CaseUpper,
  runtime: 'client',
  status: 'stable',
};

export default meta;
