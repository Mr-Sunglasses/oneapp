import { ImageDown } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'svg-to-image',
  name: 'SVG to PNG or JPG',
  description: 'Render SVG markup into a PNG or JPEG at the exact size you choose, with an optional background colour.',
  category: 'images',
  keywords: ['svg', 'png', 'jpg', 'jpeg', 'convert', 'render', 'raster', 'image'],
  icon: ImageDown,
  runtime: 'client',
  status: 'stable',
};

export default meta;
