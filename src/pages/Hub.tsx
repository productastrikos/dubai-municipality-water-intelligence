import { useMemo, useState } from 'react';
import { ArrowRight, Radio, ShieldCheck } from 'lucide-react';
import { PageFrame } from './common';
import { roleScore } from '../components/Advisory';
import { BarBox, Donut, LineBox } from '../components/charts';
import { Bar, Chip, LevelChip, Panel, SevChip, Stepper, sevTone, useEvery } from '../components/ui';
import { ASSETS, EXTRA_ALARMS, PLANTS, SPS, clamp, fmtDT, fmtInt } from '../data/sim';
import { roleOf, type Alarm } from '../data/types';
import { awaitingFor, useStore } from '../store';
import { diurnal, hourLabels } from '../lib/series';
import { UseCaseStrip } from '../components/UseCases';
import { useMapOverrides } from '../lib/hooks';
import { advVisible, assetInScope, idInScope, inCluster } from '../lib/scope';

export function Hub() {
  const advisories = useStore(s => s.advisories); const sector = useStore(s => s.sector); const role = useStore(s => s.role); const openAdv = useStore(s => s.openAdv);
  const workOrders = useStore(s => s.workOrders); const act = useStore(s => s.act); const tick = useStore(s => s.tick);
  const [tab, setTab] = useState<'faults' | 'adv'>(role === 1 ? 'faults' : 'adv'); const [prevRole, setPrevRole] = useState(role);
  if (prevRole !== role) { setPrevRole(role); setTab(role === 1 ? 'faults' : 'adv'); }
  useEvery(15000);
  const map = useMapOverrides();

  const alarms: (Alarm & { prio: number })[] = useMemo(() => {
    const fromAdv: Alarm[] = advisories.filter(a => advVisible(role, a) && a.assetId && a.status === 'open' && a.stage < 4 && !a.scada.startsWith('No SCADA')).map(a => ({ id: `AL-${a.id.slice(-4)}`, t: a.alarmAt, assetId: a.assetId!, asset: a.asset, text: a.scada, sev: a.sev, scada: 'Active', advId: a.id, sector: a.sector === 'tse' ? 'tse' : 'sewer' }));
    return [...fromAdv, ...EXTRA_ALARMS.filter(a => idInScope(role, a.assetId))].filter(a => sector === 'all' || a.sector === sector).map(a => ({ ...a, prio: (a.sev === 'S1' ? 30 : a.sev === 'S2' ? 20 : 10) + (role === 1 && inCluster(a.assetId) ? 60 : 0) })).sort((a, b) => b.prio - a.prio);
  }, [advisories, sector, role]);
  const advAll = useMemo(() => awaitingFor(advisories, 'hub', sector, 4).length, [advisories, sector]);
  const alarmAll = useMemo(() => advisories.filter(a => a.assetId && a.status === 'open' && a.stage < 4 && !a.scada.startsWith('No SCADA') && (sector === 'all' || a.sector === 'both' || a.sector === sector)).length + EXTRA_ALARMS.filter(a => sector === 'all' || a.sector === sector).length, [advisories, sector]);
  const advList = useMemo(() => awaitingFor(advisories, 'hub', sector, role).sort((a, b) => roleScore(b, role) - roleScore(a, role)), [advisories, sector, role]);
  const all = useMemo(() => advisories.filter(a => a.status === 'open' && advVisible(role, a)), [advisories, role]);
  const myWork = useMemo(() => workOrders.filter(w => { const a = advisories.find(x => x.id === w.advId); return !a || advVisible(role, a); }), [workOrders, advisories, role]);
  const cols = [{ k: 1, t: 'Solution ready' }, { k: 2, t: 'Approved' }, { k: 3, t: 'In progress' }, { k: 4, t: 'Verified' }];

  // below-map data
  const labels = useMemo(() => hourLabels(24), []);
  const inflow = useMemo(() => PLANTS.map(p => ({ name: p.short, values: diurnal(p.inflow, p.inflow * 0.12, 24, p.id) })), []);
  const wells = useMemo(() => SPS.map((s, i) => { const v = clamp(s.level0 + Math.sin(tick * 0.8 + i) * 2.5, 5, 98); return { name: s.name.replace(' PS', '').replace('Jumeirah ', 'Jum. ').replace('Dubai ', ''), value: Math.round(v), tone: (v > 75 ? 'bad' : v > 60 ? 'warn' : 'ok') as 'bad' | 'warn' | 'ok' }; }), [tick]);
  const counts = useMemo(() => (['stp', 'sps', 'ips', 'manhole', 'chamber'] as const).map(t => { const l = ASSETS.filter(a => a.type === t && assetInScope(role, a)); const st = (a: typeof l[number]) => map.status[a.id] ?? a.status; return { t, h: l.filter(a => st(a) === 'healthy').length, w: l.filter(a => st(a) === 'warning').length, c: l.filter(a => st(a) === 'critical').length }; }), [map, role]);
  const tot = { h: counts.reduce((a, x) => a + x.h, 0), w: counts.reduce((a, x) => a + x.w, 0), c: counts.reduce((a, x) => a + x.c, 0) };
  const names = { stp: 'Plants', sps: 'Sewage PS', ips: 'Irrigation PS', manhole: 'Manholes', chamber: 'Chambers' };

  const below = (
    <div className="grid-3">
      <Panel title="Plant inflow, last 24 h" eyebrow="m³/h"><LineBox labels={labels} series={inflow} fmt={v => fmtInt(v)} ariaLabel="Inflow to the three plants over the last 24 hours" /><div className="chart-legend" style={{ marginTop: 6 }}>{PLANTS.map((p, i) => <span key={p.id}><i className="sw-dot" style={{ background: ['var(--app-series-1)', 'var(--app-teal)', 'var(--app-info)'][i] }} />{p.short}</span>)}</div></Panel>
      <Panel title="Wet-well level by station" eyebrow="% of depth · red above 75%"><BarBox data={wells} height={210} fmt={v => `${v}%`} refLine={{ y: 75, label: '75%', tone: 'bad' }} ariaLabel="Wet-well level by pump station" domainMax={100} name1="Level" /></Panel>
      <Panel title="Asset status counts" eyebrow={`${tot.h + tot.w + tot.c} of ${ASSETS.length} assets in your scope`}>
        <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: 12, alignItems: 'center' }}>
          <Donut ariaLabel="Asset status split" height={150} data={[{ name: 'Healthy', value: tot.h, color: 'var(--app-success)' }, { name: 'Warning', value: tot.w, color: 'var(--app-warning)' }, { name: 'Critical', value: tot.c, color: 'var(--app-danger)' }]} center={<div><div style={{ fontFamily: 'Lexend Deca', fontSize: 22, fontWeight: 700 }}>{tot.h + tot.w + tot.c}</div><div style={{ fontSize: 10, color: 'var(--app-text-faint)' }}>assets</div></div>} />
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>{counts.map(c => <div key={c.t} style={{ fontSize: 11 }}><div style={{ display: 'flex', justifyContent: 'space-between' }}><b>{names[c.t]}</b><span className="astk-numeric">{c.h}/{c.w}/{c.c}</span></div><div style={{ display: 'flex', height: 6, borderRadius: 999, overflow: 'hidden', background: 'var(--app-surface-raised)' }}><i style={{ width: `${(c.h / (c.h + c.w + c.c)) * 100}%`, background: 'var(--app-success)' }} /><i style={{ width: `${(c.w / (c.h + c.w + c.c)) * 100}%`, background: 'var(--app-warning)' }} /><i style={{ width: `${(c.c / (c.h + c.w + c.c)) * 100}%`, background: 'var(--app-danger)' }} /></div></div>)}<div className="kpi-note" style={{ margin: 0 }}>healthy / warning / critical</div></div>
        </div>
      </Panel>
    </div>
  );

  return (
    <PageFrame page="hub" kpiCols={8} status={map.status} risk={map.risk} below={below} belowTitle="Network at a glance"
      mapCaption="Every role sees the whole network. The Operator's own cluster is shaded and ringed.">
      <UseCaseStrip />

      <Panel flush title="Fault queue and AI advisories" eyebrow="SCADA alarms · platform diagnosis">
        <div className="app-tabs" role="tablist">
          <button role="tab" aria-selected={tab === 'faults'} className={`app-tab ${tab === 'faults' ? 'is-active' : ''}`} onClick={() => setTab('faults')}><Radio size={13} /> Fault queue (SCADA alarms) <Chip tone="neutral">{alarms.length === alarmAll ? alarms.length : `${alarms.length} of ${alarmAll}`}</Chip></button>
          <button role="tab" aria-selected={tab === 'adv'} className={`app-tab ${tab === 'adv' ? 'is-active' : ''}`} onClick={() => setTab('adv')} title="Advisories on this page for the selected sector that are awaiting a decision. Approved items move to the lifecycle tracker below.">AI advisories · awaiting decision <Chip tone="ai">{advList.length === advAll ? advList.length : `${advList.length} of ${advAll}`}</Chip></button>
        </div>
        {tab === 'faults' ? (
          <div className="table-wrap tall" style={{ maxHeight: 400 }}>
            <table className="app-table"><thead><tr><th>Time</th><th>Severity</th><th>Asset</th><th>SCADA alarm</th><th>SCADA state</th><th>Platform diagnosis</th></tr></thead>
              <tbody>{alarms.map(a => (
                <tr key={a.id} className={`${a.sev === 'S1' ? 'row-urgent' : a.sev === 'S2' ? 'row-warn' : ''} ${a.advId ? 'is-clickable' : ''}`} onClick={() => a.advId && openAdv(a.advId)}>
                  <td className="mono">{a.t}</td><td><SevChip sev={a.sev} /></td>
                  <td><b>{a.asset}</b>{role === 1 && inCluster(a.assetId) && <div className="cell-sub">Your cluster</div>}</td>
                  <td className="mono" style={{ maxWidth: 320 }}>{a.text}</td><td><Chip tone={a.scada === 'Active' ? 'danger' : 'neutral'}>{a.scada}</Chip></td>
                  <td>{a.advId ? <button className="link-btn" onClick={e => { e.stopPropagation(); openAdv(a.advId!); }}>View diagnosis and solution <ArrowRight size={11} style={{ verticalAlign: -1 }} /></button> : <span className="cell-sub">No advisory yet · monitored</span>}</td></tr>))}</tbody></table>
            <div className="kpi-note" style={{ padding: '8px 18px' }}>Alarms are raised and acknowledged in SCADA. The platform shows its diagnosis beside each alarm; it does not acknowledge or clear alarms.</div>
          </div>
        ) : (
          <ul className="list-plain" style={{ maxHeight: 420, overflowY: 'auto' }}>
            {advList.map(a => (
              <li key={a.id}><div className={`queue-item tone-${sevTone(a.sev)}`}>
                <SevChip sev={a.sev} />
                <div className="main"><div className="t">{a.asset} <span className="mono" style={{ color: 'var(--app-text-faint)', fontWeight: 400 }}>{a.id}</span></div><div className="m">{a.diagnosis}</div><div className="m" style={{ color: 'var(--app-text)' }}><b>Solution:</b> {a.solution}</div>{role >= 3 && <div className="m" style={{ color: 'var(--app-text)' }}><b>Impact:</b> {a.impact}{a.cost && !a.impact.includes('AED') ? ` Exposure AED ${fmtInt(a.cost)}.` : ''}</div>}{role >= 2 && a.routedTo === role && <div className="m"><Chip tone="accent">Waiting for {roleOf(role).short}</Chip></div>}<div style={{ marginTop: 6 }}><Stepper stage={a.stage} compact /></div></div>
                <div style={{ width: 120 }}><div style={{ fontSize: 11, marginBottom: 4 }}><b className="astk-numeric">{a.conf}%</b> confidence</div><Bar value={a.conf} /><div style={{ marginTop: 6 }}><LevelChip level={a.level} /></div></div>
                <button className="app-control-btn btn-sm" onClick={() => openAdv(a.id)}>Open <ArrowRight size={12} /></button></div></li>))}
            {advList.length === 0 && <li className="app-empty">Nothing awaiting a decision for this filter.</li>}
          </ul>
        )}
      </Panel>

      <Panel flush title="Issue lifecycle tracker" eyebrow="Solution ready → Approved → In progress → Verified" actions={<Chip tone="neutral"><ShieldCheck size={10} /> Crews act in SCADA; the platform verifies</Chip>}>
        <div className="track-cols" style={{ paddingTop: 12 }}>
          {cols.map(c => { const items = all.filter(a => a.stage === c.k).concat(c.k === 4 ? advisories.filter(a => a.stage === 4 && a.status === 'open' && !all.includes(a)) : []).slice(0, 6); const uniq = Array.from(new Map(items.map(i => [i.id, i])).values()); return (
            <div className="track-col" key={c.k}><div className="track-col-head"><span>{c.t}</span><Chip tone="neutral">{uniq.length}</Chip></div>
              {uniq.map(a => <button key={a.id} className="track-card" onClick={() => openAdv(a.id)}><span className="t">{a.asset}</span><span className="m"><SevChip sev={a.sev} /><span className="mono">{a.id}</span>{a.wo && <span className="mono">{a.wo}</span>}</span></button>)}
              {uniq.length === 0 && <div className="kpi-note">Nothing here.</div>}</div>); })}
        </div>
        <div className="sub-h" style={{ padding: '0 18px' }}>Work orders</div>
        <div className="table-wrap"><table className="app-table compact"><thead><tr><th>Work order</th><th>Advisory</th><th>Task</th><th>Asset</th><th>Crew</th><th>Created</th><th>Status</th><th /></tr></thead>
          <tbody>{myWork.map(w => (
            <tr key={w.id}><td className="mono">{w.id}</td><td className="mono">{w.advId}</td><td style={{ maxWidth: 280 }}>{w.title}</td><td>{w.asset}</td><td>{w.crew}</td><td>{fmtDT(w.created)}</td>
              <td><Chip tone={w.status === 'Verified' ? 'success' : w.status === 'Assigned' ? 'info' : 'accent'}>{w.status}</Chip></td>
              <td>{w.status !== 'Verified' && <button className="app-control-btn btn-sm" onClick={() => act(w.advId, 'verify', { reason: `SCADA read-back confirms outcome of ${w.id}` })}>Verify outcome</button>}</td></tr>))}</tbody></table></div>
        <div className="kpi-note" style={{ padding: '8px 18px 14px' }}>Verification reads the outcome back from SCADA tags after the crew reports the change as done. Viewing as {roleOf(role).name}.</div>
      </Panel>
    </PageFrame>
  );
}
