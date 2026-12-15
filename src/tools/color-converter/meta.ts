import { Palette } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'color-converter',
  name: 'Colour converter',
  description: 'Convert between HEX, RGB, HSL and CSS colour strings, with a live swatch.',
  category: 'color',
  keywords: ['color', 'colour', 'hex', 'rgb', 'hsl', 'css', 'picker', 'convert'],
  icon: Palette,
  runtime: 'client',
  status: 'stable',
};

export default meta;
