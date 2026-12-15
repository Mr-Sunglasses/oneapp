import { Binary } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'base64-text',
  name: 'Base64 text encoder and decoder',
  description: 'Encode UTF-8 text to Base64 or decode it back, with URL-safe output. Runs entirely offline.',
  category: 'encoding',
  keywords: ['base64', 'encode', 'decode', 'btoa', 'atob', 'url safe', 'base64url'],
  icon: Binary,
  runtime: 'client',
  status: 'stable',
};

export default meta;
