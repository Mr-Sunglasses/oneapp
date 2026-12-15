import { Tags } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'pdf-metadata',
  name: 'PDF metadata',
  description: 'View, edit or strip the title, author and other document properties of a PDF. Files never leave your device.',
  category: 'pdf',
  keywords: ['pdf', 'metadata', 'title', 'author', 'privacy', 'strip'],
  icon: Tags,
  runtime: 'client',
  status: 'stable',
};

export default meta;
