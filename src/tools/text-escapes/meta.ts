import { Binary } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'text-escapes',
  name: 'Text, hex, binary and escape converter',
  description: 'Convert UTF-8 text between hex, binary, Unicode escapes and punycode domain labels, with validation and clear errors.',
  category: 'text',
  keywords: ['hex', 'binary', 'unicode', 'escapes', 'punycode', 'utf-8', 'convert', 'encode', 'decode'],
  icon: Binary,
  runtime: 'client',
  status: 'stable',
};

export default meta;
