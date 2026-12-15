import { HardDriveDownload } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'data-size-calculator',
  name: 'Data size and transfer time',
  description: 'Convert data sizes between decimal and binary units and estimate transfer time at a given speed.',
  category: 'math',
  keywords: ['data size', 'bytes', 'bits', 'memory', 'transfer time', 'download', 'bandwidth', 'mbps', 'kib'],
  icon: HardDriveDownload,
  runtime: 'client',
  status: 'stable',
};

export default meta;
