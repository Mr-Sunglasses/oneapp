export type DomainValidation = { ok: true; name: string } | { ok: false; error: string };

/**
 * Strict hostname normalisation shared by the server and the UI: no scheme,
 * path, port, email or IP address. Unicode names become punycode through the
 * WHATWG URL parser before labels are checked.
 */
export function normalizeDomain(input: string): DomainValidation {
  const raw = input.trim().toLowerCase();
  if (!raw) return { ok: false, error: 'Enter a domain name, for example example.com.' };
  if (/[\s/:@?#\\]/.test(raw)) {
    return { ok: false, error: 'Enter a domain name only, without https://, paths, ports or an @ sign.' };
  }
  let name = raw.replace(/\.+$/, '');
  try {
    name = new URL(`http://${name}`).hostname.replace(/\.+$/, '');
  } catch {
    return { ok: false, error: 'That does not look like a valid domain name.' };
  }
  if (name.length === 0 || name.length > 253) {
    return { ok: false, error: 'Domain names must be between 1 and 253 characters.' };
  }
  if (/^\d{1,3}(?:\.\d{1,3}){3}$/.test(name) || name.includes(':')) {
    return { ok: false, error: 'Enter a domain name, not an IP address.' };
  }
  const labels = name.split('.');
  if (labels.length < 2) return { ok: false, error: 'Enter a full domain name with a dot, for example example.com.' };
  for (const label of labels) {
    if (label.length === 0 || label.length > 63) {
      return { ok: false, error: 'Each part of a domain name must be 1 to 63 characters long.' };
    }
    if (!/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)) {
      return { ok: false, error: 'Domain parts may contain letters, digits and hyphens, and cannot start or end with a hyphen.' };
    }
  }
  return { ok: true, name };
}

export type RdapEvent = { action: string; label: string; date: string };

export type RdapEntity = { handle: string; roles: string[]; name?: string };

export type DomainLookupData = {
  name: string;
  unicodeName?: string;
  statuses: string[];
  events: RdapEvent[];
  lastChanged?: string;
  nameservers: string[];
  registrar: RdapEntity | null;
  entities: RdapEntity[];
};

export type DomainLookupResponse =
  | { found: true; data: DomainLookupData; elapsedMs: number }
  | { found: false; name: string; message: string; elapsedMs: number };

const RDAP_EVENT_LABELS: Record<string, string> = {
  registration: 'Registered',
  expiration: 'Expires',
  'last changed': 'Last changed',
  'last update of rdap database': 'RDAP database updated',
  'last update': 'Last updated',
  transfer: 'Transfer',
};

const MAX_ITEMS = 20;

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : null;
}

/** Parse an RFC 3339 timestamp into a canonical ISO string; `undefined` if unusable. */
export function toIsoDate(value: unknown): string | undefined {
  if (typeof value !== 'string') return undefined;
  const time = Date.parse(value);
  if (!Number.isFinite(time)) return undefined;
  return new Date(time).toISOString();
}

export function formatRdapStatus(status: string): string {
  const cleaned = status.replace(/[-_]/g, ' ').trim();
  return cleaned ? capitalize(cleaned) : status;
}

/** Flatten an RDAP vCard `fn` (formatted name) field. */
export function parseVcardName(vcardArray: unknown): string | undefined {
  if (!Array.isArray(vcardArray)) return undefined;
  const entries = vcardArray[1];
  if (!Array.isArray(entries)) return undefined;
  for (const entry of entries) {
    if (!Array.isArray(entry) || entry[0] !== 'fn') continue;
    const value = entry[3];
    if (typeof value === 'string' && value.trim()) return value.trim();
  }
  return undefined;
}

export function parseRdapEvents(raw: unknown): RdapEvent[] {
  if (!Array.isArray(raw)) return [];
  const events: RdapEvent[] = [];
  const seen = new Set<string>();
  for (const item of raw) {
    const record = asRecord(item);
    if (!record) continue;
    const action = typeof record.eventAction === 'string' ? record.eventAction.trim().toLowerCase() : '';
    const date = toIsoDate(record.eventDate);
    if (!action || !date || seen.has(action)) continue;
    seen.add(action);
    events.push({ action, label: RDAP_EVENT_LABELS[action] ?? capitalize(action), date });
  }
  return events;
}

