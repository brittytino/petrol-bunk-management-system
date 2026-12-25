import { useState } from 'react';
import { api, useAction, useApi } from '@/lib/api';
import { dateTime, signedMoney } from '@/lib/format';
import { Button, Card, Empty, Figure, Figures, Load, PageHeader, buttonClass } from '@/ui';

interface Info { uptimeSeconds: number; nodeVersion: string; timezone: string; liveConnections: number; databaseBytes: number; freeBytes: number; backupKeep: number; webhookConfigured: boolean; backups: { name: string; size: number; createdAt: string }[] }
interface LogEntry { id: number; action: string; detail: Record<string, unknown>; userName: string | null; ip: string | null; createdAt: string }

const size = (bytes: number) => (bytes > 1e9 ? `${(bytes / 1e9).toFixed(1)} GB` : bytes > 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.ceil(bytes / 1e3)} KB`);
const uptime = (s: number) => (s >= 86_400 ? `${Math.floor(s / 86_400)} days` : s >= 3600 ? `${Math.floor(s / 3600)} hours` : `${Math.floor(s / 60)} minutes`);
const words = (action: string) => { const text = action.replace(/[._]/g, ' '); return text[0].toUpperCase() + text.slice(1); };
const moneyKeys = new Set(['amount', 'total', 'price', 'from', 'to', 'openingCash', 'expectedCash', 'difference', 'limit', 'commission']);
const qtyKeys = new Set(['qty', 'measured', 'variance']);
const value = (k: string, v: unknown) => {
  if (typeof v === 'number' && moneyKeys.has(k)) return signedMoney(v).replace('+', '');
  if (typeof v === 'number' && qtyKeys.has(k)) return (v / 1000).toLocaleString('en-IN');
  return v === true ? 'yes' : v === false ? 'no' : String(v);
};
const detail = (d: Record<string, unknown>) => Object.entries(d).filter(([, v]) => v !== null && v !== '' && typeof v !== 'object')
  .map(([k, v]) => `${k.replace(/([A-Z])/g, ' $1').toLowerCase()}: ${value(k, v)}`).join(', ');

export function System() {
  const info = useApi<Info>('/system');
  const [before, setBefore] = useState<number | null>(null);
  const log = useApi<LogEntry[]>(`/system/audit${before ? `?before=${before}` : ''}`, { placeholderData: (d) => d });
  const backup = useAction(() => api.post('/system/backups'), { done: 'Backup saved' });
  return (
    <>
      <PageHeader title="Backups and log"><Button busy={backup.isPending} onClick={() => backup.mutate()}>Back up now</Button></PageHeader>
      <Load query={info}>{(s) => (
        <div className="mb-4 grid items-start gap-4 lg:grid-cols-[1.6fr_1fr]">
          <Card title="Backups" flush>
            <p className="border-b border-line p-4 text-ink-2">Made every day and kept for the last {s.backupKeep}. They sit on this same server, so download one to a phone or USB stick each week.</p>
            {s.backups.length ? <table className="table"><thead><tr><th>Made</th><th className="r">Size</th><th /></tr></thead><tbody>{s.backups.map((b) => <tr key={b.name}><td>{dateTime(b.createdAt)}</td><td className="r">{size(b.size)}</td><td className="r"><a className={buttonClass('ghost', 'sm')} href={`/api/system/backups/${b.name}`} download>Download</a></td></tr>)}</tbody></table> : <Empty title="No backups yet" />}
          </Card>
          <Card title="Server"><Figures>
            <Figure label="Running for">{uptime(s.uptimeSeconds)}</Figure><Figure label="Database">{size(s.databaseBytes)}</Figure><Figure label="Free disk">{size(s.freeBytes)}</Figure><Figure label="Screens connected">{s.liveConnections}</Figure><Figure label="Time zone">{s.timezone}</Figure><Figure label="SMS or WhatsApp gateway">{s.webhookConfigured ? 'Connected' : 'Not set'}</Figure><Figure label="Node.js">{s.nodeVersion}</Figure>
          </Figures></Card>
        </div>
      )}</Load>
      <Load query={log}>{(rows) => (
        <Card title="Activity log" flush>{rows.length ? <table className="table"><thead><tr><th>When</th><th>Who</th><th>What</th><th>Details</th></tr></thead><tbody>{rows.map((e) => <tr key={e.id}><td className="whitespace-nowrap">{dateTime(e.createdAt)}</td><td>{e.userName ?? 'Server'}</td><td className="whitespace-nowrap">{words(e.action)}</td><td className="min-w-64 text-ink-2">{detail(e.detail)}</td></tr>)}</tbody></table> : <Empty title="Nothing older" />}
          <div className="flex gap-2 border-t border-line p-3">{before && <Button size="sm" variant="secondary" onClick={() => setBefore(null)}>Latest</Button>}{rows.length === 100 && <Button size="sm" variant="secondary" onClick={() => setBefore(rows.at(-1)!.id)}>Older</Button>}</div></Card>
      )}</Load>
    </>
  );
}
