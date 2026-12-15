'use client';

import { useState } from 'react';
import meta from './meta';
import { convertData, DATA_FORMATS, type DataFormat } from './logic';
import { useDebouncedValue } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Textarea } from '@/components/ui/textarea';
import { Select } from '@/components/ui/select';
import { Field } from '@/components/ui/label';

export default function DataConverterTool() {
  const [input, setInput] = useState('{\n  "name": "OneApp",\n  "port": 3000,\n  "tags": ["tools", "private"]\n}');
  const [from, setFrom] = useState<DataFormat>('json');
  const [to, setTo] = useState<DataFormat>('yaml');
  const debounced = useDebouncedValue(input, 180);
  const result = convertData(debounced, from, to);

  return (
    <ToolShell meta={meta} actions={<><CopyButton value={result.ok ? result.output : ''} label="Copy" /><DownloadButton data={result.ok ? result.output : null} filename={`converted.${to}`} label="Download" /></>}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="From" htmlFor="data-from"><Select id="data-from" value={from} onChange={(event) => setFrom(event.target.value as DataFormat)}>{DATA_FORMATS.map((item) => <option key={item} value={item}>{item.toUpperCase()}</option>)}</Select></Field>
            <Field label="To" htmlFor="data-to"><Select id="data-to" value={to} onChange={(event) => setTo(event.target.value as DataFormat)}>{DATA_FORMATS.map((item) => <option key={item} value={item}>{item.toUpperCase()}</option>)}</Select></Field>
          </div>
          <div className="mt-3"><Field label="Input" htmlFor="data-input"><Textarea id="data-input" value={input} onChange={(event) => setInput(event.target.value)} rows={10} className="font-mono text-sm" autoCapitalize="off" autoCorrect="off" spellCheck={false} /></Field><div className="mt-2"><PasteButton onPaste={setInput} label="Paste" /></div></div>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Converted output">
          {!input.trim() ? <EmptyState>Paste JSON, YAML, TOML or XML to convert it.</EmptyState> : !result.ok ? <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm break-words text-destructive">{result.error}</div> : <pre role="region" aria-label="Converted output" tabIndex={0} className="max-h-[34rem] overflow-auto rounded-xl border border-border bg-background/60 p-4 font-mono text-sm leading-relaxed whitespace-pre">{result.output}</pre>}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
