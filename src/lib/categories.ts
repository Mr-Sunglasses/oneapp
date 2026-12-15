import type { CategoryId } from '@/tools/_types';
import {
  Binary,
  Braces,
  Calculator,
  CalendarClock,
  Clapperboard,
  CloudUpload,
  FileText,
  Globe,
  Image as ImageIcon,
  KeyRound,
  Palette,
  QrCode,
  Type,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export type CategoryDef = {
  id: CategoryId;
  name: string;
  shortName: string;
  description: string;
  icon: LucideIcon;
  /** Tailwind classes for icon tiles. */
  tile: string;
  iconColor: string;
};

const NEUTRAL_TILE = 'bg-muted';
const NEUTRAL_ICON = 'text-foreground';

export const CATEGORIES: Record<CategoryId, CategoryDef> = {
  qr: {
    id: 'qr',
    name: 'QR & barcodes',
    shortName: 'QR',
    description: 'Create and scan QR codes and barcodes.',
    icon: QrCode,
    tile: NEUTRAL_TILE,
    iconColor: NEUTRAL_ICON,
  },
  text: {
    id: 'text',
    name: 'Text',
    shortName: 'Text',
    description: 'Count, compare and clean up text.',
    icon: Type,
    tile: NEUTRAL_TILE,
    iconColor: NEUTRAL_ICON,
  },
  data: {
    id: 'data',
    name: 'Data formats',
    shortName: 'Data',
    description: 'Format, validate and convert structured data.',
    icon: Braces,
    tile: NEUTRAL_TILE,
    iconColor: NEUTRAL_ICON,
  },
  encoding: {
    id: 'encoding',
    name: 'Encode & decode',
    shortName: 'Encode',
    description: 'Base64, URL encoding, JWT and number bases.',
    icon: Binary,
    tile: NEUTRAL_TILE,
    iconColor: NEUTRAL_ICON,
  },
  security: {
    id: 'security',
    name: 'Security & generators',
    shortName: 'Security',
    description: 'Passwords, IDs, hashes and keys.',
    icon: KeyRound,
    tile: NEUTRAL_TILE,
    iconColor: NEUTRAL_ICON,
  },
  images: {
    id: 'images',
    name: 'Images',
    shortName: 'Images',
    description: 'Convert, resize and inspect images.',
    icon: ImageIcon,
    tile: NEUTRAL_TILE,
    iconColor: NEUTRAL_ICON,
  },
  pdf: {
    id: 'pdf',
    name: 'PDF',
    shortName: 'PDF',
    description: 'Merge, split, sign and protect PDFs.',
    icon: FileText,
    tile: NEUTRAL_TILE,
    iconColor: NEUTRAL_ICON,
  },
  color: {
    id: 'color',
    name: 'Colour & CSS',
    shortName: 'Colour',
    description: 'Colours, contrast, gradients and CSS units.',
    icon: Palette,
    tile: NEUTRAL_TILE,
    iconColor: NEUTRAL_ICON,
  },
  datetime: {
    id: 'datetime',
    name: 'Date & time',
    shortName: 'Time',
    description: 'Timestamps, time zones, timers and cron.',
    icon: CalendarClock,
    tile: NEUTRAL_TILE,
    iconColor: NEUTRAL_ICON,
  },
  math: {
    id: 'math',
    name: 'Maths, units & money',
    shortName: 'Maths',
    description: 'Converters and everyday calculators.',
    icon: Calculator,
    tile: NEUTRAL_TILE,
    iconColor: NEUTRAL_ICON,
  },
  web: {
    id: 'web',
    name: 'Web & network',
    shortName: 'Web',
    description: 'Regex, subnets, user agents and meta tags.',
    icon: Globe,
    tile: NEUTRAL_TILE,
    iconColor: NEUTRAL_ICON,
  },
  network: {
    id: 'network',
    name: 'Network lookups',
    shortName: 'Network',
    description: 'DNS, domains, certificates and headers.',
    icon: Globe,
    tile: NEUTRAL_TILE,
    iconColor: NEUTRAL_ICON,
  },
  sharing: {
    id: 'sharing',
    name: 'Sharing',
    shortName: 'Sharing',
    description: 'Pastebin, short links and file drop.',
    icon: CloudUpload,
    tile: NEUTRAL_TILE,
    iconColor: NEUTRAL_ICON,
  },
  media: {
    id: 'media',
    name: 'Media & files',
    shortName: 'Media',
    description: 'Recording, audio, video, archives and files.',
    icon: Clapperboard,
    tile: NEUTRAL_TILE,
    iconColor: NEUTRAL_ICON,
  },
};

export function isCategoryId(value: string): value is CategoryId {
  return Object.hasOwn(CATEGORIES, value);
}
