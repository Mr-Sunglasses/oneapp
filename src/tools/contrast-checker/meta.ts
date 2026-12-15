import { Contrast } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'contrast-checker',
  name: 'Contrast checker',
  description: 'Check text and background colour contrast against WCAG AA and AAA thresholds.',
  category: 'color',
  keywords: ['contrast', 'wcag', 'accessibility', 'a11y', 'aa', 'aaa', 'luminance', 'colour'],
  icon: Contrast,
  runtime: 'client',
  status: 'stable',
};

export default meta;
