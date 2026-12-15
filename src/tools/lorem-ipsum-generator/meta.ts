import { ScrollText } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'lorem-ipsum-generator',
  name: 'Lorem ipsum generator',
  description: 'Generate deterministic placeholder sentences and paragraphs for mockups and tests.',
  category: 'text',
  keywords: ['lorem', 'ipsum', 'placeholder', 'dummy text', 'mockup', 'filler'],
  icon: ScrollText,
  runtime: 'client',
  status: 'stable',
};

export default meta;
