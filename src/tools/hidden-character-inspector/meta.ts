import { ScanEye } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'hidden-character-inspector',
  name: 'Hidden character inspector',
  description: 'Reveal zero-width spaces, non-breaking spaces, control characters and other invisible Unicode, then clean them.',
  category: 'text',
  keywords: ['unicode', 'hidden characters', 'invisible', 'zero width', 'nbsp', 'control', 'bom', 'clean text'],
  icon: ScanEye,
  runtime: 'client',
  status: 'stable',
};

export default meta;
