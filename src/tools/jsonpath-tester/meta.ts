import { Route } from 'lucide-react';
import type { ToolMeta } from '../_types';

function looksLikeJson(pasted: string): number {
  const trimmed = pasted.trim();
  if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) return 0;
  try {
    JSON.parse(trimmed);
    return 0.95;
  } catch {
    return 0;
  }
}

const meta: ToolMeta = {
  slug: 'jsonpath-tester',
  name: 'JSONPath tester',
  description: 'Test JSONPath expressions against JSON and inspect every match in your browser.',
  category: 'data',
  keywords: ['jsonpath', 'json', 'query', 'test', 'filter', 'json query', 'path'],
  icon: Route,
  runtime: 'client',
  status: 'stable',
  accepts: looksLikeJson,
};

export default meta;
