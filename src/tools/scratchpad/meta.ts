import { StickyNote } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'scratchpad',
  name: 'Scratchpad',
  description: 'A quick note that autosaves in this browser. Local-only, no account and no server.',
  category: 'text',
  keywords: ['scratchpad', 'notes', 'notepad', 'autosave', 'draft', 'local'],
  icon: StickyNote,
  runtime: 'client',
  status: 'stable',
};

export default meta;
