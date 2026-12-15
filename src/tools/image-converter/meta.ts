import { Image } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'image-converter',
  name: 'Image converter',
  description: 'Convert photos between PNG, JPEG, WebP and AVIF on your device, in a background worker.',
  category: 'images',
  keywords: ['image', 'convert', 'png', 'jpeg', 'jpg', 'webp', 'avif', 'photo', 'format'],
  icon: Image,
  runtime: 'client',
  status: 'stable',
  shareTarget: ['image'],
};

export default meta;
