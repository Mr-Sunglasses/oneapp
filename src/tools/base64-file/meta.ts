import { FileUp } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'base64-file',
  name: 'Base64 file and data URI',
  description: 'Encode a file as Base64 or a data URI, and decode Base64 back into bytes.',
  category: 'encoding',
  keywords: ['base64', 'file', 'data uri', 'encode', 'decode', 'image'],
  icon: FileUp,
  runtime: 'client',
  status: 'stable',
};

export default meta;