function parseStatuses(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const statuses: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && item.trim()) statuses.push(item.trim());
    if (statuses.length >= MAX_ITEMS) break;
  }
  return [...new Set(statuses)];
}

function parseNameservers(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const nameservers: string[] = [];
  for (const item of raw) {
    const record = asRecord(item);
    if (!record) continue;
    const name = typeof record.ldhName === 'string' ? record.ldhName : typeof record.unicodeName === 'string' ? record.unicodeName : '';
    if (name.trim()) nameservers.push(name.trim().toLowerCase());
    if (nameservers.length >= MAX_ITEMS) break;
  }
  return [...new Set(nameservers)];
}

export function parseRdapEntities(raw: unknown): RdapEntity[] {
  if (!Array.isArray(raw)) return [];
  const entities: RdapEntity[] = [];
  for (const item of raw) {
    const record = asRecord(item);
    if (!record) continue;
    const handle = typeof record.handle === 'string' ? record.handle : '';
    const name = parseVcardName(record.vcardArray);
    const roles = Array.isArray(record.roles)
      ? record.roles.filter((role): role is string => typeof role === 'string').map((role) => role.toLowerCase())
      : [];
    if (!handle && !name) continue;
    entities.push({ handle, roles, ...(name ? { name } : {}) });
    if (entities.length >= MAX_ITEMS) break;
  }
  return entities;
}

/** Turn a registry RDAP domain object into the compact shape the UI renders. */
export function parseRdapDomain(payload: unknown, fallbackName: string): DomainLookupData | null {
  const record = asRecord(payload);
  if (!record) return null;
  const ldhName = typeof record.ldhName === 'string' ? record.ldhName.trim().toLowerCase() : '';
  const unicodeName = typeof record.unicodeName === 'string' ? record.unicodeName.trim() : '';
  if (!ldhName && !unicodeName) return null;

  const name = ldhName || fallbackName;
  const events = parseRdapEvents(record.events);
  const entities = parseRdapEntities(record.entities);
  const registrar = entities.find((entity) => entity.roles.includes('registrar')) ?? null;
  const lastChanged = events.find((event) => event.action === 'last changed')?.date;
  const keepUnicodeName = unicodeName && unicodeName.toLowerCase() !== name;

  return {
    name,
    ...(keepUnicodeName ? { unicodeName } : {}),
    statuses: parseStatuses(record.status),
    events,
    ...(lastChanged ? { lastChanged } : {}),
    nameservers: parseNameservers(record.nameservers),
    registrar,
    entities,
  };
}

function entityLabel(entity: RdapEntity): string {
  if (entity.name && entity.handle) return `${entity.name} (${entity.handle})`;
  return entity.name ?? entity.handle;
}

/** Plain-text summary for copy and share. */
export function formatDomainLookup(response: DomainLookupResponse): string {
  if (!response.found) return `Domain lookup for ${response.name}\n${response.message}`;
  const data = response.data;
  const lines = [`Domain lookup (RDAP) for ${data.name}`];
  if (data.unicodeName) lines.push(`Unicode name: ${data.unicodeName}`);
  lines.push(`Status: ${data.statuses.length > 0 ? data.statuses.map(formatRdapStatus).join(', ') : 'No status listed'}`);
  for (const event of data.events) lines.push(`${event.label}: ${event.date.slice(0, 10)}`);
  if (data.registrar) lines.push(`Registrar: ${entityLabel(data.registrar)}`);
  lines.push(`Nameservers: ${data.nameservers.length > 0 ? data.nameservers.join(', ') : 'None listed'}`);
  if (data.entities.length > 0) {
    const described = data.entities
      .filter((entity) => entity !== data.registrar)
      .map((entity) => `${entityLabel(entity)}${entity.roles.length > 0 ? ` [${entity.roles.join(', ')}]` : ''}`);
    if (described.length > 0) lines.push(`Entities: ${described.join('; ')}`);
  }
  lines.push(`(${response.elapsedMs} ms)`);
  return lines.join('\n');
}
