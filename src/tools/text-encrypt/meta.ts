import { Lock } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'text-encrypt',
  name: 'Text encrypt and decrypt (AES-GCM)',
  description: 'Encrypt text with a passphrase using AES-256-GCM and PBKDF2 in your browser, then decrypt it back.',
  category: 'security',
  keywords: ['encrypt', 'decrypt', 'aes', 'gcm', 'password', 'pbkdf2', 'web crypto', 'secret'],
  icon: Lock,
  runtime: 'client',
  sensitive: true,
  requires: ['secure-context'],
  status: 'stable',
};

export default meta;
