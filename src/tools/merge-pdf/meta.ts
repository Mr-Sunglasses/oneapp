import { Files } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'merge-pdf',
  name: 'Merge PDFs',
  description: 'Combine several PDF files into one, in the order you choose. Files never leave your device.',
  category: 'pdf',
  keywords: ['pdf', 'merge', 'combine', 'join', 'concatenate', 'pages'],
  icon: Files,
  runtime: 'client',
  status: 'stable',
  shareTarget: ['pdf'],
};

export default meta;
