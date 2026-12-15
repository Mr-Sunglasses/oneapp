import { ImagePlus } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'images-to-pdf',
  name: 'Images to PDF',
  description: 'Combine PNG, JPEG, WebP, AVIF or GIF images into one PDF, in the order you choose. Files never leave your device.',
  category: 'pdf',
  keywords: ['images', 'pdf', 'convert', 'jpg', 'png', 'photos'],
  icon: ImagePlus,
  runtime: 'client',
  status: 'stable',
};

export default meta;
