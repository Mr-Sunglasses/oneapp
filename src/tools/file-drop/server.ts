import { z } from 'zod';
import type { ServerToolModule } from '../_server';

export const limitsSchema = z.object({});

export type FileDropLimits = {
  ok: true;
  maxBytes: number;
  maxExpiryHours: number;
};

const limits = {
  schema: limitsSchema,
  async handler(
    _input: Record<string, never>,
    { config }: { config: { fileDropMaxBytes: number } },
  ): Promise<FileDropLimits> {
    return { ok: true, maxBytes: config.fileDropMaxBytes, maxExpiryHours: 168 };
  },
};

const serverModule: ServerToolModule = { limits };
export default serverModule;
