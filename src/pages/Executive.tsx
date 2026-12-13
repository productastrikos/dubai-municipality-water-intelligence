import { useMemo } from 'react';
import { PageFrame } from './common';
import { BarBox, Donut, LineBox } from '../components/charts';
import { Callout, Chip, Panel } from '../components/ui';
import { PLANTS, fmtDec, fmtInt } from '../data/sim';
import { useStore } from '../store';
import { diurnal } from '../lib/series';
import { useKpi } from '../lib/hooks';

const AED_PER_KWH = 0.3, BREAKDOWN_AED = 85000, OVERFLOW_AED = 180000;
const DAYS = Array.from({ length: 30 }, (_, i) => `D-${29 - i}`.replace('D-0', 'Today'));

export function Executive() {
  const openAdv = useStore(s => s.openAdv); const tick = useStore(s => s.tick);
  const energy = useKpi('exe.energy'); const health = useKpi('exe.health'); void tick;
  const gwh = energy?.value ?? 14.8;
  const kwhDay = useMemo(() => diurnal(gwh * 1e6 / 30 / 1000, 22, 30, 'energy-days', 0.6, 24, 0, 18).map(v => Math.round(v)), [gwh]);
  const split = [{ name: 'Jebel Ali STP', value: 5.2 }, { name: 'Warsan STP', value: 3.9 }, { name: 'Al Awir STP', value: 1.6 }, { name: 'Sewage pump stations', value: 2.9 }, { name: 'Irrigation pump stations', value: 1.2 }];
  const splitTot = split.reduce((a, b) => a + b.value, 0);
  const savings = [{ name: 'Avoided breakdowns', n: 7, unit: BREAKDOWN_AED, aed: 7 * BREAKDOWN_AED }, { name: 'Avoided overflows', n: 3, unit: OVERFLOW_AED, aed: 3 * OVERFLOW_AED }, { name: 'Energy optimisation', n: 0, unit: 0, aed: 118000 }, { name: 'Reduced TSE losses', n: 0, unit: 0, aed: 17000 }];
  const sTot = savings.reduce((a, b) => a + b.aed, 0);
  const components = [{ name: 'Asset condition', value: 78 }, { name: 'Pump availability', value: 84 }, { name: 'Telemetry', value: 92 }, { name: 'Maintenance adherence', value: 80 }, { name: 'Open risk', value: 74 }];
  const trend = [83.9, 83.6, 83.2, 82.9, 82.6, 82.3, 82.0, health?.value ?? 81.6];

  const below = (
    <div className="grid-3">
      <Panel title="Daily energy, last 30 days" eyebrow={`MWh/day · AED ${fmtDec(AED_PER_KWH, 2)}/kWh tariff`}><LineBox labels={DAYS} series={[{ name: 'MWh/day', values: kwhDay }]} fmt={v => fmtInt(v)} interval={4} ariaLabel="Daily energy over the last 30 days" /></Panel>
      <Panel title="Energy by site, 30 days" eyebrow="GWh"><BarBox horizontal height={210} data={split.map(s => ({ name: s.name.replace(' pump stations', ' PS').replace(' STP', ''), value: s.value, tone: 'accent' as const }))} fmt={v => fmtDec(v, 1)} ariaLabel="Energy by site in GWh" /></Panel>
      <Panel title="Health index trend" eyebrow="/ 100 · last 8 points"><LineBox labels={['W-7', 'W-6', 'W-5', 'W-4', 'W-3', 'W-2', 'W-1', 'Now']} series={[{ name: 'Index', values: trend }]} fmt={v => v.toFixed(0)} interval={0} height={210} refs={[{ y: 85, label: 'Target 85', tone: 'warn' }, { y: 75, label: '75', tone: 'bad' }]} domain={[70, 90]} ariaLabel="Network health index over eight weeks" /></Panel>
    </div>
  );

  return (
    <PageFrame page="exec" below={below} belowTitle="Energy and health" mapCaption="Portfolio view: all assets coloured by health.">
      <div className="grid-2">
        <Panel title="Outcomes · overflow events, 30 days" eyebrow="Actual and prevented">
          <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
            <div className="stat"><div className="stat-label">Actual</div><div className="stat-value tone-danger">2</div><div className="stat-sub">Business Bay (pump trip) · Al Garhoud (blockage)</div></div>
            <div className="stat"><div className="stat-label">Prevented</div><div className="stat-value tone-success">9</div><div className="stat-sub">pre-drain and early jetting acted on</div></div>
            <div className="stat"><div className="stat-label">Prevention rate</div><div className="stat-value">{((9 / 11) * 100).toFixed(0)}%</div><div className="stat-sub">prevented ÷ (actual + prevented)</div></div>
          </div>
          <div className="kpi-note">Prevented = a recommended action was approved and verified and no overflow followed. It is an attribution estimate, not a proven counterfactual.</div>
          <div style={{ marginTop: 8 }}><Callout tone="advisory" title="Where a Director decision helps">Six stations have no pre-drain playbook. <button className="link-btn" onClick={() => openAdv('ADV-3033')}>Open the roll-out advisory</button>. A bundled refurbishment package is also waiting: <button className="link-btn" onClick={() => openAdv('ADV-3014')}>open ADV-3014</button>.</Callout></div>
        </Panel>
        <Panel title="Energy and cost, last 30 days" eyebrow="Tariff AED 0.30/kWh">
          <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(3, minmax(0,1fr))' }}>
            <div className="stat"><div className="stat-label">Energy</div><div className="stat-value">{fmtDec(gwh, 2)} GWh</div><div className="stat-sub">budget 14.5 GWh</div></div>
            <div className="stat"><div className="stat-label">Cost</div><div className="stat-value">AED {fmtDec(gwh * AED_PER_KWH, 2)} M</div><div className="stat-sub">tariff</div></div>
            <div className="stat"><div className="stat-label">Intensity</div><div className="stat-value">0.57 <span style={{ fontSize: 11 }}>kWh/m³</span></div><div className="stat-sub">treatment only</div></div>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: '150px 1fr', gap: 12, alignItems: 'center', marginTop: 10 }}>
            <Donut height={150} ariaLabel="Energy share by site" data={split.map((s, i) => ({ name: s.name, value: s.value, color: ['var(--app-series-1)', 'var(--app-teal)', 'var(--app-info)', 'var(--app-warning)', 'var(--app-success)'][i] }))} center={<div><b style={{ fontFamily: 'Lexend Deca', fontSize: 16 }}>{splitTot.toFixed(1)}</b><div style={{ fontSize: 10, color: 'var(--app-text-faint)' }}>GWh</div></div>} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>{split.map((s, i) => <div key={s.name} style={{ display: 'flex', alignItems: 'center', gap: 8 }}><i className="sw-dot" style={{ background: ['var(--app-series-1)', 'var(--app-teal)', 'var(--app-info)', 'var(--app-warning)', 'var(--app-success)'][i] }} /><span style={{ flex: 1 }}>{s.name}</span><b className="astk-numeric">{fmtDec(s.value, 1)} GWh</b><span className="astk-numeric" style={{ color: 'var(--app-text-faint)', width: 70, textAlign: 'right' }}>AED {fmtDec(s.value * AED_PER_KWH, 2)} M</span></div>)}</div>
          </div>
        </Panel>
      </div>

      <div className="grid-2">
        <Panel flush title="AI-attributed savings, 30 days" eyebrow="Verified outcomes only" actions={<Chip tone="info">AED {fmtDec(sTot / 1e6, 2)} M</Chip>}>
          <div className="table-wrap"><table className="app-table"><thead><tr><th>Source</th><th className="numeric">Events</th><th className="numeric">Unit (AED)</th><th className="numeric">Saving (AED)</th></tr></thead>
            <tbody>{savings.map(s => <tr key={s.name}><td><b>{s.name}</b></td><td className="numeric">{s.n || '—'}</td><td className="numeric">{s.unit ? fmtInt(s.unit) : 'kWh × 0.30'}</td><td className="numeric"><b>{fmtInt(s.aed)}</b></td></tr>)}
              <tr><td><b>Total</b></td><td /><td /><td className="numeric"><b>{fmtInt(sTot)}</b></td></tr></tbody></table></div>
          <div className="kpi-note" style={{ padding: '8px 18px 14px' }}>Cost per avoided breakdown (AED 85,000) and per avoided overflow (AED 180,000) are the unit costs used for the savings.</div>
        </Panel>
        <Panel title="Network health index" eyebrow="Composite · 0–100">
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>{components.map(c => <div key={c.name}><div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, marginBottom: 4 }}><span>{c.name}</span><b className="astk-numeric">{c.value}</b></div><div className="progress-track"><div className={`progress-fill fill-${c.value >= 85 ? 'success' : c.value >= 75 ? 'warning' : 'danger'}`} style={{ width: `${c.value}%` }} /></div></div>)}</div>
          <div className="kpi-note">Index {fmtDec(health?.value ?? 81.6, 1)}. Weights: 35% condition, 25% availability, 15% telemetry, 15% maintenance, 10% open risk. {PLANTS.length} plants and 23 stations contribute.</div>
        </Panel>
      </div>
    </PageFrame>
  );
}
