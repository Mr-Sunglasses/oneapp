import { Coins } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'currency-converter',
  name: 'Currency Converter',
  description: 'Convert between 30 world currencies using daily European Central Bank reference rates, fetched by this server and cached.',
  category: 'math',
  keywords: ['currency', 'exchange', 'converter', 'forex', 'money', 'ecb', 'rates', 'usd', 'eur', 'gbp'],
  icon: Coins,
  runtime: 'server',
  status: 'stable',
};

export default meta;
