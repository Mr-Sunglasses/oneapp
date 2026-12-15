'use client';

import { Eraser } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import meta from './meta';
import {
  convertText,
  TEXT_FORMAT_LABELS,
  TEXT_FORMATS,
  type ByteSeparator,
  type TextFormat,
  type UnicodeEscapeStyle,
} from './logic';
import { useDebouncedValue, usePastedInput } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/label';
import { Segmented } from '@/components/ui/segmented';
import { Switch } from '@/components/ui/switch';

const SOURCE_INPUT_LABELS: Record<TextFormat, string> = {
  text: 'Text to convert',
  hex: 'Hex bytes to decode',
  binary: 'Binary bits to decode',
  unicode: 'Unicode escapes to decode',
  punycode: 'Punycode domain to decode',
};

const SOURCE_INPUT_HINTS: Record<TextFormat, string> = {
  text: 'Any UTF-8 text, including emoji and line breaks.',
  hex: 'Hex digits, with or without spaces. Two digits per byte.',
  binary: '8-bit groups, with or without spaces.',
  unicode: 'Escapes like \\u0041 or \\u{1F600}, mixed with literal text.',
  punycode: 'ASCII domain labels, e.g. xn--mnich-kva.de.',
};

const PLACEHOLDERS: Record<TextFormat, string> = {
  text: 'Hello, café 🌍',
  hex: '48 65 6c 6c 6f',
  binary: '01001000 01101001',
  unicode: '\\u0048\\u0065\\u006C\\u006C\\u006F',
  punycode: 'xn--mnich-kva.de',
};

const EXAMPLES: Record<TextFormat, readonly [string, string]> = {
  text: ['Hello, café 🌍', 'münich.de'],
  hex: ['48 65 6c 6c 6f', 'e2 98 95'],
  binary: ['01001000 01101001', '11100010 10011000 10010101'],
  unicode: ['\\u0048\\u0065\\u006C\\u006C\\u006F', '\\u4F60\\u597D'],
  punycode: ['xn--mnich-kva.de', 'xn--wgv71a119e.jp'],
};

export default function TextEscapesTool() {
  const prefill = usePastedInput();
  const [source, setSource] = useState<TextFormat>('text');
  const [target, setTarget] = useState<TextFormat>('hex');
  const [input, setInput] = useState('');
  const [separator, setSeparator] = useState<ByteSeparator>('space');
  const [uppercase, setUppercase] = useState(false);
  const [unicodeStyle, setUnicodeStyle] = useState<UnicodeEscapeStyle>('utf16');

  useEffect(() => {
    if (prefill !== null) setInput(prefill);
  }, [prefill]);

  const debouncedInput = useDebouncedValue(input, 120);
  const result = useMemo(
    () => convertText(debouncedInput, source, target, { separator, uppercase, unicodeStyle }),
    [debouncedInput, source, target, separator, uppercase, unicodeStyle],
  );
  const output = result.ok ? result.output : '';

  const showSeparator = target === 'hex' || target === 'binary';
  const showUppercase = target === 'hex';
  const showUnicodeStyle = target === 'unicode';

  return (
    <ToolShell
      meta={meta}
      actions={
        <>
          <CopyButton value={output} label="Copy" />
          <DownloadButton data={output || null} filename="converted.txt" label="Download" />
          <ShareButton title="Converted text" text={output || undefined} label="Share" />
        </>
      }
    >
      <div className="min-w-0 space-y-4">
        <section className="min-w-0 rounded-xl border border-border bg-card p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="From" htmlFor="escapes-source">
              <Select id="escapes-source" value={source} onChange={(event) => setSource(event.target.value as TextFormat)}>
                {TEXT_FORMATS.map((format) => (
                  <option key={format} value={format}>
                    {TEXT_FORMAT_LABELS[format]}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="To" htmlFor="escapes-target">
              <Select id="escapes-target" value={target} onChange={(event) => setTarget(event.target.value as TextFormat)}>
                {TEXT_FORMATS.map((format) => (
                  <option key={format} value={format}>
                    {TEXT_FORMAT_LABELS[format]}
                  </option>
                ))}
              </Select>
            </Field>
          </div>

          {showSeparator ? (
            <div className="mt-3">
              <p className="mb-1.5 text-sm font-semibold">Byte separator</p>
              <Segmented
                ariaLabel="Byte separator"
                value={separator}
                onChange={setSeparator}
                options={[
                  { value: 'space', label: 'Space' },
                  { value: 'none', label: 'None' },
                ]}
              />
            </div>
          ) : null}

          {showUppercase ? (
            <div className="mt-3 flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold">Uppercase hex</p>
                <p className="text-xs text-muted-foreground">Use A–F instead of a–f.</p>
              </div>
              <Switch checked={uppercase} onCheckedChange={setUppercase} aria-label="Uppercase hex output" />
            </div>
          ) : null}

          {showUnicodeStyle ? (
            <div className="mt-3 flex min-h-11 items-center justify-between gap-3 rounded-xl border border-border px-3 py-2">
              <div className="min-w-0">
                <p className="text-sm font-semibold">Brace escapes for emoji</p>
                <p className="text-xs text-muted-foreground">{'Emits \\u{1F600} instead of \\uD83D\\uDE00.'}</p>
              </div>
              <Switch
                checked={unicodeStyle === 'codepoint'}
                onCheckedChange={(checked) => setUnicodeStyle(checked ? 'codepoint' : 'utf16')}
                aria-label="Use brace escapes for emoji"
              />
            </div>
          ) : null}
        </section>

        <section className="min-w-0 rounded-xl border border-border bg-card p-4">
          <Field label={SOURCE_INPUT_LABELS[source]} htmlFor="escapes-input" hint={SOURCE_INPUT_HINTS[source]}>
            <Textarea
              id="escapes-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              placeholder={PLACEHOLDERS[source]}
              rows={7}
              autoCapitalize="off"
              autoCorrect="off"
              spellCheck={false}
              className="font-mono"
            />
          </Field>
          <div className="mt-2 flex flex-wrap gap-2">
            <PasteButton onPaste={setInput} label="Paste" />
            <Button variant="ghost" onClick={() => setInput('')} disabled={!input}>
              <Eraser className="size-4" aria-hidden="true" /> Clear
            </Button>
          </div>
          <div className="mt-2 flex min-w-0 flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">Examples</span>
            {EXAMPLES[source].map((example, index) => (
              <Button
                key={`${source}-${index}`}
                variant="outline"
                onClick={() => setInput(example)}
                aria-label={`Load example: ${example}`}
                className="max-w-full min-w-0 px-3 font-mono text-xs"
              >
                <span className="truncate">{example}</span>
              </Button>
            ))}
          </div>
        </section>
      </div>

      <div className="min-w-0">
        <OutputPanel
          title="Converted output"
          actions={output ? <CopyButton value={output} size="icon" iconOnly label="Copy output" variant="ghost" /> : null}
        >
          {!input.trim() ? (
            <EmptyState>Converted output appears here as you type.</EmptyState>
          ) : !result.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">
              {result.error}
            </div>
          ) : (
            <pre className="max-h-[30rem] overflow-auto rounded-xl border border-border bg-background/60 p-4 font-mono text-sm leading-relaxed break-words whitespace-pre-wrap">
              {result.output}
            </pre>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
