import { Upload } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'file-drop',
  name: 'Expiring file drop',
  description: 'Upload one file to this server and share a download link that expires automatically after an hour, a day or a week.',
  category: 'sharing',
  keywords: ['file', 'drop', 'upload', 'share', 'expiring', 'download', 'transfer'],
  icon: Upload,
  runtime: 'server+storage',
  risk: 'abuse',
  status: 'stable',
};

export default meta;
