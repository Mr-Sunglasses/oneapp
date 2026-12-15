import { Webcam } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'webcam-mic-test',
  name: 'Webcam and microphone test',
  description: 'Check that your webcam and microphone work, preview the camera and watch a live microphone level meter in your browser.',
  category: 'media',
  keywords: ['webcam', 'microphone', 'mic', 'test', 'camera', 'audio', 'video'],
  icon: Webcam,
  runtime: 'client',
  requires: ['camera', 'secure-context'],
  status: 'stable',
};

export default meta;
