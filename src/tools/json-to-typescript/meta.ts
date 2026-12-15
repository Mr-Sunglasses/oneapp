import { FileType2 } from 'lucide-react';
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
  slug: 'json-to-typescript',
  name: 'JSON to TypeScript types',
  description: 'Convert JSON into TypeScript interfaces or type aliases right in your browser.',
  category: 'data',
  keywords: ['json', 'typescript', 'types', 'interface', 'type alias', 'convert', 'codegen'],
  icon: FileType2,
  runtime: 'client',
  status: 'stable',
  accepts: looksLikeJson,
};

export default meta;
