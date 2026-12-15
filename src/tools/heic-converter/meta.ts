import { ImageDown } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'heic-converter',
  name: 'HEIC to JPG, PNG or WebP',
  description: 'Convert iPhone HEIC and HEIF photos to JPG, PNG or WebP right in your browser. Nothing is uploaded.',
  category: 'images',
  keywords: ['heic', 'heif', 'iphone', 'jpg', 'png', 'webp', 'image converter'],
  icon: ImageDown,
  runtime: 'client',
  status: 'stable',
};

export default meta;
