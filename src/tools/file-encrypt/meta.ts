import { FileLock2 } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'file-encrypt',
  name: 'Encrypt and decrypt files',
  description: 'Lock any file with a passphrase using AES-256-GCM before sending it, and unlock it again, all on this device.',
  category: 'security',
  keywords: ['encrypt', 'decrypt', 'file', 'password', 'passphrase', 'aes', 'lock', 'protect', 'secure', 'privacy'],
  icon: FileLock2,
  runtime: 'client',
  requires: ['secure-context'],
  sensitive: true,
  status: 'stable',
};

export default meta;
