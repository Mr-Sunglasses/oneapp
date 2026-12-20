import { BadgePercent } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'discount-tax-calculator',
  name: 'Discount and tax calculator',
  description: 'Work out sale prices with stacked discounts, and add or remove sales tax, VAT or GST from any price.',
  category: 'math',
  keywords: ['discount', 'sale', 'percent off', 'tax', 'vat', 'gst', 'sales tax', 'price', 'shopping', 'net', 'gross', 'inclusive', 'exclusive'],
  icon: BadgePercent,
  runtime: 'client',
  status: 'stable',
};

export default meta;
