import { Fragment, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import { PageFrame } from './common';
import { BarBox } from '../components/charts';
import { Bar, Chip, DownloadBtn, Panel } from '../components/ui';
import { EQUIP as ALL_EQUIP, SPS as ALL_SPS, availOf, pumpsOf, fmtDec } from '../data/sim';
import { stationInScope } from '../lib/scope';
import { useStore } from '../store';
import type { DocSpec } from '../lib/doc';

const addDays = (n: number) => new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', timeZone: 'Asia/Dubai' }).format(new Date(Date.now() + n * 86400000));
const healthTone = (h: number) => (h < 55 ? 'danger' : h < 75 ? 'warning' : 'success');

export function Diagnostics() {
  const role = useStore(s => s.role);
  const EQUIP = useMemo(() => ALL_EQUIP.filter(e => stationInScope(role, e.stationId)), [role]); const SPS = useMemo(() => ALL_SPS.filter(s => stationInScope(role, s.id)), [role]);
  const sector = useStore(s => s.sector); const openAdv = useStore(s => s.openAdv); const openStudio = useStore(s => s.openStudio);
  const [sort, setSort] = useState<{ k: 'health' | 'degr' | 'rul' | 'conf'; dir: 1 | -1 }>({ k: 'rul', dir: 1 }); const [open, setOpen] = useState<string | null>('SPS-02');
  const rows = useMemo(() => EQUIP.filter(e => sector === 'all' || (sector === 'tse' ? e.stationId.startsWith('IPS') || e.stationId.startsWith('STP') : !e.stationId.startsWith('IPS'))).sort((a, b) => (a[sort.k] - b[sort.k]) * sort.dir), [sector, sort, EQUIP]);
  const th = (k: typeof sort.k, label: string, num = true) => <th className={`is-sortable ${num ? 'numeric' : ''}`} onClick={() => setSort(s => ({ k, dir: s.k === k ? (s.dir === 1 ? -1 : 1) : 1 }))} aria-sort={sort.k === k ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}>{label} {sort.k === k ? (sort.dir === 1 ? <ChevronUp size={11} style={{ verticalAlign: -2 }} className="tone-accent" /> : <ChevronDown size={11} style={{ verticalAlign: -2 }} className="tone-accent" />) : <ChevronDown size={11} style={{ verticalAlign: -2, opacity: 0.4 }} />}</th>;

  const byStation = useMemo(() => SPS.map(s => ({ name: s.name.replace(' PS', ''), value: Number((EQUIP.filter(e => e.stationId === s.id).reduce((a, e) => a + e.degr, 0) / Math.max(1, EQUIP.filter(e => e.stationId === s.id).length) || 0).toFixed(1)) })).filter(x => x.value > 0).map(x => ({ ...x, tone: (x.value > 12 ? 'bad' : x.value > 8 ? 'warn' : 'ok') as 'bad' | 'warn' | 'ok' })).sort((a, b) => b.value - a.value), []);
  const rulBars = useMemo(() => [...EQUIP].sort((a, b) => a.rul - b.rul).slice(0, 8).map(e => ({ name: `${e.station.replace(' PS', '').slice(0, 14)} ${e.name.replace('Pump ', '').replace('Booster pump ', 'B')}`, value: e.rul, tone: (e.rul < 10 ? 'bad' : e.rul < 30 ? 'warn' : 'ok') as 'bad' | 'warn' | 'ok' })), []);
  const bands = [{ n: 'Critical (< 55)', c: EQUIP.filter(e => e.health < 55).length, tone: 'danger' }, { n: 'Watch (55–74)', c: EQUIP.filter(e => e.health >= 55 && e.health < 75).length, tone: 'warning' }, { n: 'Healthy (≥ 75)', c: EQUIP.filter(e => e.health >= 75).length, tone: 'success' }];

  const below = (
    <div className="grid-3">
      <Panel title="Average degradation by station" eyebrow="% vs baseline · monitored pumps and drives"><BarBox horizontal data={byStation.slice(0, 8)} height={230} fmt={v => `${v}%`} ariaLabel="Average efficiency degradation by station" /></Panel>
      <Panel title="Lowest remaining useful life" eyebrow="days · 8 assets"><BarBox horizontal data={rulBars} height={230} fmt={v => `${v} d`} refLine={{ y: 30, label: '30 d', tone: 'warn' }} ariaLabel="Remaining useful life of the eight lowest assets" /></Panel>
      <Panel title="Equipment health status" eyebrow={`${EQUIP.length} monitored assets`}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12, paddingTop: 4 }}>{bands.map(b => <div key={b.n}><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}><b>{b.n}</b><span className="astk-numeric">{b.c}</span></div><Bar value={(b.c / EQUIP.length) * 100} tone={b.tone as 'danger'} /></div>)}
          <div className="kpi-note" style={{ margin: 0 }}>Health score 0–100 from vibration, temperature, power-per-flow and age.</div></div>
      </Panel>
    </div>
  );
  const dl = () => { const spec: DocSpec = { product: 'Water Infrastructure Intelligence', title: 'Equipment diagnostic matrix', slug: 'dubai-municipality_equipment-matrix', subtitle: 'Health, degradation, remaining useful life and predicted failure window', filters: [], sections: [{ type: 'table', title: 'Equipment', cols: ['Asset', 'Station', 'Type', 'Health', 'Degradation %', 'RUL days', 'Failure window', 'Confidence %'], rows: rows.map(e => [e.id, e.station, e.type, e.health, e.degr, e.rul, `${addDays(e.winFrom)} – ${addDays(e.winTo)}`, e.conf]) }, { type: 'table', title: 'Pump availability by station', cols: ['Station', 'Installed', 'Available', 'Availability %'], rows: SPS.map(s => [s.name, s.n, pumpsOf(s).filter(p => p.state === 'Running' || p.state === 'Standby').length, Number(availOf(s).toFixed(0))]) }] }; openStudio(spec); };

  return (
    <PageFrame page="diag" below={below} belowTitle="Condition at a glance" mapCaption="Colour shows asset health. Dashed rings mark assets the condition model expects to degrade further.">
      <Panel flush title="Equipment diagnostic matrix" eyebrow="Health · degradation · remaining useful life · predicted failure window" actions={<DownloadBtn icon label="equipment matrix" onClick={dl} />}>
        <div className="table-wrap tall" style={{ maxHeight: 460 }}>
          <table className="app-table"><thead><tr><th>Asset</th><th>Station</th><th>Type</th>{th('health', 'Health')}{th('degr', 'Degradation')}{th('rul', 'RUL (days)')}<th>Predicted failure window</th>{th('conf', 'Confidence')}<th>Advisory</th></tr></thead>
            <tbody>{rows.map(e => (
              <tr key={e.id} className={e.rul < 10 ? 'row-urgent' : e.rul < 30 ? 'row-warn' : ''}>
                <td><b>{e.name}</b><div className="cell-sub mono">{e.id}</div></td><td>{e.station}</td><td>{e.type}</td>
                <td className="numeric" style={{ minWidth: 120 }}><div style={{ display: 'flex', alignItems: 'center', gap: 8, justifyContent: 'flex-end' }}><span style={{ width: 70 }}><Bar value={e.health} tone={healthTone(e.health)} /></span><b>{e.health}</b></div></td>
                <td className="numeric">{fmtDec(e.degr, 1)}%</td><td className="numeric"><b style={{ color: e.rul < 10 ? 'var(--app-danger)' : e.rul < 30 ? 'var(--app-warning)' : undefined }}>{e.rul}</b></td>
                <td>{addDays(e.winFrom)} – {addDays(e.winTo)}</td><td className="numeric">{e.conf}%</td>
                <td>{e.advId ? <button className="link-btn" onClick={() => openAdv(e.advId!)}>{e.advId}</button> : <span className="cell-sub">Monitoring</span>}</td></tr>))}</tbody></table>
        </div>
      </Panel>

      <Panel flush title="Pump availability by station" eyebrow="Drill-down · running or healthy standby pumps ÷ installed">
        <div className="table-wrap tall" style={{ maxHeight: 420 }}>
          <table className="app-table"><thead><tr><th>Station</th><th className="numeric">Installed</th><th className="numeric">Available</th><th>Availability</th><th /></tr></thead>
            <tbody>{[...SPS].sort((a, b) => availOf(a) - availOf(b)).map(s => { const pumps = pumpsOf(s); const av = pumps.filter(p => p.state === 'Running' || p.state === 'Standby').length; const pct = availOf(s); const isOpen = open === s.id; return (
              <Fragment key={s.id}><tr className="is-clickable" onClick={() => setOpen(isOpen ? null : s.id)}>
                <td><b>{s.name}</b><div className="cell-sub">{s.area}</div></td><td className="numeric">{s.n}</td><td className="numeric">{av}</td>
                <td style={{ minWidth: 180 }}><div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ flex: 1 }}><Bar value={pct} tone={pct >= 98 ? 'success' : pct >= 75 ? 'warning' : 'danger'} /></span><b className="astk-numeric" style={{ width: 40, textAlign: 'right' }}>{fmtDec(pct, 0)}%</b></div></td>
                <td>{isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}</td></tr>
                {isOpen && <tr className="row-expand"><td colSpan={5}><div className="pump-grid">{pumps.map(p => <span key={p.id} className={`pump-dot pd-${p.state}`}>{p.id} · {p.state}</span>)}</div></td></tr>}</Fragment>); })}</tbody></table>
        </div>
        <div className="kpi-note" style={{ padding: '8px 18px 14px' }}>Pump availability is shown per station here; the network-wide figure is the Critical pump availability KPI on the Navigation Hub.</div>
      </Panel>
    </PageFrame>
  );
}
