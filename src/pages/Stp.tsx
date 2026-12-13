import { useMemo } from 'react';
import { ArrowRight, Sparkles } from 'lucide-react';
import { PageFrame } from './common';
import { BarBox, LineBox } from '../components/charts';
import { Callout, Chip, LevelChip, Panel, Segmented, statusTone } from '../components/ui';
import { PLANTS, fmtDec, fmtInt, hash } from '../data/sim';
import type { Level, Status } from '../data/types';
import { useStore } from '../store';
import { diurnal, hourLabels } from '../lib/series';
import { forecast } from '../lib/forecast';
import { labelsFor } from '../lib/kpis';

type PId = 'warsan' | 'jebelali' | 'alawir';
interface Unit { name: string; status: Status; lines: string[] }
const jit = (s: string, tick: number, a: number) => Math.sin(hash(s) + tick * 0.7) * a;

function units(p: PId, tick: number): Unit[] {
  const j = (k: string, a: number) => jit(p + k, tick, a);
  if (p === 'warsan') return [
    { name: 'Inlet works', status: 'healthy', lines: [`Screen ΔP ${fmtDec(0.42 + j('a', 0.03), 2)} m`, `Grit removal ${fmtDec(94 + j('b', 1), 0)}%`] },
    { name: 'Primary', status: 'healthy', lines: [`TSS removal ${fmtDec(62 + j('c', 1), 0)}%`, `Overflow rate ${fmtDec(1.6 + j('d', 0.05), 1)} m/h`] },
    { name: 'Aeration (basin 3)', status: 'warning', lines: [`DO ${fmtDec(1.4 + j('e', 0.06), 1)} mg/L (min 1.8)`, `MLSS ${fmtInt(3850 + j('f', 40))} mg/L`, 'Blower B1 82% duty'] },
    { name: 'Clarifiers', status: 'healthy', lines: [`Sludge blanket ${fmtDec(1.1 + j('g', 0.05), 1)} m`, `SVI ${fmtDec(138 + j('h', 2), 0)} mL/g`] },
    { name: 'Tertiary filters', status: 'healthy', lines: [`Turbidity ${fmtDec(1.2 + j('i', 0.05), 1)} NTU`, 'Backwash in 5 h'] },
    { name: 'Disinfection', status: 'healthy', lines: [`UV transmittance ${fmtDec(71 + j('k', 0.4), 0)}%`, `Cl residual ${fmtDec(0.8 + j('l', 0.03), 1)} mg/L`] },
  ];
  if (p === 'jebelali') return [
    { name: 'Inlet works', status: 'healthy', lines: [`Screen ΔP ${fmtDec(0.38 + j('a', 0.03), 2)} m`, `Grit removal ${fmtDec(95 + j('b', 1), 0)}%`] },
    { name: 'Primary', status: 'healthy', lines: [`TSS removal ${fmtDec(64 + j('c', 1), 0)}%`, `Overflow rate ${fmtDec(1.7 + j('d', 0.05), 1)} m/h`] },
    { name: 'Aeration', status: 'warning', lines: [`DO ${fmtDec(3.1 + j('e', 0.08), 1)} mg/L (need 2.0)`, `Blower B2 energy +11%`, `MLSS ${fmtInt(3600 + j('f', 40))} mg/L`] },
    { name: 'Clarifiers', status: 'healthy', lines: [`Sludge blanket ${fmtDec(0.9 + j('g', 0.05), 1)} m`, `SVI ${fmtDec(121 + j('h', 2), 0)} mL/g`] },
    { name: 'Tertiary filters', status: 'healthy', lines: [`Turbidity ${fmtDec(0.9 + j('i', 0.05), 1)} NTU`, 'Backwash in 9 h'] },
    { name: 'Disinfection (UV)', status: 'warning', lines: [`UV transmittance ${fmtDec(62 + j('k', 0.4), 0)}% (limit 60)`, 'Banks 2 and 3 fouled'] },
  ];
  return [
    { name: 'Inlet works', status: 'healthy', lines: [`Screen ΔP ${fmtDec(0.35 + j('a', 0.03), 2)} m`, `Grit removal ${fmtDec(93 + j('b', 1), 0)}%`] },
    { name: 'Primary', status: 'healthy', lines: [`TSS removal ${fmtDec(60 + j('c', 1), 0)}%`, `Overflow rate ${fmtDec(1.4 + j('d', 0.05), 1)} m/h`] },
    { name: 'Aeration', status: 'warning', lines: [`DO ${fmtDec(2.9 + j('e', 0.08), 1)} mg/L overnight`, 'Fixed-speed blowers', `Aeration share ${fmtDec(57 + j('f', 0.4), 0)}%`] },
    { name: 'Clarifier 2', status: 'warning', lines: [`Sludge blanket ${fmtDec(1.8 + j('g', 0.05), 1)} m`, `SVI ${fmtDec(168 + j('h', 2), 0)} mL/g`] },
    { name: 'Tertiary filters', status: 'healthy', lines: [`Turbidity ${fmtDec(1.5 + j('i', 0.05), 1)} NTU`, 'Backwash in 3 h'] },
    { name: 'Disinfection', status: 'healthy', lines: [`Cl residual ${fmtDec(0.9 + j('k', 0.03), 1)} mg/L`, 'Contact time 32 min'] },
  ];
}

