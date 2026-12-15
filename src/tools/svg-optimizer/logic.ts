import type { Config } from 'svgo/browser';

export const MAX_SVG_BYTES = 5 * 1024 * 1024;
export const LARGE_SVG_BYTES = 1024 * 1024;

export type SvgPreset = 'safe' | 'aggressive';

export type SvgPresetInfo = { id: SvgPreset; label: string; description: string };

export const SVG_PRESETS: Record<SvgPreset, SvgPresetInfo> = {
  safe: {
    id: 'safe',
    label: 'Safe',
    description: 'Removes comments, editor data and redundant markup while keeping dimensions and viewBox.',
  },
  aggressive: {
    id: 'aggressive',
    label: 'Aggressive',
    description: 'Also removes off-canvas paths. Use the switch below to drop width/height while keeping viewBox.',
  },
};

export const SVG_PRESET_LIST: SvgPresetInfo[] = [SVG_PRESETS.safe, SVG_PRESETS.aggressive];
export const SVG_PRECISIONS = [1, 2, 3, 4, 5, 6] as const;

export type SvgOptimizeOptions = {
  preset: SvgPreset;
  precision: number;
  multipass: boolean;
  removeDimensions: boolean;
};

export type SvgOptimizer = (input: string, config: Config) => { data: string };

export type SvgValidation = { ok: true; bytes: number; warning?: string } | { ok: false; error: string };

export function clampPrecision(precision: number): number {
  if (!Number.isFinite(precision)) return 3;
  return Math.min(6, Math.max(0, Math.round(precision)));
}

export function buildSvgoConfig(options: SvgOptimizeOptions): Config {
  const plugins: NonNullable<Config['plugins']> = ['preset-default', 'removeScripts'];
  if (options.preset === 'aggressive') plugins.push('removeOffCanvasPaths');
  if (options.removeDimensions) plugins.push('removeDimensions');
  return {
    multipass: options.multipass,
    floatPrecision: clampPrecision(options.precision),
    plugins,
  };
}

export function utf8ByteLength(value: string): number {
  return new TextEncoder().encode(value).byteLength;
}

export function validateSvgInput(input: string): SvgValidation {
  if (!input.trim()) return { ok: false, error: 'Paste SVG markup or choose a .svg file first.' };
  const bytes = utf8ByteLength(input);
  if (bytes > MAX_SVG_BYTES) {
    return { ok: false, error: 'That SVG is larger than 5 MB. Optimise it with a desktop tool first — phones can run out of memory.' };
  }
  if (/<html[\s>]/i.test(input)) {
    return { ok: false, error: 'That looks like an HTML page. Paste the SVG markup starting with <svg …>.' };
  }
  if (!/<svg[\s>]/i.test(input)) {
    return { ok: false, error: 'No <svg> element was found. Paste SVG markup or choose a .svg file.' };
  }
  if (bytes > LARGE_SVG_BYTES) {
    return { ok: true, bytes, warning: 'This is a large SVG. Optimising may take a few seconds on a phone.' };
  }
  return { ok: true, bytes };
}

export function extractViewBox(svg: string): string | null {
  const match = svg.match(/<svg\b[^>]*\bviewBox\s*=\s*(["'])([^"']+)\1/i);
  return match ? match[2]!.trim() : null;
}

/** SVGO never removes viewBox by default, but keep a guard so a future config cannot break scaling. */
/** External images, fonts and styles can trigger blocked network requests, so skip previews for them. */
export function hasExternalReferences(svg: string): boolean {
  return (
    /(?:href|xlink:href)\s*=\s*["']\s*(?:https?:)?\/\//i.test(svg) ||
    /url\(\s*["']?\s*(?:https?:)?\/\//i.test(svg) ||
    /@import\s+(?:url\()?["']?https?:/i.test(svg)
  );
}

export function ensureViewBox(output: string, viewBox: string | null): string {
  if (!viewBox) return output;
  if (extractViewBox(output)) return output;
  return output.replace(/<svg\b/i, (tag) => `${tag} viewBox="${viewBox.replace(/"/g, '&quot;')}"`);
}

export function formatReduction(originalBytes: number, outputBytes: number): { label: string; percent: number; saved: boolean } {
  if (originalBytes <= 0) return { label: '—', percent: 0, saved: false };
  const percent = ((originalBytes - outputBytes) / originalBytes) * 100;
  if (Math.abs(percent) < 0.1) return { label: 'No change', percent: 0, saved: false };
  const digits = Math.abs(percent) >= 10 ? 0 : 1;
  if (percent > 0) return { label: `${percent.toFixed(digits)}% smaller`, percent, saved: true };
  return { label: `${Math.abs(percent).toFixed(digits)}% larger`, percent, saved: false };
}

function describeOptimizerError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  const shortened = message.length > 240 ? `${message.slice(0, 240)}…` : message;
  if (/Non-whitespace before first tag|Unclosed root tag|Unexpected close tag|Invalid attribute|Malformed/i.test(message)) {
    return `Invalid SVG markup. ${shortened}`;
  }
  return shortened || 'The SVG could not be optimised.';
}

export type SvgOptimizeResult =
  | {
      ok: true;
      output: string;
      beforeBytes: number;
      afterBytes: number;
      reduction: { label: string; percent: number; saved: boolean };
      viewBoxRestored: boolean;
      warning?: string;
    }
  | { ok: false; error: string };

export function optimizeSvg(input: string, options: SvgOptimizeOptions, optimizer: SvgOptimizer): SvgOptimizeResult {
  const validation = validateSvgInput(input);
  if (!validation.ok) return { ok: false, error: validation.error };

  const inputViewBox = extractViewBox(input);
  try {
    const result = optimizer(input, buildSvgoConfig(options));
    if (!result?.data || !result.data.trim()) return { ok: false, error: 'The optimiser returned an empty SVG.' };
    const outputHadViewBox = Boolean(extractViewBox(result.data));
    const output = ensureViewBox(result.data, inputViewBox);
    const beforeBytes = validation.bytes;
    const afterBytes = utf8ByteLength(output);
    return {
      ok: true,
      output,
      beforeBytes,
      afterBytes,
      reduction: formatReduction(beforeBytes, afterBytes),
      viewBoxRestored: Boolean(inputViewBox) && !outputHadViewBox,
      warning: validation.warning,
    };
  } catch (error) {
    return { ok: false, error: describeOptimizerError(error) };
  }
}
