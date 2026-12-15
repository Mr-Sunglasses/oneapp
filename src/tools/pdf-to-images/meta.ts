import { FileImage } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'pdf-to-images',
  name: 'PDF to images',
  description:
    'Turn PDF pages into PNG or JPEG images on your device. Pick a page range and resolution, then download pages or a ZIP.',
  category: 'pdf',
  keywords: ['pdf', 'image', 'png', 'jpeg', 'render', 'convert', 'pages'],
  icon: FileImage,
  runtime: 'client',
  status: 'stable',
  shareTarget: ['pdf'],
};

export default meta;
