'use client';

import { useState } from 'react';
import meta from './meta';
import { calculateSubnet } from './logic';
import { ToolShell } from '@/components/tool/ToolShell';
import { OutputPanel } from '@/components/tool/OutputPanel';
import { CopyButton } from '@/components/tool/CopyButton';
import { Input } from '@/components/ui/input';
import { Field } from '@/components/ui/label';

export default function SubnetCalculatorTool() {
  const [input, setInput] = useState('192.168.1.10/24');
  const result = calculateSubnet(input);
  const rows = result.ok ? [
    ['Network', result.network], ['CIDR', result.cidr], ['Subnet mask', result.mask], ['First host', result.firstHost], ['Last host', result.lastHost],
    ...(result.broadcast ? [['Broadcast', result.broadcast]] : []), ['Total addresses', result.totalAddresses], ['Usable hosts', result.usableHosts], ['Version', `IPv${result.version}`],
  ] : [];
  const summary = rows.map(([label, value]) => `${label}: ${value}`).join('\n');

  return (
    <ToolShell meta={meta} actions={<><CopyButton value={summary} label="Copy all" /></>}>
      <div className="min-w-0 space-y-4">
        <section className="rounded-xl border border-border bg-card p-4">
          <Field label="IP address with prefix" htmlFor="subnet-input" hint="Examples: 192.168.1.10/24, 10.0.0.0/8, 2001:db8::1/32."><Input id="subnet-input" value={input} onChange={(event) => setInput(event.target.value)} placeholder="192.168.1.10/24" autoCapitalize="off" autoCorrect="off" spellCheck={false} className="font-mono" /></Field>
        </section>
      </div>
      <div className="min-w-0">
        <OutputPanel title="Subnet details">
          {!result.ok ? <div role="alert" className="rounded-xl border border-destructive/30 bg-destructive/8 p-4 text-sm text-destructive">{result.error}</div> : (
            <div className="space-y-2">{rows.map(([label, value]) => <div key={label} className="flex min-w-0 items-center gap-2 rounded-xl border border-border bg-background/60 px-3 py-2.5"><span className="w-28 shrink-0 text-xs font-semibold text-muted-foreground">{label}</span><code className="min-w-0 flex-1 font-mono text-sm break-all">{value}</code><CopyButton value={value} iconOnly variant="ghost" label={`Copy ${label}`} /></div>)}</div>
          )}
        </OutputPanel>
      </div>
    </ToolShell>
  );
}
