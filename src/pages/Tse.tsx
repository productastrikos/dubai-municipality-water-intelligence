import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Droplet, Gauge } from 'lucide-react';
import { PageFrame } from './common';
import { BarBox, LineBox } from '../components/charts';
import { Bar, Chip, LevelChip, Panel, SevChip } from '../components/ui';
import { IPS, PRESSURE_BAND, ZONES, fmtDec, fmtInt } from '../data/sim';
import { openFor, useStore } from '../store';
import { WIN_TXT } from '../lib/tse';
import { useTse } from '../lib/hooks';
import { BalanceControl } from '../components/UseCases';

const covTone = (c: number) => (c >= 95 ? 'success' : c >= 85 ? 'warning' : 'danger');

export function Tse() {
  const role = useStore(s => s.role); const advisories = useStore(s => s.advisories); const sector = useStore(s => s.sector); const openAdv = useStore(s => s.openAdv);
  const [zone, setZone] = useState('Z4');
  const tse = useTse(); const model = tse.model; const openUc = useStore(s => s.openUc);
  const labels = useMemo(() => Array.from({ length: 48 }, (_, i) => `${new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Dubai' }).format(new Date(Date.now() + i * 3600000))}:00`), []);
  const z = model.find(m => m.id === zone)!; const zc = ZONES.find(x => x.id === zone)!;
  const net = useMemo(() => ({ demand: labels.map((_, i) => model.reduce((a, m) => a + m.demand[i], 0)), supply: labels.map((_, i) => model.reduce((a, m) => a + m.supply[i], 0)) }), [model, labels]);
  const press = model.map(m => ({ ...m, out: m.pBar < PRESSURE_BAND[0] || m.pBar > PRESSURE_BAND[1] }));
  const resched = openFor(advisories, 'tse', sector, role).filter(a => a.category === 'TSE balance');
  const ipsOf = (id: string) => IPS.filter(i => i.zone === id).map(i => i.name).join(', ');

  const below = (
    <div className="grid-3">
      <Panel title="Network supply vs demand, next 48 h" eyebrow="m³/h · all six zones"><LineBox labels={labels} interval={5} fmt={v => fmtInt(v)} ariaLabel="Network TSE supply against irrigation demand for the next 48 hours" series={[{ name: 'Demand', values: net.demand, color: 'var(--app-warning)' }, { name: 'Supply', values: net.supply }]} />
        <div className="chart-legend" style={{ marginTop: 6 }}><span><i className="sw-line" style={{ borderColor: 'var(--app-warning)' }} />Demand</span><span><i className="sw-line" style={{ borderColor: 'var(--app-series-1)' }} />Supply</span></div></Panel>
      <Panel title="Coverage by zone, 48 h" eyebrow="% of demand met · amber below 95%, red below 85%"><BarBox horizontal height={210} domainMax={100} data={model.map(m => ({ name: m.id, value: Math.round(m.cover), tone: m.cover >= 95 ? 'ok' as const : m.cover >= 85 ? 'warn' as const : 'bad' as const }))} refLine={{ y: 95, label: '95%', tone: 'warn' }} fmt={v => `${Math.round(v)}%`} ariaLabel="TSE coverage by zone" /></Panel>
      <Panel title="Pressure by zone" eyebrow={`bar · band ${PRESSURE_BAND[0]}–${PRESSURE_BAND[1]}`}><BarBox height={210} domainMax={7} data={model.map(m => ({ name: m.id, value: m.pBar, tone: m.pBar < PRESSURE_BAND[0] || m.pBar > PRESSURE_BAND[1] ? 'bad' as const : 'ok' as const }))} refLine={{ y: PRESSURE_BAND[1], label: '5.5 bar', tone: 'warn' }} fmt={v => fmtDec(v, 1)} ariaLabel="Mean pressure by zone against the 3.5 to 5.5 bar band" /></Panel>
    </div>
  );

  return (
    <PageFrame page="tse" below={below} belowTitle="Supply, demand and pressure" mapCaption="Irrigation pump stations, TSE valve chambers and the plants that supply them.">
      <Panel title="Plant-to-irrigation balancing" eyebrow="STP output → zone supply · one shared model" actions={<button className="app-ai-btn" onClick={() => openUc('balance')}>Open full use case <ArrowRight size={11} /></button>}>
        <BalanceControl tse={tse} />
      </Panel>

      <Panel flush title="Zone supply vs demand" eyebrow="Next 48 h · forecast TSE supply against weather-driven irrigation demand"
        actions={<div className="app-fsel"><span>Zone</span><select aria-label="Zone for chart" value={zone} onChange={e => setZone(e.target.value)}>{ZONES.map(x => <option key={x.id} value={x.id}>{x.id} · {x.name}</option>)}</select></div>}>
        <div className="split-wide" style={{ padding: '12px 18px 0', alignItems: 'stretch' }}>
          <div><div className="sub-h" style={{ marginTop: 0 }}>{zc.name} · irrigation window {WIN_TXT(zone)} · heat factor {zc.heat}</div>
            <LineBox labels={labels} interval={5} height={230} fmt={v => fmtInt(v)} ariaLabel={`${zc.name} supply and demand for the next 48 hours`} series={[{ name: 'Demand', values: z.demand, color: 'var(--app-warning)' }, { name: 'Supply', values: z.supply }]} /></div>
          <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(2, minmax(0,1fr))', alignContent: 'start' }}>
            <div className="stat"><div className="stat-label">Coverage 48 h</div><div className="stat-value" style={{ color: `var(--app-${covTone(z.cover)})` }}>{fmtDec(z.cover, 1)}%</div><div className="stat-sub">of forecast demand</div></div>
            <div className="stat"><div className="stat-label">Reservoir</div><div className="stat-value">{z.res}%</div><div className="stat-sub">{ipsOf(zone)}</div></div>
            <div className="stat"><div className="stat-label">Pressure</div><div className="stat-value">{fmtDec(z.pBar, 1)} bar</div><div className="stat-sub">band 3.5–5.5</div></div>
            <div className="stat"><div className="stat-label">Losses</div><div className="stat-value">{fmtInt(z.loss)}<span style={{ fontSize: 11 }}> m³/h</span></div><div className="stat-sub">{fmtDec(z.eff, 1)}% delivered</div></div>
          </div>
        </div>
        <div className="table-wrap" style={{ marginTop: 8 }}><table className="app-table"><thead><tr><th>Zone</th><th className="numeric">Demand 48 h (m³)</th><th className="numeric">Supply 48 h (m³)</th><th>Coverage</th><th className="numeric">Reservoir</th><th className="numeric">Pressure (bar)</th><th className="numeric">Efficiency</th><th className="numeric">Losses (m³/h)</th></tr></thead>
          <tbody>{model.map(m => (
            <tr key={m.id} className={`is-clickable ${m.cover < 85 ? 'row-urgent' : m.cover < 95 ? 'row-warn' : ''}`} onClick={() => setZone(m.id)}><td><b>{m.id}</b> · {m.name}</td><td className="numeric">{fmtInt(m.demandTot)}</td><td className="numeric">{fmtInt(m.supplyTot)}</td>
              <td style={{ minWidth: 150 }}><div style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span style={{ flex: 1 }}><Bar value={m.cover} tone={covTone(m.cover) as 'success'} /></span><Chip tone={covTone(m.cover) as 'success'}>{fmtDec(m.cover, 0)}%</Chip></div></td>
              <td className="numeric">{m.res}%</td><td className="numeric" style={{ color: m.pBar < PRESSURE_BAND[0] || m.pBar > PRESSURE_BAND[1] ? 'var(--app-danger)' : undefined }}><b>{fmtDec(m.pBar, 1)}</b></td><td className="numeric">{fmtDec(m.eff, 1)}%</td><td className="numeric">{fmtInt(m.loss)}</td></tr>))}</tbody></table></div>
      </Panel>

      <div className="grid-2">
        <Panel title="Pressure anomalies" eyebrow={`Zones outside ${PRESSURE_BAND[0]}–${PRESSURE_BAND[1]} bar`}>
          <ul className="list-plain">{press.filter(p => p.out).map(p => (
            <li key={p.id}><div className="queue-item tone-warning" style={{ padding: '10px 0' }}><Gauge size={16} className={p.pBar < PRESSURE_BAND[0] ? 'tone-danger' : 'tone-warning'} /><div className="main"><div className="t">{p.id} · {p.name}: {fmtDec(p.pBar, 1)} bar {p.pBar < PRESSURE_BAND[0] ? '(low)' : '(high)'}</div><div className="m">{p.id === 'Z5' ? 'Leak signature near valve chamber CH-07 and impeller wear on Jumeirah Coastal Park PS pump P1.' : 'Emirates Rd Green Belt PS runs above the needed duty point; VFD minimum speed too high.'}</div></div><button className="link-btn" onClick={() => openAdv(p.id === 'Z5' ? 'ADV-3006' : 'ADV-3028')}>Open advisory <ArrowRight size={11} style={{ verticalAlign: -1 }} /></button></div></li>))}
            {press.filter(p => p.out).length === 0 && <li className="app-empty">All zones are inside the pressure band.</li>}</ul>
        </Panel>
        <Panel title="Loss anomalies" eyebrow="Supplied minus delivered, against baseline">
          <ul className="list-plain">
            {[{ id: 'Z2', t: 'Night flow +310 m³/h against baseline', m: 'Stable pressure with rising night inflow indicates a distributed leak in Zone Z2 mains.', adv: 'ADV-3027' }, { id: 'Z5', t: 'About +90 m³/h lost near CH-07', m: 'Acoustic sensor at CH-07 reports a leak signature on the coastal main.', adv: 'ADV-3006' }, { id: 'Z4', t: 'Reservoir draw 12% above metered delivery', m: 'Check meter drift at Mushrif Park PS before treating as a leak.', adv: 'ADV-3007' }].map(l => (
              <li key={l.id}><div className="queue-item tone-info" style={{ padding: '10px 0' }}><Droplet size={16} className="tone-info" /><div className="main"><div className="t">{l.id} · {l.t}</div><div className="m">{l.m}</div></div><button className="link-btn" onClick={() => openAdv(l.adv)}>Open advisory <ArrowRight size={11} style={{ verticalAlign: -1 }} /></button></div></li>))}
          </ul>
        </Panel>
      </div>

      <Panel flush title="Reschedule advisories" eyebrow="Irrigation window changes · applied by operators in SCADA after approval">
        <div className="table-wrap"><table className="app-table"><thead><tr><th>Zone</th><th>Current window</th><th>Recommended window</th><th>Reason</th><th>Min approval</th><th /></tr></thead>
          <tbody>
            <tr><td><b>Z4 · Al Khawaneej – Mushrif</b></td><td>{WIN_TXT('Z4')}</td><td><b>02:00–04:30</b></td><td>Low reservoir and heat factor 1.22; avoids overlap with Z3 on the same main</td><td><LevelChip level={3} /></td><td><button className="app-ai-btn" onClick={() => openAdv('ADV-3007')}>Review <ArrowRight size={11} /></button></td></tr>
            <tr><td><b>Z3 · Mirdif – Al Warqa</b></td><td>{WIN_TXT('Z3')} and 14:00–15:30</td><td><b>04:30 start; afternoon cycle to 22:00</b></td><td>Smooths draw with Z4; moves afternoon cycle out of the peak tariff band (saving AED 5,400/month)</td><td><LevelChip level={3} /></td><td><button className="app-ai-btn" onClick={() => openAdv('ADV-3030')}>Review <ArrowRight size={11} /></button></td></tr>
          </tbody></table></div>
        {resched.length > 0 && <div style={{ padding: '10px 18px 14px', display: 'flex', gap: 8, flexWrap: 'wrap' }}>{resched.map(a => <button key={a.id} className="app-control-btn btn-sm" onClick={() => openAdv(a.id)}><SevChip sev={a.sev} /> {a.id} · {a.asset}</button>)}</div>}
        <div className="kpi-note" style={{ padding: '0 18px 14px' }}><AlertTriangle size={10} style={{ verticalAlign: -1 }} /> Schedule changes are made by operators in SCADA once approved. The platform then checks that the new window was followed and that coverage improved.</div>
      </Panel>
    </PageFrame>
  );
}
