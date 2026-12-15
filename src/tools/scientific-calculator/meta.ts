import { Calculator } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'scientific-calculator',
  name: 'Scientific calculator',
  description: 'Evaluate expressions with functions, constants and a phone-friendly keypad.',
  category: 'math',
  keywords: ['scientific', 'calculator', 'math', 'expression', 'trigonometry', 'functions', 'radians'],
  icon: Calculator,
  runtime: 'client',
  status: 'stable',
};

export default meta;
