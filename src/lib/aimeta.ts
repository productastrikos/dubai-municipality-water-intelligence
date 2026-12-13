import type { UcId } from '../store';
import type { Advisory } from '../data/types';
import { EQUIP, clamp, fmtDec, fmtInt } from '../data/sim';
import { irrigationSavings, type UcDetail } from './usecases';
import { coverOf, type BalancePlan, type ZoneModel } from './tse';

/** Verified track record per model family (the same figures the Governance page reports). */
export const MODEL_RECORD = [
  { m: 'Pump failure', n: 41, ok: 36 }, { m: 'Blockage', n: 27, ok: 21 }, { m: 'Overflow risk', n: 22, ok: 19 }, { m: 'Compliance risk', n: 14, ok: 12 }, { m: 'TSE balance', n: 19, ok: 17 },
];
export const RECORD_TOTAL = { n: MODEL_RECORD.reduce((a, m) => a + m.n, 0), ok: MODEL_RECORD.reduce((a, m) => a + m.ok, 0) };

export interface WhatIf { label: string; unit: string; min: number; max: number; step: number; start: number; out: (v: number) => { head: string; sub: string; risk: number } }
export interface AiOption { name: string; outcome: string; risk: string; cost: string; verdict: 'Baseline' | 'Recommended' | 'Rejected'; why: string }
export interface AiMeta {
  model: { name: string; kind: string; inputs: string[]; refresh: string; record: { family: string; n: number; ok: number } };
  confidence: { name: string; v: number; note: string }[];
  options: AiOption[]; whatIf: WhatIf | null; whatIfNote?: string; guard: string[];
}
const aed = (v: number) => `AED ${fmtInt(v)}`;
const REC = (family: string) => { const r = MODEL_RECORD.find(m => m.m === family)!; return { family, n: r.n, ok: r.ok }; };

