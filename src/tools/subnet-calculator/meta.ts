import { Network } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'subnet-calculator',
  name: 'IPv4 / IPv6 subnet calculator',
  description: 'Calculate network address, mask, broadcast, usable range and host count from CIDR notation.',
  category: 'web',
  keywords: ['subnet', 'cidr', 'ipv4', 'ipv6', 'netmask', 'network', 'broadcast', 'ip'],
  icon: Network,
  runtime: 'client',
  status: 'stable',
};

export default meta;
