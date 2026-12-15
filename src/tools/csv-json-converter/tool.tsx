'use client';

import { useMemo, useState } from 'react';
import meta from './meta';
import { csvToJson, jsonToCsv, MAX_PREVIEW_ROWS } from './logic';
import { useDebouncedValue } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { PasteButton } from '@/components/tool/PasteButton';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Field } from '@/components/ui/label';

export default function CsvJsonConverterTool() {
  const [mode, setMode] = useState<'csv' | 'json'>('csv');
  const [input, setInput] = useState('name,city,role\nAda,London,Engineer\nGrace,New York,Admiral');
  const debounced = useDebouncedValue(input, 160);
  const result = useMemo(() => (mode === 'csv' ? csvToJson(debounced) : jsonToCsv(debounced)), [debounced, mode]);

  return (
    <ToolShell meta={meta} actions={<><CopyButton value={result.ok ? result.output : ''} label="Copy output" /><DownloadButton data={result.ok ? result.output : null} filename={mode === 'csv' ? 'data.json' : 'data.csv'} label="Download" /><PasteButton onPaste={setInput} label="Paste" /></>}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="flex gap-2"><button type="button" onClick={() => setMode('csv')} className={`min-h-11 flex-1 rounded-xl border px-3 text-sm font-semibold ${mode === 'csv' ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>CSV → JSON</button><button type="button" onClick={() => setMode('json')} className={`min-h-11 flex-1 rounded-xl border px-3 text-sm font-semibold ${mode === 'json' ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>JSON → CSV</button></div>
          <div className="mt-3"><Field label={mode === 'csv' ? 'CSV input' : 'JSON array input'} htmlFor="csv-input"><Textarea id="csv-input" value={input} onChange={(event) => setInput(event.target.value)} rows={10} className="font-mono text-sm" autoCapitalize="off" autoCorrect="off" spellCheck={false} /></Field></div>
        </section>
      </div>
      <div className="min-w-0 space-y-4">
        <OutputPanel title="Output" actions={result.ok ? <Badge tone="success">{result.rows.length} rows</Badge> : <Badge tone="danger">Invalid</Badge>}>
          {!input.trim() ? <p className="p-4 text-center text-sm text-muted-foreground">Paste CSV or a JSON array to start.</p> : !result.ok ? <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm break-words text-destructive">{result.error}</div> : <pre role="region" aria-label="Converted output" tabIndex={0} className="max-h-[22rem] overflow-auto rounded-xl border border-border bg-background/60 p-3 font-mono text-xs leading-relaxed whitespace-pre">{result.output}</pre>}
        </OutputPanel>
        {result.ok ? (
          <OutputPanel title="Table preview">
            <div className="max-h-[22rem] overflow-auto rounded-xl border border-border" role="region" aria-label="Table preview" tabIndex={0}>
              <table className="w-full border-collapse text-left text-xs"><thead className="sticky top-0 bg-muted"><tr>{result.columns.map((column) => <th key={column} className="border-b border-border px-2 py-2 font-semibold whitespace-nowrap">{column}</th>)}</tr></thead><tbody>{result.rows.slice(0, MAX_PREVIEW_ROWS).map((row, index) => <tr key={index} className="border-b border-border last:border-0">{result.columns.map((column) => <td key={column} className="max-w-[14rem] truncate px-2 py-1.5">{typeof row[column] === 'object' ? JSON.stringify(row[column]) : String(row[column] ?? '')}</td>)}</tr>)}</tbody></table>
            </div>
            {result.rows.length > MAX_PREVIEW_ROWS ? <p className="mt-2 text-xs text-muted-foreground">Showing the first {MAX_PREVIEW_ROWS} of {result.rows.length} rows. The output above contains all rows.</p> : null}
          </OutputPanel>
        ) : null}
      </div>
    </ToolShell>
  );
}
