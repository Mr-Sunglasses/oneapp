import { FileLock } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'pdf-protect',
  name: 'Protect or unlock PDF',
  description: 'Add a password to a PDF or unlock a password-protected PDF you know the password for. Files and passwords never leave your device.',
  category: 'pdf',
  keywords: ['pdf', 'protect', 'encrypt', 'unlock', 'decrypt', 'password'],
  icon: FileLock,
  runtime: 'client',
  status: 'stable',
  sensitive: true,
};

export default meta;