/** Everything the "How the AI reached this" panel shows. Numbers come from the same models and advisory record as the rest of the console. */
export function aiMeta(id: UcId, adv: Advisory | undefined, d: UcDetail, tse: { before: ZoneModel[]; after: ZoneModel[]; plan: BalancePlan }): AiMeta {
  const conf = adv?.conf ?? 80;
  const off: Record<UcId, number[]> = { balance: [3, 2, -3, -2], blockage: [4, 1, -2, -3], pump: [3, 3, -2, -4], stp: [2, 3, -1, -4], irrigation: [4, 1, -2, -3], 'tse-anomaly': [2, 4, -3, -3] };
  const names = [['Signal strength', 'How far live readings sit from the baseline'], ['Pattern match', 'Similarity to labelled past events'], ['Model agreement', 'Share of ensemble members that agree'], ['Data completeness', 'Sensor coverage and freshness']];
  const confidence = names.map(([name, note], i) => ({ name, note, v: clamp(conf + off[id][i], 40, 99) }));
  const guard = [
    'Advisory only: the platform never sets a pump, valve or setpoint. A crew or operator makes the change in SCADA.',
    `Needs ${adv ? `L${adv.level}` : 'the right'} approval; escalation moves one level at a time.`,
    'Every approval, escalation and rejection is written to the audit trail with role and time.',
    'After the change, the platform reads the result back from SCADA and re-scores the model.',
  ];
  const t = d.trend;
  switch (id) {
    case 'blockage': {
      const pNow = t ? Math.round(t.hist[t.hist.length - 1]) : 66, p72 = t ? Math.round(t.fc[t.fc.length - 1]) : 84;
      return { model: { name: 'Astrikos Diagnose · Blockage', kind: 'Gradient-boosted segment classifier + library of 6 historic blockages', inputs: ['Downstream flow vs baseline', 'Wet-well level and fill rate', 'Level–flow curve shift', 'Time since last jetting', 'Grease and age index of the segment'], refresh: 'every 10 s', record: REC('Blockage') }, confidence, guard,
        options: [
          { name: 'Do nothing', outcome: `Blockage probability ${pNow}% now, ${p72}% in 72 h`, risk: `${p72}% chance of surcharge`, cost: aed(95000), verdict: 'Baseline', why: 'Level keeps rising with every pump healthy.' },
          { name: 'Jet DR-S-14 and inspect by CCTV', outcome: 'Flow back to baseline, level falls', risk: 'Under 10%', cost: aed(6500), verdict: 'Recommended', why: 'Removes the deposit itself, and the CCTV check confirms it.' },
          { name: 'Divert flow to Al Garhoud PS only', outcome: 'Level held for about 18 h', risk: '≈ 35%', cost: aed(18000), verdict: 'Rejected', why: 'Buys time but leaves the blockage; Al Garhoud has limited spare capacity.' },
        ],
        whatIf: { label: 'If the jetting crew starts after…', unit: 'h', min: 0, max: 72, step: 4, start: 0, out: h => { const r = Math.round(6 + (p72 - 6) * Math.pow(h / 72, 1.5)); // acting at once leaves about 6%; the risk climbs toward the 72 h forecast the longer the crew waits
         return { head: `${r}% chance of overflow`, sub: `Expected cost ${aed(Math.round((r / 100) * 95000))} · crew dispatched in ${h} h`, risk: r }; } } };
    }
    case 'pump': {
      const rul = EQUIP.find(e => e.id === 'P-0101-P3')?.rul ?? 16;
      return { model: { name: 'Astrikos Diagnose · Pump health', kind: 'Vibration-spectrum model + remaining-life regression', inputs: ['Drive-end vibration and spectrum', 'Motor current', 'Bearing temperature', 'Efficiency vs the pump’s own baseline', 'Run hours'], refresh: 'every 10 s', record: REC('Pump failure') }, confidence, guard,
        options: [
          { name: 'Run to failure', outcome: `Unplanned failure in about ${rul} days`, risk: 'Trip at the evening peak', cost: aed(42000), verdict: 'Baseline', why: 'Reactive repairs cost about three times planned work.' },
          { name: 'Planned bearing replacement in the next window', outcome: 'P3 back to baseline vibration', risk: 'Under 5%', cost: aed(14000), verdict: 'Recommended', why: 'Fixes the cause inside the failure window with a standby pump covering.' },
          { name: 'Keep a spare pump on site and wait', outcome: 'Failure covered by the spare', risk: '≈ 25% of a missed peak', cost: aed(30000), verdict: 'Rejected', why: 'Costs more than planned work and still risks a trip.' },
        ],
        whatIf: { label: 'If the bearing replacement is delayed by…', unit: 'days', min: 0, max: 21, step: 1, start: 5, out: dly => { const p = 1 - Math.exp(-Math.pow(dly / (rul * 1.1), 2.4)); return { head: `${Math.round(p * 100)}% chance P3 fails first`, sub: `Expected cost ${aed(Math.round(p * 42000 + (1 - p) * 14000))} · remaining life ${rul} days`, risk: Math.round(p * 100) }; } } };
    }
    case 'stp':
      return { model: { name: 'Astrikos Process', kind: 'Digital twin of the aeration basin + compliance-risk forecaster', inputs: ['Dissolved oxygen by basin', 'Blower specific energy', 'Effluent ammonia (NH₄-N)', 'Plant load vs design', 'Influent ammonia load'], refresh: 'every 1 min', record: REC('Compliance risk') }, confidence, guard,
        options: [
          { name: 'Leave the DO setpoint at 2.4 mg/L', outcome: 'About 1.9 MWh/day wasted overnight', risk: 'None to compliance', cost: `${aed(17000)}/month`, verdict: 'Baseline', why: 'Safe but wasteful; ammonia is at 42% of its limit.' },
          { name: 'Lower in steps: 2.4 → 2.2 → 2.0 → 1.9 mg/L', outcome: 'Saves 1.9 MWh/day, ammonia stays under 3 mg/L', risk: 'Under 3%', cost: `${aed(0)} (saves ${aed(17000)}/month)`, verdict: 'Recommended', why: 'Each 2 h hold checks ammonia before the next step.' },
          { name: 'Drop straight to 1.5 mg/L', outcome: 'Saves about 3 MWh/day', risk: '≈ 9% chance of an ammonia exceedance', cost: 'Penalty exposure AED 60,000', verdict: 'Rejected', why: 'Too aggressive for the evening ammonia peak.' },
        ],
        whatIf: { label: 'If the lowest DO setpoint is…', unit: 'mg/L', min: 1.5, max: 2.4, step: 0.1, start: 1.9, out: x => { const save = Math.max(0, (1.9 * (2.4 - x)) / 0.5); const risk = clamp(Math.round((1.5 + Math.max(0, 1.8 - x) * 25) * 10) / 10, 0, 99); return { head: `${fmtDec(save, 1)} MWh/day saved`, sub: `Compliance risk ${fmtDec(risk, 1)}% against the 5 mg/L ammonia limit`, risk }; } } };
    case 'irrigation': {
      const { saved, evap } = irrigationSavings();
      return { model: { name: 'Astrikos ET₀ scheduler', kind: 'FAO-56 Penman–Monteith ET₀ + zone demand model', inputs: ['Air temperature', 'Relative humidity', 'Wind speed', 'Solar radiation', 'Soil moisture and zone areas'], refresh: 'every hour', record: REC('TSE balance') }, confidence, guard,
        options: [
          { name: 'Keep the fixed calendar', outcome: `${fmtInt(FIXED7)} m³ a week regardless of weather`, risk: 'Over-waters cool days, short on the hottest', cost: `${aed(Math.round((saved + evap) * 0.9))} of water above demand`, verdict: 'Baseline', why: 'The calendar ignores the ET₀ swing across the week.' },
          { name: 'Size cycles from ET₀ and move them to early morning', outcome: `${fmtInt(saved + evap)} m³ saved in 7 days`, risk: 'Low; checked by soil moisture', cost: aed(0), verdict: 'Recommended', why: 'Both the volume and the time of day follow the weather.' },
          { name: 'Only move cycles earlier', outcome: `${fmtInt(evap)} m³ saved`, risk: 'Low', cost: aed(0), verdict: 'Rejected', why: 'Leaves most of the over-watering on the cooler days.' },
        ],
        whatIf: { label: 'If this share of zone cycles is moved to early morning…', unit: '%', min: 0, max: 100, step: 10, start: 100, out: s => { const w = Math.round(saved + (evap * s) / 100); return { head: `${fmtInt(w)} m³ saved over 7 days`, sub: `Worth ${aed(Math.round(w * 0.9))} at AED 0.90/m³ · ${s}% of cycles shifted`, risk: Math.round(100 - (w / (saved + evap)) * 100) }; } } };
    }
    case 'tse-anomaly':
      return { model: { name: 'Astrikos Diagnose · Network anomaly', kind: 'Multi-variable root-cause ranking (pump side vs network side)', inputs: ['Pump discharge pressure', 'Motor current', 'Downstream zone pressure', 'Flow at the station', 'Valve position feedback'], refresh: 'every 10 s', record: REC('TSE balance') }, confidence, guard,
        options: [
          { name: 'Leave it and watch', outcome: 'Z2 pressure below 3.0 bar in about 12 h', risk: 'Sprinkler coverage lost', cost: aed(12000), verdict: 'Baseline', why: 'The fall is steady, not a sensor blip.' },
          { name: 'Verify the transmitter, then inspect valve CH-08', outcome: 'Restriction found and cleared', risk: 'Low', cost: aed(1500), verdict: 'Recommended', why: 'The pump is normal, so the restriction ranks first at 56%.' },
          { name: 'Overhaul pump IPS-03', outcome: 'Pump unchanged: pressure still low', risk: 'Wrong fix', cost: aed(18000), verdict: 'Rejected', why: 'Discharge and motor current are normal; the pump is not the cause.' },
        ],
        whatIf: { label: 'If valve CH-08 is inspected after…', unit: 'h', min: 0, max: 24, step: 2, start: 2, out: h => { const p = 3.4 - 0.033 * h; return { head: `Z2 pressure ${fmtDec(p, 2)} bar`, sub: p < 3.0 ? 'Below 3.0 bar: sprinkler coverage is lost' : 'Stays above 3.0 bar', risk: clamp(Math.round(((3.4 - p) / 0.8) * 100), 0, 100) }; } } };
    default: {
      const a = tse.plan.actions; const w0 = Math.min(...tse.before.map(z => z.cover)), w1 = Math.min(...tse.after.map(z => z.cover));
      return { model: { name: 'Astrikos Balance', kind: 'Hydraulic + storage + quality optimiser with ET₀-driven demand', inputs: ['STP TSE output forecast', 'Zone demand (ET₀-driven)', 'Reservoir levels', 'Link capacities between zones', 'Quality class limits'], refresh: 'every 30 min', record: REC('TSE balance') }, confidence, guard,
        options: [
          { name: 'Do nothing', outcome: `Worst zone ${Math.round(w0)}%, network ${Math.round(coverOf(tse.before))}%`, risk: `${fmtInt(tse.plan.econ.unmet0)} m³ unmet`, cost: `${aed(tse.plan.econ.cost0)} to cover the gap with potable water`, verdict: 'Baseline', why: 'Heat and a lower STP output leave Z4 and Z5 short.' },
          { name: 'Reallocate between zones only', outcome: `Worst zone ${(w0 + a[0].dWorst).toFixed(0)}%`, risk: 'Still short', cost: aed(0), verdict: 'Rejected', why: `Only ${fmtInt(a[0].m3)} m³ is available: donor zones have little surplus.` },
          { name: 'Reallocate + shift windows + limited potable top-up', outcome: `Worst zone ${Math.round(w1)}%, network ${Math.round(coverOf(tse.after))}%`, risk: `${fmtInt(tse.plan.econ.unmet1)} m³ left unmet`, cost: aed(tse.plan.econ.costWith), verdict: 'Recommended', why: 'Closes most of the gap with the smallest potable use.' },
        ],
        whatIf: null, whatIfNote: 'The STP output slider in section 1 is this use case’s what-if. Move it and the plan, KPIs, map and this advisory all recompute together.' };
    }
  }
}
const FIXED7 = 26500 * 7;
