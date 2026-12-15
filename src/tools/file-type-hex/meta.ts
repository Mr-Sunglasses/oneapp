import { FileSearch } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'file-type-hex',
  name: 'File type identifier and hex viewer',
  description: "Identify a file's real type from its magic bytes and inspect its first 64 KB as a hex and ASCII dump. Nothing is uploaded.",
  category: 'media',
  keywords: ['file', 'type', 'hex', 'magic', 'binary', 'mime', 'viewer'],
  icon: FileSearch,
  runtime: 'client',
  status: 'stable',
};

export default meta;
