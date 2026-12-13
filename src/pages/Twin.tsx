import { useMemo, useState } from 'react';
import { CloudRain, RotateCcw, Send, Wrench, X } from 'lucide-react';
import { stationInScope } from '../lib/scope';
import { PageFrame } from './common';
import { BarBox, LineBox } from '../components/charts';
import { Bar, Callout, Chip, LevelChip, Panel } from '../components/ui';
import { SPS, fmtDec } from '../data/sim';
import { roleOf, type Advisory, type Level, type Status } from '../data/types';
import { useStore } from '../store';
import { useTwin } from '../lib/hooks';
import { DEFAULT_TWIN } from '../lib/twin';

const tone = (r: number) => (r >= 50 ? 'danger' : r >= 25 ? 'warning' : 'success');
const hrs = (h: number | null) => (h === null ? '—' : `${fmtDec(h, 1)} h`);

export function Twin() {
  const twin = useStore(s => s.twin); const setTwin = useStore(s => s.setTwin); const applied = useStore(s => s.planApplied); const setApplied = useStore(s => s.setPlanApplied);
  const addAdvisory = useStore(s => s.addAdvisory); const openAdv = useStore(s => s.openAdv); const toast = useStore(s => s.toast); const advisories = useStore(s => s.advisories); const logAudit = useStore(s => s.logAudit); const role = useStore(s => s.role);
  const { before, after, plan, current } = useTwin();
  const [pick, setPick] = useState('SPS-05'); const [n, setN] = useState(1);
  const outList = Object.entries(twin.out).filter(([, v]) => v > 0);
  const status = useMemo(() => Object.fromEntries(current.rows.filter(r => r.risk >= 25).map(r => [r.id, (r.risk >= 50 ? 'critical' : 'warning') as Status])), [current]);
  const risk = useMemo(() => Object.fromEntries(current.rows.map(r => [r.id, r.risk >= 25])), [current]);

  const roleNow = useStore(s => s.role);
  const shown = [...current.rows].filter(r => stationInScope(roleNow, r.id)).sort((a, b) => b.risk - a.risk);
  const profileSeries = before.atRisk.slice(0, 3).flatMap(r => { const a = after.rows.find(x => x.id === r.id)!; return [{ name: `${r.name.replace(' PS', '')} (before)`, values: r.profile }, { name: `${r.name.replace(' PS', '')} (after plan)`, values: a.profile, dashed: true }]; });
  const hrsLabels = Array.from({ length: 13 }, (_, i) => `+${i} h`);
  const submitted = advisories.some(a => a.id === 'TWIN-PLAN');
  const level = Math.max(...plan.map(p => p.level)) as Level;

  const apply = () => {
    setApplied(true);
    toast('success', 'Plan applied to the simulation', `${before.atRisk.length} → ${after.atRisk.length} stations at overflow risk. Nothing is changed in SCADA; submit the plan for approval.`);
  };
  const submit = () => {
    const a: Advisory = {
      id: 'TWIN-PLAN', sev: before.atRisk.length >= 3 ? 'S1' : 'S2', pages: ['twin', 'hub'], sector: 'sewer', asset: 'Network · storm-readiness plan', scada: `Scenario: ${twin.rain} mm/h for ${twin.dur} h`, alarmAt: '',
      diagnosis: `Under ${twin.rain} mm/h for ${twin.dur} h the twin finds ${before.atRisk.length} stations at overflow risk: ${before.atRisk.map(r => `${r.name} (${r.risk}%)`).join(', ')}.`,
      prediction: before.first ? `First overflow in ${fmtDec(before.firstHours ?? 0, 1)} h at ${before.first.name}.` : 'No overflow predicted.', solution: `Apply the ${plan.length}-action plan: pre-drain, divert inflow and stage tankers. Overflow-risk stations ${before.atRisk.length} → ${after.atRisk.length}.`,
      conf: 83, evidence: [`Hydraulic twin run, rain ${twin.rain} mm/h for ${twin.dur} h`, `Spare pumping capacity ${fmtDec(before.spare, 0)}% before, ${fmtDec(after.spare, 0)}% after`, `Pumps out: ${outList.map(([k, v]) => `${k} ×${v}`).join(', ') || 'none beyond current faults'}`],
      steps: plan.map(p => ({ text: p.text, owner: p.owner, level: p.level })), impact: 'Without the plan, the listed stations are predicted to overflow during the event.', level, routedTo: Math.max(1, level - 1) as Level, stage: 1, status: 'open', category: 'Hydraulic risk',
      engine: 'Astrikos hydraulic twin', source: 'twin', created: Date.now(),
    };
    addAdvisory(a); logAudit({ role: roleOf(role).name, level: role, action: 'Plan submitted for approval', target: 'TWIN-PLAN · storm-readiness', reason: `${plan.length} actions; ${before.atRisk.length} → ${after.atRisk.length} stations at risk`, advId: 'TWIN-PLAN' }); openAdv('TWIN-PLAN');
  };

  const below = (
    <div className="grid-3">
      <Panel title="Peak wet-well level by station" eyebrow="% · scenario peak within 12 h · overflow at 95%"><BarBox horizontal height={300} domainMax={140} data={shown.slice(0, 10).map(r => ({ name: r.name.replace(' PS', ''), value: r.peak, tone: r.risk >= 50 ? 'bad' as const : r.risk >= 25 ? 'warn' as const : 'ok' as const }))} refLine={{ y: 95, label: '95%', tone: 'bad' }} fmt={v => `${Math.round(v)}%`} ariaLabel="Scenario peak wet-well level by station" /></Panel>
      <Panel title="Wet-well level, next 12 h" eyebrow="Stations at risk · before and after the plan"><LineBox labels={hrsLabels} series={profileSeries.length ? profileSeries : [{ name: 'No stations at risk', values: hrsLabels.map(() => 0) }]} height={290} fmt={v => `${Math.round(v)}%`} interval={1} refs={[{ y: 95, label: 'Overflow 95%', tone: 'bad' }]} ariaLabel="Wet-well level profile before and after the plan" /></Panel>
      <Panel title="Blockage probability by segment" eyebrow="% · next 72 h · red above 70%"><BarBox horizontal height={300} domainMax={100} data={current.segments.slice(0, 8).map(s => ({ name: s.id, value: s.prob, tone: s.prob >= 70 ? 'bad' as const : s.prob >= 50 ? 'warn' as const : 'ok' as const }))} refLine={{ y: 70, label: '70%', tone: 'bad' }} fmt={v => `${Math.round(v)}%`} ariaLabel="Blockage probability by sewer segment" /></Panel>
    </div>
  );

  return (
    <PageFrame page="twin" status={status} risk={risk} below={below} belowTitle="Scenario results" mapCaption="Stations are coloured by the scenario's overflow risk: amber ≥ 25%, red ≥ 50%. Rings mark stations above 25%.">
      <Panel flush title="Scenario controls" eyebrow="Rainfall and pump-outage what-if" actions={<button className="app-control-btn btn-sm" onClick={() => setTwin({ ...DEFAULT_TWIN })}><RotateCcw size={12} /> Reset scenario</button>}>
        <div className="ctl-grid" style={{ paddingTop: 12 }}>
          <div className="ctl"><label className="app-label" htmlFor="rain">Rainfall intensity</label><div className="ctl-val">{twin.rain}<small>mm/h</small></div><input id="rain" type="range" min={0} max={40} step={1} value={twin.rain} onChange={e => setTwin({ rain: Number(e.target.value) })} /><span className="app-help">0 = dry weather. Rain-derived inflow is a share of runoff entering the sewers.</span></div>
          <div className="ctl"><label className="app-label" htmlFor="dur">Duration</label><div className="ctl-val">{twin.dur}<small>hours</small></div><input id="dur" type="range" min={1} max={12} step={1} value={twin.dur} onChange={e => setTwin({ dur: Number(e.target.value) })} /><span className="app-help">Inflow ramps up over 2 h, then eases after the storm.</span></div>
          <div className="ctl"><span className="app-label">Pump outage (in addition to current faults)</span>
            <div style={{ display: 'flex', gap: 6 }}><select className="app-select" aria-label="Station" value={pick} onChange={e => setPick(e.target.value)}>{SPS.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
              <select className="app-select" aria-label="Pumps out" style={{ width: 70 }} value={n} onChange={e => setN(Number(e.target.value))}>{[1, 2, 3].map(x => <option key={x}>{x}</option>)}</select>
              <button className="app-control-btn btn-md" onClick={() => setTwin({ out: { ...twin.out, [pick]: n } })}><Wrench size={13} /> Add</button></div>
            <div className="chip-row">{outList.length === 0 && <span className="app-help">No extra outages.</span>}{outList.map(([k, v]) => <button key={k} className="status-chip status-chip-warning" style={{ cursor: 'pointer' }} onClick={() => { const o = { ...twin.out }; delete o[k]; setTwin({ out: o }); }}>{SPS.find(s => s.id === k)?.name} ×{v} <X size={10} /></button>)}</div></div>
        </div>
        <div style={{ padding: '0 18px 16px' }}>
          <div className="input-tile"><div className="astk-eyebrow" style={{ display: 'flex', gap: 6, alignItems: 'center' }}><CloudRain size={12} /> Rainfall forecast · input, not a KPI</div>
            <div style={{ fontSize: 13 }}><b>Next 12 h:</b> peak 18 mm/h for about 4 h over the Deira and Business Bay catchments (forecast feed, updated 15 min ago).</div>
            <div><button className="app-control-btn btn-sm" onClick={() => setTwin({ rain: 18, dur: 4 })}>Use forecast in scenario</button></div></div>
        </div>
      </Panel>

      <Panel flush title="Overflow risk by station" eyebrow={`Scenario: ${twin.rain} mm/h for ${twin.dur} h${applied ? ' · plan applied (simulation)' : ''}`}>
        <div className="table-wrap tall" style={{ maxHeight: 440 }}>
          <table className="app-table"><thead><tr><th>Station</th><th className="numeric">Pumps available</th><th className="numeric">Inflow m³/h</th><th className="numeric">Pumping m³/h</th><th className="numeric">Start level</th><th className="numeric">Peak level</th><th>Overflow risk</th><th className="numeric">Hours to overflow</th></tr></thead>
            <tbody>{shown.map(r => (
              <tr key={r.id} className={r.risk >= 50 ? 'row-urgent' : r.risk >= 25 ? 'row-warn' : ''}><td><b>{r.name}</b><div className="cell-sub mono">{r.id}</div></td><td className="numeric">{r.pumpsAvail} / {r.pumpsTotal}</td>
                <td className="numeric">{(r.dry + r.rainIn).toLocaleString('en-US')}</td><td className="numeric">{Math.round(r.cap).toLocaleString('en-US')}</td><td className="numeric">{Math.round(r.level0)}%</td><td className="numeric">{r.peak > 100 ? <b className="tone-danger">&gt; 100% (overflow)</b> : `${r.peak}%`}</td>
                <td style={{ minWidth: 150 }}><div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span style={{ flex: 1 }}><Bar value={r.risk} tone={tone(r.risk) === 'danger' ? 'danger' : tone(r.risk) === 'warning' ? 'warning' : 'success'} /></span><Chip tone={tone(r.risk)}>{r.risk}%</Chip></div></td><td className="numeric">{hrs(r.hours)}</td></tr>))}</tbody></table>
        </div>
      </Panel>

      <div className="split-wide">
        <Panel flush title="Blockage risk by segment" eyebrow="Next 72 h">
          <div className="table-wrap tall" style={{ maxHeight: 340 }}><table className="app-table compact"><thead><tr><th>Segment</th><th>Name</th><th>Station</th><th>Probability</th></tr></thead>
            <tbody>{current.segments.slice(0, 8).map(s => <tr key={s.id} className={s.prob >= 70 ? 'row-urgent' : ''}><td className="mono">{s.id}</td><td>{s.name}</td><td>{SPS.find(x => x.id === s.station)?.name}</td><td><div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span style={{ flex: 1 }}><Bar value={s.prob} tone={s.prob >= 70 ? 'danger' : s.prob >= 50 ? 'warning' : 'success'} /></span><b className="astk-numeric">{s.prob}%</b></div></td></tr>)}</tbody></table></div>
        </Panel>
        <Panel title="Plan and before / after" eyebrow="Recommended by the twin · carried out by crews in SCADA">
          {plan.length === 0 ? <Callout tone="success" title="No plan needed">No station is at overflow risk under this scenario.</Callout> : (
            <>
              <ol className="kpi-recs">{plan.map(p => <li key={p.id} className="kpi-rec"><div className="kpi-rec-text">{p.text}<div className="kpi-rec-meta"><span>Owner: {p.owner}</span><LevelChip level={p.level} /></div></div></li>)}</ol>
              <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))', marginTop: 12 }}>
                <div className="stat"><div className="stat-label">At risk</div><div className="stat-value">{before.atRisk.length} <span style={{ color: 'var(--app-text-faint)' }}>→</span> <span className={after.atRisk.length < before.atRisk.length ? 'tone-success' : ''}>{after.atRisk.length}</span></div><div className="stat-sub">stations</div></div>
                <div className="stat"><div className="stat-label">First overflow</div><div className="stat-value" style={{ fontSize: 17 }}>{hrs(before.firstHours)} <span style={{ color: 'var(--app-text-faint)' }}>→</span> {hrs(after.firstHours)}</div><div className="stat-sub">hours</div></div>
                <div className="stat"><div className="stat-label">Spare capacity</div><div className="stat-value">{fmtDec(before.spare, 0)}% <span style={{ color: 'var(--app-text-faint)' }}>→</span> {fmtDec(after.spare, 0)}%</div><div className="stat-sub">network</div></div>
              </div>
              <div className="table-wrap"><table className="app-table compact" style={{ marginTop: 8 }}><thead><tr><th>Station</th><th className="numeric">Risk before</th><th className="numeric">Risk after</th></tr></thead><tbody>{before.atRisk.slice(0, 5).map(r => { const a = after.rows.find(x => x.id === r.id)!; return <tr key={r.id}><td>{r.name}</td><td className="numeric"><Chip tone={tone(r.risk)}>{r.risk}%</Chip></td><td className="numeric"><Chip tone={tone(a.risk)}>{a.risk}%</Chip></td></tr>; })}</tbody></table></div>
              <div className="btn-row" style={{ marginTop: 12 }}>
                <button className="app-primary-btn btn-md" disabled={applied} onClick={apply}>{applied ? 'Plan applied in simulation' : 'Apply plan to simulation'}</button>
                <button className="app-control-btn btn-md" onClick={submit}><Send size={13} /> {submitted ? 'Open plan advisory' : 'Submit plan for approval'}</button>
                {applied && <button className="app-ghost-btn btn-md" onClick={() => setApplied(false)}>Undo</button>}
              </div>
              <div className="kpi-note">“Apply plan” changes the simulation only, so the KPIs above show the after-plan state. Operators and crews make real changes in SCADA once the plan is approved (minimum approval: {roleOf(level).short}).</div>
            </>)}
        </Panel>
      </div>
    </PageFrame>
  );
}
