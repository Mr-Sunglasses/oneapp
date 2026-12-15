import { Mic } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'voice-recorder',
  name: 'Voice recorder',
  description: 'Record your voice with the microphone in your browser, then preview, download or share the audio file.',
  category: 'media',
  keywords: ['voice', 'recorder', 'audio', 'microphone', 'memo', 'record'],
  icon: Mic,
  runtime: 'client',
  requires: ['secure-context'],
  status: 'stable',
};

export default meta;