const SETPTS: Record<PId, { adv?: string; param: string; cur: string; rec: string; benefit: string; conf: number; level: Level }[]> = {
  warsan: [
    { adv: 'ADV-3004', param: 'Basin 3 DO setpoint (16:00–02:00)', cur: '1.6 mg/L', rec: '2.2 mg/L', benefit: 'Keeps effluent NH₄-N under the 5 mg/L limit', conf: 82, level: 3 },
    { adv: 'ADV-3008', param: 'Digester 2 heating (HX-2 cleaning)', cur: '33.8 °C', rec: '36 °C after cleaning', benefit: 'Recovers about 420 Nm³/day of biogas', conf: 74, level: 2 },
    { param: 'Return sludge rate, basin 3', cur: '62%', rec: '66%', benefit: 'Supports nitrification at peak load', conf: 68, level: 2 },
  ],
  jebelali: [
    { adv: 'ADV-3005', param: 'Aeration DO setpoint (22:00–06:00)', cur: '2.4 mg/L', rec: '1.9 mg/L', benefit: 'About 1.9 MWh/day saved (AED 17,000/month)', conf: 79, level: 3 },
    { adv: 'ADV-3026', param: 'UV bank 2 and 3 cleaning cycle', cur: 'Weekly wipe', rec: 'Chemical clean now', benefit: 'Restores UV transmittance above 70%', conf: 82, level: 2 },
  ],
  alawir: [
    { adv: 'ADV-3024', param: 'Waste activated sludge rate', cur: '85 m³/h', rec: '110 m³/h for 12 h', benefit: 'Lowers clarifier 2 blanket and TSS carry-over', conf: 80, level: 3 },
    { adv: 'ADV-3025', param: 'Overnight DO setpoint (trial)', cur: '2.9 mg/L', rec: '1.8 mg/L', benefit: 'About 0.9 MWh/day recoverable', conf: 76, level: 3 },
  ],
};
const RISK: Record<PId, { adv: string; title: string; param: string; unit: string; limit: number; base: number; drift: number; max: boolean; text: string }> = {
  warsan: { adv: 'ADV-3004', title: 'Effluent ammonia (NH₄-N) approaching its limit', param: 'NH₄-N effluent', unit: 'mg/L', limit: 5, base: 3.9, drift: 3.6, max: true, text: 'Nitrification margin is shrinking in basin 3. Ammonia is forecast to reach the 5 mg/L limit in about 48 h unless aeration is raised.' },
  jebelali: { adv: 'ADV-3026', title: 'UV disinfection margin is falling', param: 'UV transmittance', unit: '%', limit: 60, base: 62, drift: -8, max: false, text: 'Quartz sleeve fouling is lowering UV transmittance toward the 60% limit; disinfection margin is lost in about 3 days.' },
  alawir: { adv: 'ADV-3024', title: 'Effluent suspended solids may exceed limit', param: 'TSS effluent', unit: 'mg/L', limit: 10, base: 6.4, drift: 2.6, max: true, text: 'The clarifier 2 sludge blanket is rising; solids carry-over is forecast to exceed the 10 mg/L TSS limit in about 40 h.' },
};

