import { EyeOff } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'image-redactor',
  name: 'Blur, pixelate and redact images',
  description: 'Hide private details in a photo with black bars, pixelation or blur, then download the redacted copy — processed only on your device.',
  category: 'images',
  keywords: ['image', 'redact', 'redactor', 'blur', 'pixelate', 'mosaic', 'censor', 'privacy', 'screenshot', 'photo'],
  icon: EyeOff,
  runtime: 'client',
  status: 'stable',
};

export default meta;
