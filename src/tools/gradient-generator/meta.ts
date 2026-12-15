import { Blend } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'gradient-generator',
  name: 'CSS gradient generator',
  description: 'Build linear or radial CSS gradients with colour stops, angles and a live preview.',
  category: 'color',
  keywords: ['gradient', 'css', 'linear-gradient', 'radial-gradient', 'colours', 'background'],
  icon: Blend,
  runtime: 'client',
  status: 'stable',
};

export default meta;