export function Stp() {
  const plant = useStore(s => s.stpPlant) as PId; const setPlant = useStore(s => s.setStpPlant); const tick = useStore(s => s.tick); const openAdv = useStore(s => s.openAdv); const advisories = useStore(s => s.advisories);
  const P = PLANTS.find(p => p.id === plant)!; const u = useMemo(() => units(plant, tick), [plant, tick]);
  const labels = useMemo(() => hourLabels(24, 1, 48), []);
  const inflow = useMemo(() => diurnal(P.inflow, P.inflow * 0.11, 24, plant, 0.2, 1, 48, P.inflow * 0.02), [P, plant]);
  const design = P.design / 24;
  const params = [{ n: 'BOD', v: 52 }, { n: 'TSS', v: plant === 'alawir' ? 64 : 48 }, { n: 'NH₄-N', v: plant === 'warsan' ? 78 : 42 }, { n: 'Turbidity', v: plant === 'alawir' ? 60 : 44 }, { n: 'Cl residual', v: 38 }];
  const energy = [{ name: 'Aeration', value: plant === 'warsan' ? 46 : plant === 'jebelali' ? 54 : 57 }, { name: 'Pumping', value: 18 }, { name: 'Sludge handling', value: 12 }, { name: 'Tertiary + UV', value: 9 }, { name: 'Other', value: 8 }];
  const risk = RISK[plant]; const adv = advisories.find(a => a.id === risk.adv);
  const rs = useMemo(() => {
    const n = 28; const hist = Array.from({ length: n }, (_, i) => risk.base - risk.drift + (risk.drift * i) / (n - 1) + Math.sin(i * 1.7 + hash(plant)) * Math.abs(risk.base) * 0.015); hist[n - 1] = risk.base;
    const f = forecast(hist, 12, 4); const lab = labelsFor();
    const cross = f.fc.findIndex(v => (risk.max ? v >= risk.limit : v <= risk.limit));
    return { lab, hist, f, cross };
  }, [risk, plant]);
  const rows = SETPTS[plant];

  const below = (
    <div className="grid-3">
      <Panel title="Inflow forecast vs design capacity" eyebrow={`${P.short} · m³/h · last 24 h and next 48 h`}><LineBox labels={labels} interval={5} fmt={v => fmtInt(v)} ariaLabel={`${P.name} inflow, last 24 hours and 48 hour forecast, against design capacity`} series={[{ name: 'Actual', values: inflow.map((v, i) => (i < 24 ? v : null)) }, { name: 'Forecast', values: inflow.map((v, i) => (i >= 23 ? v : null)), dashed: true }]} refs={[{ y: design, label: 'Design', tone: 'bad' }, { y: design * 0.85, label: '85%', tone: 'warn' }]} /></Panel>
      <Panel title="Effluent quality, % of permit limit" eyebrow="30-day mean"><BarBox horizontal height={210} domainMax={110} data={params.map(p => ({ name: p.n, value: p.v, tone: p.v >= 90 ? 'bad' as const : p.v >= 70 ? 'warn' as const : 'ok' as const }))} refLine={{ y: 100, label: 'Limit', tone: 'bad' }} fmt={v => `${Math.round(v)}%`} ariaLabel="Effluent parameters as a percentage of permit limit" /></Panel>
      <Panel title="Energy by process" eyebrow="% of plant energy"><BarBox horizontal height={210} domainMax={70} data={energy.map((e, i) => ({ ...e, tone: i === 0 ? 'warn' as const : 'accent' as const }))} fmt={v => `${Math.round(v)}%`} ariaLabel="Plant energy by process unit" /></Panel>
    </div>
  );

  return (
    <PageFrame page="stp" below={below} belowTitle={`${P.name} · forecasts`} mapCaption="Plants and the pump stations that feed them. Select a plant below to change the KPIs and process view."
      actions={<Segmented label="Plant" value={plant} onChange={setPlant} options={PLANTS.map(p => ({ v: p.id, label: p.short }))} />}>
      <Panel flush title={`${P.name} · process view`} eyebrow={`Design ${fmtInt(P.design)} m³/d · inflow ${fmtInt(P.inflow)} m³/h`} actions={<Chip tone={statusTone(P.status)}>{P.status === 'healthy' ? 'Healthy' : 'Needs attention'}</Chip>}>
        <div className="proc-flow" style={{ paddingTop: 12 }}>{u.map(x => <div key={x.name} className={`proc-unit st-${x.status}`}><div className="pn">{x.name}</div>{x.lines.map(l => <div key={l} className="pv">{l}</div>)}<div style={{ marginTop: 4 }}><Chip tone={statusTone(x.status)}>{x.status === 'healthy' ? 'OK' : 'Watch'}</Chip></div></div>)}</div>
        {P.biogas && <div className="kpi-note" style={{ padding: '0 18px 14px' }}>Sludge and biogas: digester 2 at 33.8 °C (setpoint 36 °C) · biogas 1,150 Nm³/h · CHP supplying 31% of plant power.</div>}
      </Panel>

      <div className="split-wide">
        <Panel flush title="Setpoint advisories" eyebrow="Recommended changes · applied by operators in SCADA after approval">
          <div className="table-wrap"><table className="app-table"><thead><tr><th>Parameter</th><th>Current</th><th>Recommended</th><th>Expected benefit</th><th className="numeric">Confidence</th><th>Min approval</th><th /></tr></thead>
            <tbody>{rows.map(r => <tr key={r.param}><td><b>{r.param}</b>{r.adv && <div className="cell-sub mono">{r.adv}</div>}</td><td>{r.cur}</td><td><b>{r.rec}</b></td><td style={{ maxWidth: 260 }}>{r.benefit}</td><td className="numeric">{r.conf}%</td><td><LevelChip level={r.level} /></td>
              <td>{r.adv ? <button className="app-ai-btn" onClick={() => openAdv(r.adv!)}>Review <ArrowRight size={11} /></button> : <span className="cell-sub">Monitoring</span>}</td></tr>)}</tbody></table></div>
        </Panel>
        <Panel title="Forward-looking compliance risk" eyebrow="AI advisory · engine: forecast + process model" actions={adv && <button className="app-ai-btn" onClick={() => openAdv(adv.id)}><Sparkles size={11} /> Open advisory</button>}>
          <Callout tone="advisory" title={risk.title}>{risk.text}</Callout>
          <div style={{ marginTop: 10 }}><LineBox labels={rs.lab} interval={6} height={180} fmt={v => fmtDec(v, 1)} ariaLabel={`${risk.param} history and 72 hour forecast against its limit`}
            series={[{ name: risk.param, values: [...rs.hist, ...Array(12).fill(null)] }, { name: 'Forecast', values: [...Array(27).fill(null), rs.hist[27], ...rs.f.fc], dashed: true }]} refs={[{ y: risk.limit, label: `Limit ${risk.limit} ${risk.unit}`, tone: 'bad' }]} domain={['auto', 'auto']} /></div>
          <div className="kpi-note">{rs.cross >= 0 ? <b className="tone-danger">Forecast reaches the limit in about {(rs.cross + 1) * 6} h.</b> : 'Forecast stays inside the limit for the next 72 h.'} Confidence {adv?.conf ?? 80}%. This is an advisory, not a KPI; the compliance KPI above reports past performance.</div>
        </Panel>
      </div>
    </PageFrame>
  );
}
