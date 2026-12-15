import { Braces } from 'lucide-react';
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
  slug: 'json-formatter',
  name: 'JSON formatter and validator',
  description: 'Pretty-print or minify JSON, sort keys, and get clear line and column errors.',
  category: 'data',
  keywords: ['json', 'format', 'beautify', 'pretty print', 'validate', 'minify', 'lint', 'viewer'],
  icon: Braces,
  runtime: 'client',
  status: 'stable',
  accepts: looksLikeJson,
};

export default meta;
