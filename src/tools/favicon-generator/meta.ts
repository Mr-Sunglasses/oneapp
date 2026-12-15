import { AppWindow } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'favicon-generator',
  name: 'Favicon and app-icon generator',
  description: 'Turn any image into favicons, Apple touch icons and Android/PWA icons, then download a ready-made zip.',
  category: 'images',
  keywords: ['favicon', 'icon', 'app icon', 'apple touch', 'pwa', 'ico', 'png', 'zip'],
  icon: AppWindow,
  runtime: 'client',
  status: 'stable',
};

export default meta;
