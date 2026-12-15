import { FileArchive } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'zip-tool',
  name: 'Create and extract ZIP files',
  description: 'Create a ZIP archive from several files or extract the files inside a ZIP. Everything happens on your device.',
  category: 'media',
  keywords: ['zip', 'archive', 'compress', 'extract', 'unzip', 'files'],
  icon: FileArchive,
  runtime: 'client',
  status: 'stable',
};

export default meta;
