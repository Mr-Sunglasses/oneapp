import type { z } from 'zod';
import type { ServerConfig } from '@/lib/server/config';

export type ServerToolContext = {
  config: ServerConfig;
  ip: string;
  signal?: AbortSignal;
};

export type ServerToolAction<TInput = unknown, TOutput = unknown> = {
  schema: z.ZodType<TInput>;
  handler: (input: TInput, context: ServerToolContext) => Promise<TOutput>;
  /** Override the default 64 KB JSON body cap when needed. */
  maxBodyBytes?: number;
};

export type ServerToolModule = Record<string, ServerToolAction<any, any>>;
