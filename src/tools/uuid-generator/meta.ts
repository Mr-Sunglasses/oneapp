import { Fingerprint } from 'lucide-react';
import type { ToolMeta } from '../_types';

const meta: ToolMeta = {
  slug: 'uuid-generator',
  name: 'UUID, ULID and NanoID generator',
  description: 'Generate cryptographically random UUID v4/v7, sortable ULIDs and short NanoIDs in bulk.',
  category: 'security',
  keywords: ['uuid', 'guid', 'ulid', 'nanoid', 'id', 'identifier', 'random id', 'generator'],
  icon: Fingerprint,
  runtime: 'client',
  status: 'stable',
};

export default meta;
