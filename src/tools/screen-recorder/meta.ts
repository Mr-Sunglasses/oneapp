import { MonitorUp } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'screen-recorder',
  name: 'Screen recorder',
  description: 'Record your screen, window or browser tab on desktop, then preview and download the video file locally.',
  category: 'media',
  keywords: ['screen', 'recorder', 'video', 'capture', 'display', 'desktop'],
  icon: MonitorUp,
  runtime: 'client',
  requires: ['desktop', 'secure-context'],
  status: 'stable',
};

export default meta;
