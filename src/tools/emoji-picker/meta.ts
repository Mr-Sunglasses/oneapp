import { Smile } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'emoji-picker',
  name: 'Emoji and symbol picker',
  description: 'Search and browse emojis by category or keyword, then copy the character, codepoints or HTML entities.',
  category: 'text',
  keywords: ['emoji', 'symbol', 'picker', 'unicode', 'copy', 'smiley'],
  icon: Smile,
  runtime: 'client',
  status: 'stable',
};

export default meta;
