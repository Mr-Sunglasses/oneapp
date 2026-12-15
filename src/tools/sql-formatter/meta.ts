import { Database } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'sql-formatter',
  name: 'SQL formatter',
  description: 'Format SQL queries with dialect-aware keywords, indentation and casing choices, entirely in your browser.',
  category: 'data',
  keywords: ['sql', 'formatter', 'format', 'pretty print', 'beautify', 'postgresql', 'mysql', 'sqlite', 'bigquery', 'query'],
  icon: Database,
  runtime: 'client',
  status: 'stable',
};

export default meta;
