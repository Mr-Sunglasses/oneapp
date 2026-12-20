import { Scale } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'unit-price-comparison',
  name: 'Unit price comparison',
  description: 'Compare pack sizes by price per kilogram, litre or item to find the best value when shopping.',
  category: 'math',
  keywords: ['unit price', 'price per kg', 'price per litre', 'best value', 'grocery', 'shopping', 'compare', 'cheaper', 'bulk', 'pack size'],
  icon: Scale,
  runtime: 'client',
  status: 'stable',
};

export default meta;
