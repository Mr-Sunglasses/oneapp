import { SwatchBook } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'palette-generator',
  name: 'Color palette and shade generator',
  description: 'Generate shades, tints, tones and colour harmonies from any HEX, RGB or HSL colour, with copyable swatches and CSS variables.',
  category: 'color',
  keywords: ['palette', 'shades', 'tints', 'tones', 'color', 'colour', 'complementary', 'triadic', 'css'],
  icon: SwatchBook,
  runtime: 'client',
  status: 'stable',
};

export default meta;
