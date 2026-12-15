'use client';

import { useMemo, useState } from 'react';
import meta from './meta';
import { base64ToBytes, decodedFilename, fileToBase64, formatBytes, makeDataUri, parseDataUri, validateBase64DecodeInput, validateBase64File } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { FileDropzone } from '@/components/tool/FileDropzone';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Textarea } from '@/components/ui/textarea';
import { Field } from '@/components/ui/label';

export default function Base64FileTool() {
  const [mode, setMode] = useState<'encode' | 'decode'>('encode');
  const [file, setFile] = useState<File | null>(null);
  const [base64, setBase64] = useState('');
  const [dataUri, setDataUri] = useState('');
  const [decodeInput, setDecodeInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [decodedInfo, setDecodedInfo] = useState<{ bytes: Uint8Array; mime: string } | null>(null);

  const onFiles = async (files: File[]) => {
    const next = files[0];
    if (!next) return;
    const problem = validateBase64File(next);
    if (problem) { setError(problem); return; }
    setError(null);
    try {
      const bytes = new Uint8Array(await next.arrayBuffer());
      const b64 = fileToBase64(bytes);
      setFile(next); setBase64(b64); setDataUri(makeDataUri(next.type, b64));
    } catch { setError('Could not read that file.'); }
  };
  const decode = () => {
    const inputProblem = validateBase64DecodeInput(decodeInput);
    if (inputProblem) { setDecodedInfo(null); setError(inputProblem); return; }
    const parsed = parseDataUri(decodeInput);
    try {
      const bytes = base64ToBytes(decodeInput);
      setDecodedInfo({ bytes, mime: parsed?.mime ?? 'application/octet-stream' });
      setError(null);
    } catch (caught) { setDecodedInfo(null); setError(caught instanceof Error ? caught.message : 'Invalid Base64'); }
  };
  const decodedBlob = useMemo(
    () => (decodedInfo ? new Blob([decodedInfo.bytes.slice().buffer], { type: decodedInfo.mime }) : null),
    [decodedInfo],
  );
  const decodedBase64 = useMemo(() => (decodedInfo ? fileToBase64(decodedInfo.bytes) : ''), [decodedInfo]);
  const decodedName = decodedInfo ? decodedFilename(decodedInfo.mime) : 'decoded.bin';

  return (
    <ToolShell meta={meta} actions={<><CopyButton value={mode === 'encode' ? dataUri : decodedBase64} label={mode === 'encode' ? 'Copy' : 'Copy Base64'} /><DownloadButton data={mode === 'encode' ? base64 : decodedBlob} filename={mode === 'encode' ? 'file.base64.txt' : decodedName} label="Download" /><ShareButton title="Base64 result" text={mode === 'encode' && dataUri ? dataUri : undefined} label="Share" /></>}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <div className="flex gap-2"><button type="button" onClick={() => setMode('encode')} className={`min-h-11 flex-1 rounded-xl border px-3 text-sm font-semibold ${mode === 'encode' ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>File → Base64</button><button type="button" onClick={() => setMode('decode')} className={`min-h-11 flex-1 rounded-xl border px-3 text-sm font-semibold ${mode === 'decode' ? 'border-primary/40 bg-primary/10 text-primary' : 'border-border text-muted-foreground'}`}>Base64 → File</button></div>
          {mode === 'encode' ? (
            <div className="mt-3">
              <FileDropzone onFiles={(files) => void onFiles(files)} title={file ? file.name : 'Choose a file to encode'} hint={file ? `${formatBytes(file.size)} · ${file.type || 'unknown type'}` : 'Up to 15 MB. The file never leaves this device.'} compact />
            </div>
          ) : (
            <div className="mt-3"><Field label="Base64 or data URI" htmlFor="base64-decode"><Textarea id="base64-decode" value={decodeInput} onChange={(event) => setDecodeInput(event.target.value)} rows={7} placeholder="data:text/plain;base64,aGVsbG8=" className="font-mono text-sm" /></Field><button type="button" onClick={decode} className="mt-2 inline-flex min-h-11 items-center rounded-xl bg-primary px-4 text-sm font-semibold text-primary-foreground">Decode</button></div>
          )}
          {error ? <p role="alert" className="mt-3 rounded-xl border border-destructive/30 bg-destructive/8 px-3 py-2 text-sm text-destructive">{error}</p> : null}
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title={mode === 'encode' ? 'Encoded output' : 'Decoded file'}>
          {mode === 'encode' ? (!base64 ? <EmptyState>Choose a file to see its Base64 and data URI.</EmptyState> : (
            <div className="space-y-3">
              <div className="rounded-xl border border-border bg-background/60 p-3"><p className="mb-1 text-xs font-semibold text-muted-foreground">Data URI</p><p className="font-mono text-xs break-all">{dataUri.slice(0, 180)}{dataUri.length > 180 ? '…' : ''}</p></div>
              <pre role="region" aria-label="Base64 output" tabIndex={0} className="max-h-[28rem] overflow-auto rounded-xl border border-border bg-background/60 p-3 font-mono text-xs leading-relaxed break-all whitespace-pre-wrap">{base64}</pre>
            </div>
          )) : decodedInfo ? (
            <div className="space-y-3"><div className="rounded-xl border border-emerald-500/25 bg-emerald-500/8 p-3 text-sm">{formatBytes(decodedInfo.bytes.byteLength)} · {decodedInfo.mime}</div><div className="flex flex-wrap gap-2"><CopyButton value={decodedBase64} label="Copy Base64" /><DownloadButton data={decodedBlob} filename={decodedName} label="Download file" /></div>{decodedInfo.mime.startsWith('image/') ? (
              /* eslint-disable-next-line @next/next/no-img-element -- Preview is a client-side data URI from a local file; next/image cannot optimize data URLs. */
              <img alt="Decoded preview" className="max-h-64 rounded-xl border border-border object-contain" src={makeDataUri(decodedInfo.mime, decodedBase64)} />
            ) : null}</div>
          ) : <EmptyState>Paste Base64 or a data URI, then press Decode.</EmptyState>}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
