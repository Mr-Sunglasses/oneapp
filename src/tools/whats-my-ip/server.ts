import { z } from 'zod';
import type { ServerToolContext, ServerToolModule } from '../_server';
import { buildIpResponse, type WhatsMyIpResponse } from './logic';

/** The action takes no input; the address comes from the request context. */
export const whatsMyIpSchema = z.object({});

export type WhatsMyIpInput = z.infer<typeof whatsMyIpSchema>;

/**
 * Report only what the server can see: the client address resolved by the
 * guard and whether trusted proxy hops are configured. Headers are never echoed.
 */
export async function performIpLookup(ip: string, trustProxy: boolean, now?: number): Promise<WhatsMyIpResponse> {
  return buildIpResponse(ip, trustProxy, now);
}

const check = {
  schema: whatsMyIpSchema,
  async handler(_input: WhatsMyIpInput, { config, ip }: ServerToolContext): Promise<WhatsMyIpResponse> {
    return performIpLookup(ip, config.trustProxyHops > 0 || Boolean(config.clientIpHeader));
  },
};

const serverModule: ServerToolModule = { check };
export default serverModule;
