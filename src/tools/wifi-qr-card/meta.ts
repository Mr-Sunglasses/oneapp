import { Wifi } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'wifi-qr-card',
  name: 'Wi-Fi QR card',
  description: 'Create a printable Wi-Fi QR card that guests can scan to join your network. Password stays on this device.',
  category: 'qr',
  keywords: ['wifi', 'wi-fi', 'qr', 'network', 'guest', 'password', 'printable'],
  icon: Wifi,
  runtime: 'client',
  status: 'stable',
  sensitive: true,
};

export default meta;
