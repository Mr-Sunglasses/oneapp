import { Ruler } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'css-unit-converter',
  name: 'CSS unit converter',
  description: 'Convert CSS lengths between px, rem, em, pt, pc, in, cm, mm, q and percent with editable context sizes.',
  category: 'color',
  keywords: ['css', 'unit', 'converter', 'px', 'rem', 'em', 'pt', 'cm', 'percent', 'length'],
  icon: Ruler,
  runtime: 'client',
  status: 'stable',
};

export default meta;
