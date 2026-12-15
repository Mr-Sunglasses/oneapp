import { Clapperboard } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'video-editor',
  name: 'Video editor',
  description: 'Trim, mute and convert videos to MP4 or WebM, extract audio as WAV, or turn a short clip into a GIF — all in your browser.',
  category: 'media',
  keywords: ['video', 'trim', 'cut', 'mute', 'convert', 'mp4', 'webm', 'gif', 'audio', 'extract'],
  icon: Clapperboard,
  runtime: 'client',
  requires: ['webcodecs', 'secure-context'],
  status: 'stable',
};

export default meta;
