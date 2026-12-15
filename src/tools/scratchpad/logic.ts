export const SCRATCHPAD_KEY = 'oneapp:v1:scratchpad';

export function scratchpadStats(text: string): { characters: number; words: number; lines: number } {
  return {
    characters: Array.from(text).length,
    words: text.trim() ? text.trim().split(/\s+/).length : 0,
    lines: text ? text.split(/\r\n?|\n/).length : 0,
  };
}

export function formatSavedAt(timestamp: number | null): string {
  if (!timestamp) return 'Not saved yet';
  return `Saved ${new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', second: '2-digit' }).format(new Date(timestamp))}`;
}
