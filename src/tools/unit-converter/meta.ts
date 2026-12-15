import { Ruler } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'unit-converter',
  name: 'Unit converter',
  description: 'Convert length, mass, temperature, area, volume, speed, time, data sizes and pressure.',
  category: 'math',
  keywords: ['unit', 'convert', 'converter', 'length', 'weight', 'mass', 'temperature', 'volume', 'speed', 'data size', 'pressure', 'metric', 'imperial'],
  icon: Ruler,
  runtime: 'client',
  status: 'stable',
};

export default meta;
