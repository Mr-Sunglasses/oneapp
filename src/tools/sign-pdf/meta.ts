import { PenTool } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'sign-pdf',
  name: 'Sign PDF',
  description:
    'Draw your signature on a phone-friendly pad, place it on any page of a PDF, and download the signed file. Nothing is uploaded.',
  category: 'pdf',
  keywords: ['sign', 'signature', 'pdf', 'draw', 'initial', 'contract'],
  icon: PenTool,
  runtime: 'client',
  status: 'stable',
  shareTarget: ['pdf'],
};

export default meta;
