import { MapPin } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'whats-my-ip',
  name: "What's my IP",
  description: 'See the IP address this server sees for your connection, with IPv4/IPv6 classification and proxy guidance.',
  category: 'network',
  keywords: ['ip', 'my ip', 'ipv4', 'ipv6', 'address', 'connection', 'proxy', 'network', 'what is my ip'],
  icon: MapPin,
  runtime: 'server',
  status: 'stable',
};

export default meta;
