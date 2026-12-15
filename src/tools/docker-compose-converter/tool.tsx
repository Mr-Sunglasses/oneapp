'use client';

import { useState } from 'react';
import meta from './meta';
import { dockerRunToCompose } from './logic';
import { useDebouncedValue } from '@/lib/client/hooks';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel, EmptyState } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { DownloadButton } from '@/components/tool/DownloadButton';
import { ShareButton } from '@/components/tool/ShareButton';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';

const EXAMPLE = 'docker run -d --name web -p 8080:80 -v /srv/site:/usr/share/nginx/html:ro -e TZ=UTC --restart unless-stopped nginx:alpine';

export default function DockerComposeConverterTool() {
  const [command, setCommand] = useState(EXAMPLE);
  const debounced = useDebouncedValue(command, 200);
  const result = dockerRunToCompose(debounced);

  return (
    <ToolShell meta={meta} actions={<><CopyButton value={result.ok ? result.yaml : ''} label="Copy YAML" /><DownloadButton data={result.ok ? result.yaml : null} filename="compose.yaml" label="Download" /><ShareButton title="Compose service" text={result.ok ? result.yaml : undefined} label="Share" /></>}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Field label="docker run command" htmlFor="docker-command" hint="Common flags are mapped. Unknown options stop conversion with a clear message rather than producing wrong YAML.">
            <Textarea id="docker-command" value={command} onChange={(event) => setCommand(event.target.value)} rows={8} autoCapitalize="off" autoCorrect="off" spellCheck={false} className="font-mono text-sm" />
          </Field>
          <div className="mt-2 flex flex-wrap gap-2"><Button variant="ghost" onClick={() => setCommand(EXAMPLE)}>Load example</Button><Button variant="ghost" onClick={() => setCommand('')}>Clear</Button></div>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Compose service" actions={result.ok ? <Badge tone={result.warnings.length ? 'warning' : 'success'}>{result.warnings.length ? `${result.warnings.length} note(s)` : 'Converted'}</Badge> : null}>
          {!command.trim() ? <EmptyState>Paste a docker run command to see the Compose service.</EmptyState> : !result.ok ? (
            <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">{result.error}</div>
          ) : (
            <div className="space-y-3">
              <pre role="region" aria-label="Generated Compose YAML" tabIndex={0} className="max-h-[34rem] overflow-auto rounded-xl border border-border bg-background/60 p-4 font-mono text-[13px] leading-relaxed whitespace-pre outline-none focus-visible:ring-2 focus-visible:ring-ring">{result.yaml}</pre>
              {result.warnings.map((warning) => <p key={warning} className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-xs text-amber-900 dark:text-amber-200">{warning}</p>)}
              <p className="text-xs leading-relaxed text-muted-foreground">Review the generated file before use. Named volumes should be declared at the top level, and secrets in -e should move to an env_file or Docker secret.</p>
            </div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
