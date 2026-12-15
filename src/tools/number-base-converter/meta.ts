import { Binary } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'number-base-converter',
  name: 'Number base converter',
  description: 'Convert integers between binary, octal, decimal, hexadecimal and any base from 2 to 36 using BigInt.',
  category: 'encoding',
  keywords: ['base', 'radix', 'binary', 'hex', 'octal', 'decimal', 'convert', 'bigint'],
  icon: Binary,
  runtime: 'client',
  status: 'stable',
};

export default meta;
