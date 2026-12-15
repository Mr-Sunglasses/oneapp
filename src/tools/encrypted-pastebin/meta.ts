import { Lock } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'encrypted-pastebin',
  name: 'Encrypted pastebin (expiring)',
  description: 'Encrypt text in your browser with AES-GCM, store only ciphertext on this server, and share an expiring link whose key never leaves the # fragment.',
  category: 'sharing',
  keywords: ['pastebin', 'encrypted', 'paste', 'share', 'expiring', 'aes', 'secret', 'link'],
  icon: Lock,
  runtime: 'server+storage',
  requires: ['secure-context'],
  status: 'stable',
};

export default meta;
