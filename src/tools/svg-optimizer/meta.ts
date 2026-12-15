import { FileCode2 } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'svg-optimizer',
  name: 'SVG optimizer',
  description: 'Minify SVG markup with the browser build of SVGO while keeping the viewBox and local previews safe.',
  category: 'images',
  keywords: ['svg', 'optimizer', 'minify', 'svgo', 'compress', 'vector', 'viewbox'],
  icon: FileCode2,
  runtime: 'client',
  status: 'stable',
};

export default meta;
