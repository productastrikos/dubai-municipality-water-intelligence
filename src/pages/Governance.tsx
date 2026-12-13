import { useMemo, useState } from 'react';
import { ArrowRight, Lock } from 'lucide-react';
import { PageFrame } from './common';
import { BarBox, LineBox } from '../components/charts';
import { Bar, Chip, Countdown, DownloadBtn, LevelChip, Panel, SevChip } from '../components/ui';
import { fmtDT } from '../data/sim';
import { ROLES, roleOf } from '../data/types';
import { canApprove, escalateTo, pendingByLevel, useStore } from '../store';
import { advVisible } from '../lib/scope';
import { useKpi } from '../lib/hooks';
import type { DocSpec } from '../lib/doc';

const MODELS = [
  { m: 'Pump failure', n: 41, ok: 36 }, { m: 'Blockage', n: 27, ok: 21 }, { m: 'Overflow risk', n: 22, ok: 19 }, { m: 'Compliance risk', n: 14, ok: 12 }, { m: 'TSE balance', n: 19, ok: 17 },
];
const WEEKS = ['W-7', 'W-6', 'W-5', 'W-4', 'W-3', 'W-2', 'W-1', 'This wk'];
const PREC = [84.1, 85.2, 86.9, 88.4, 87.6, 87.1, 86.8, 86.4];

