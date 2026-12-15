import { AudioLines } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'audio-editor',
  name: 'Audio converter and trimmer',
  description: 'Trim audio and convert it to WAV — or MP3, OGG and FLAC when your browser supports it — with a waveform preview and no uploads.',
  category: 'media',
  keywords: ['audio', 'trim', 'cut', 'convert', 'wav', 'mp3', 'ogg', 'flac', 'sound', 'music'],
  icon: AudioLines,
  runtime: 'client',
  requires: ['secure-context'],
  status: 'stable',
};

export default meta;