export function Governance() {
  const advisories = useStore(s => s.advisories); const audit = useStore(s => s.audit); const role = useStore(s => s.role); const openAdv = useStore(s => s.openAdv); const openStudio = useStore(s => s.openStudio);
  const [roleF, setRoleF] = useState('all'); const [q, setQ] = useState('');
  const visible = useMemo(() => advisories.filter(a => advVisible(role, a)), [advisories, role]);
  const pend = pendingByLevel(visible);
  const queue = useMemo(() => visible.filter(a => a.status === 'open' && a.stage <= 1).sort((a, b) => b.routedTo - a.routedTo || a.sev.localeCompare(b.sev)), [visible]);
  const rows = useMemo(() => audit.filter(e => (roleF === 'all' || e.role === roleF) && (!q || `${e.action} ${e.target} ${e.reason}`.toLowerCase().includes(q.toLowerCase()))), [audit, roleF, q]);
  const ttd = useKpi('gov.ttd'); void ttd;
  const verified = MODELS.reduce((a, m) => a + m.ok, 0), total = MODELS.reduce((a, m) => a + m.n, 0);

  const below = (
    <div className="grid-3">
      <Panel title="Pending approvals by level" eyebrow="Where each advisory is routed"><BarBox height={210} data={pend.map((v, i) => ({ name: `${roleOf((i + 1) as 1).short} ${roleOf((i + 1) as 1).name}`.replace('Plant Manager', 'Plant Mgr'), value: v, tone: v >= 4 ? 'bad' as const : v >= 2 ? 'warn' as const : 'ok' as const }))} ariaLabel="Pending approvals by level" fmt={v => String(Math.round(v))} /></Panel>
      <Panel title="Median time to decision" eyebrow="minutes · by level · target 12"><BarBox height={210} data={[{ name: 'L1', value: 6, tone: 'ok' }, { name: 'L2', value: 14, tone: 'warn' }, { name: 'L3', value: 31, tone: 'bad' }, { name: 'L4', value: 38, tone: 'bad' }]} refLine={{ y: 12, label: '12 min target', tone: 'warn' }} ariaLabel="Median time to decision by approval level" fmt={v => `${Math.round(v)}`} /></Panel>
      <Panel title="Prediction precision, weekly" eyebrow="% · verified outcomes only · target 85%"><LineBox labels={WEEKS} series={[{ name: 'Precision', values: PREC }]} height={210} interval={0} fmt={v => `${v.toFixed(0)}%`} refs={[{ y: 85, label: '85% target', tone: 'warn' }]} ariaLabel="Weekly prediction precision" domain={[70, 95]} /></Panel>
    </div>
  );
  const dl = () => { const spec: DocSpec = { product: 'Water Infrastructure Intelligence', title: 'Audit trail', slug: 'dubai-municipality_audit-trail', subtitle: 'Every approval, escalation, rejection and export', filters: [], sections: [{ type: 'table', title: 'Audit log', cols: ['Time', 'Role', 'Action', 'Target', 'Reason'], rows: rows.map(e => [fmtDT(e.t), e.role, e.action, e.target, e.reason]) }] }; openStudio(spec); };

  return (
    <PageFrame page="gov" below={below} belowTitle="Decisions and accuracy" mapCaption="Assets with an advisory waiting for a decision are marked with a dashed ring.">
      <Panel flush title="Approvals queue" eyebrow="Open advisories waiting for a decision" actions={role === 1 ? <span className="lock-note"><Lock size={12} /> Read-only for your role</span> : <span style={{ fontSize: 11, color: 'var(--app-text-muted)' }}>Viewing as {roleOf(role).name}: you can approve up to {roleOf(role).short}</span>}>
        <div className="table-wrap tall" style={{ maxHeight: 420 }}>
          <table className="app-table"><thead><tr><th>Advisory</th><th>Severity</th><th>Asset</th><th>Solution</th><th>Min approval</th><th>Routed to</th><th>Auto-escalation</th><th>Your options</th><th /></tr></thead>
            <tbody>{queue.map(a => { const ok = canApprove(role, a); const nx = escalateTo(role, a); return (
              <tr key={a.id} className={a.sev === 'S1' ? 'row-urgent' : ''}><td className="mono">{a.id}</td><td><SevChip sev={a.sev} /></td><td><b>{a.asset}</b></td><td style={{ maxWidth: 300 }}>{a.solution}</td><td><LevelChip level={a.level} /></td>
                <td><Chip tone="accent">{roleOf(a.routedTo).short} · {roleOf(a.routedTo).name}</Chip></td>
                <td>{a.sev === 'S1' && a.escalateAt && a.routedTo < 4 ? <span className="tone-danger"><Countdown until={a.escalateAt} /> → {roleOf((a.routedTo + 1) as 1).short}</span> : <span className="cell-sub">—</span>}</td>
                <td>{role === 1 ? <span className="lock-note"><Lock size={12} /> Read-only</span> : ok ? <Chip tone="success">Approve</Chip> : <Chip tone="neutral"><Lock size={10} /> Needs {roleOf(a.level).short} · escalate to {nx ? roleOf(nx).name : '—'}</Chip>}</td>
                <td><button className="app-control-btn btn-sm" onClick={() => openAdv(a.id)}>{role === 1 ? 'View' : 'Decide'} <ArrowRight size={12} /></button></td></tr>); })}
              {queue.length === 0 && <tr><td colSpan={9} className="app-empty">No approvals waiting.</td></tr>}</tbody></table>
        </div>
        <div className="kpi-note" style={{ padding: '8px 18px 14px' }}>Chain: {ROLES.map(r => `${r.name} (${r.short})`).join(' → ')}. Escalation moves one level at a time; critical items auto-escalate when the countdown ends.</div>
      </Panel>

      <div className="split-wide">
        <Panel flush title="Audit log" eyebrow="Every action: role, time and reason" actions={<><input className="app-input" aria-label="Search the audit log" placeholder="Search…" style={{ width: 150, height: 28 }} value={q} onChange={e => setQ(e.target.value)} />
          <select className="app-select select-sm" aria-label="Filter by role" value={roleF} onChange={e => setRoleF(e.target.value)}><option value="all">All roles</option>{['Operator', 'Supervisor', 'Plant Manager', 'Director', 'Platform', 'AI Engine'].map(r => <option key={r}>{r}</option>)}</select><DownloadBtn icon label="audit log" onClick={dl} /></>}>
          <div className="table-wrap tall" style={{ maxHeight: 420 }}>
            <table className="app-table compact"><thead><tr><th>Time</th><th>Role</th><th>Action</th><th>Target</th><th>Reason</th></tr></thead>
              <tbody>{rows.map(e => <tr key={e.id}><td style={{ whiteSpace: 'nowrap' }}>{fmtDT(e.t)}</td><td><Chip tone={e.role === 'AI Engine' || e.role === 'Platform' ? 'ai' : 'neutral'}>{e.role}</Chip></td><td><b>{e.action}</b></td><td>{e.advId ? <button className="link-btn" onClick={() => openAdv(e.advId!)}>{e.target}</button> : e.target}</td><td style={{ maxWidth: 320 }}>{e.reason}</td></tr>)}
                {rows.length === 0 && <tr><td colSpan={5} className="app-empty">No matching entries.</td></tr>}</tbody></table>
          </div>
        </Panel>
        <Panel title="AI accuracy" eyebrow="Verified outcomes only · unverified predictions are excluded">
          <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))', marginBottom: 10 }}>
            <div className="stat"><div className="stat-label">Precision</div><div className="stat-value">{((verified / total) * 100).toFixed(1)}%</div><div className="stat-sub">{verified} of {total} verified</div></div>
            <div className="stat"><div className="stat-label">Awaiting outcome</div><div className="stat-value">{advisories.filter(a => a.status === 'open' && a.stage === 3).length + 6}</div><div className="stat-sub">excluded for now</div></div>
            <div className="stat"><div className="stat-label">False alarms</div><div className="stat-value">{total - verified}</div><div className="stat-sub">30 days</div></div>
          </div>
          <table className="app-table compact"><thead><tr><th>Model</th><th className="numeric">Verified</th><th className="numeric">Correct</th><th>Precision</th></tr></thead>
            <tbody>{MODELS.map(m => { const p = (m.ok / m.n) * 100; return <tr key={m.m}><td>{m.m}</td><td className="numeric">{m.n}</td><td className="numeric">{m.ok}</td><td style={{ minWidth: 110 }}><div style={{ display: 'flex', gap: 6, alignItems: 'center' }}><span style={{ flex: 1 }}><Bar value={p} tone={p >= 85 ? 'success' : p >= 75 ? 'warning' : 'danger'} /></span><b className="astk-numeric">{p.toFixed(0)}%</b></div></td></tr>; })}</tbody></table>
          <div className="kpi-note">Outcomes are verified from SCADA read-back or work-order findings. Blockage precision (78%) is below target; a recalibration advisory is open.</div>
        </Panel>
      </div>
    </PageFrame>
  );
}
