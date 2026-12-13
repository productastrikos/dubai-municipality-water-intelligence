import type { Advisory, Level, Step } from '../data/types';
import { fmtHM } from '../data/sim';
import { DEFAULT_OUT, S_TOT, coverOf, tseBalance } from './tse';

export const BAL_ID = 'ADV-3040';
const NOW0 = Date.now();
const pct = (v: number) => `${Math.round(v)}%`;
const n = (v: number) => Math.round(v).toLocaleString('en-US');

/** The plant-to-irrigation balancing advisory is rebuilt from the zone model whenever the STP output slider moves
 *  (or the clock hour changes). Every number in its text comes from `tseBalance`, the same call the detail view,
 *  KPIs and map use, so they always agree. Lifecycle fields carry over from `prev`. */
export function balanceAdv(out: number = DEFAULT_OUT, prev?: Advisory, tick = 1): Advisory {
  const { before, plan, after } = tseBalance(tick, out);
  const short = before.filter(z => z.cover < 95).sort((a, b) => a.cover - b.cover);
  const worst = short[0]; const worstAfter = worst ? after.find(z => z.id === worst.id)! : undefined;
  const net0 = coverOf(before), net1 = coverOf(after);
  const sev: Advisory['sev'] = !worst ? 'S3' : worst.cover < 85 ? 'S1' : 'S2';
  const { econ } = plan; const [aR, aS, aT] = plan.actions;
  const parts = [
    aR.m3 > 0 ? `reallocate ${n(aR.m3)} m³ between zones` : '',
    aS.m3 > 0 ? `shift ${n(aS.m3)} m³ of non-critical irrigation into spare overnight hours (the ADV-3007 schedule change)` : '',
    aT.m3 > 0 ? `top up ${n(aT.m3)} m³ of potable water for ${plan.topups.map(t => t.zone).join(' and ')}` : '',
  ].filter(Boolean);
  const steps: Step[] = [
    ...(aR.m3 > 0 ? [{ text: `Reallocate TSE: ${plan.transfers.map(t => `${t.from} → ${t.to} ${n(t.m3)} m³`).join(', ')} (${n(aR.m3)} m³)`, owner: 'Plant Manager · TSE operations', level: 3 as Level }] : []),
    ...(aS.m3 > 0 ? [{ text: `Shift non-critical irrigation windows in ${plan.shifts.map(s => s.zone).join(', ')}: ${n(aS.m3)} m³ moves to spare overnight hours`, owner: 'Plant Manager · TSE operations', level: 3 as Level }] : []),
    ...(aT.m3 > 0 ? [{ text: `Limited potable top-up: ${plan.topups.map(t => `${t.zone} ${n(t.m3)} m³`).join(', ')} (${n(aT.m3)} m³, AED ${n(econ.costWith)})`, owner: 'Plant Manager · TSE operations', level: 3 as Level }] : []),
    { text: 'Apply the valve, schedule and top-up setpoints in SCADA', owner: 'Operator · TSE', level: 1 },
    { text: 'Re-run the balance every 30 minutes and confirm coverage after the first irrigation window', owner: 'Platform · Supervisor', level: 2 },
  ];
  const level = 3 as Level;
  const stale = prev && prev.stage >= 2;
  const status: Advisory['status'] = prev?.status === 'rejected' ? 'rejected' : !worst && !stale ? 'cleared' : 'open';
  const outM3 = Math.round((S_TOT * out) / 100);
  const gapZones = short.map(z => `${z.id} ${pct(z.cover)}`).join(', ');
  return {
    id: BAL_ID, sev, pages: ['hub', 'tse'], sector: 'tse', assetId: 'STP-WAR', asset: 'Plant-to-irrigation balance · STP → TSE network',
    scada: out >= 100 ? 'No SCADA alarm · platform forecast of TSE supply' : `STP TSE OUTPUT FORECAST ${pct(out)} OF NOMINAL (${n(outM3)} m³/h)`,
    alarmAt: prev?.alarmAt ?? fmtHM(NOW0 - 22 * 60000),
    diagnosis: worst
      ? `STP output to the TSE network is forecast at ${pct(out)} of nominal while heat lifts irrigation demand. ${short.length} zone${short.length > 1 ? 's' : ''} fall short over 48 h: ${gapZones}. Unmet demand is ${n(econ.unmet0)} m³.`
      : `STP output of ${pct(out)} of nominal covers every zone's 48 h demand. No shortfall is forecast.`,
    prediction: worst ? `Without action ${worst.id} covers ${pct(worst.cover)} of its demand and the network ${pct(net0)} (next 48 h).` : `Network coverage stays at ${pct(net0)} (next 48 h).`,
    solution: worst
      ? `Combine three actions: ${parts.join('; ')}. Reallocation alone cannot close a gap this size. Worst zone ${worst.id} ${pct(worst.cover)} → ${pct(worstAfter!.cover)}; network ${pct(net0)} → ${pct(net1)}.`
      : 'No action needed.',
    conf: Math.round(Math.max(70, Math.min(92, 92 - (100 - out) * 0.15))),
    evidence: [
      `STP TSE output forecast ${pct(out)} of nominal; Warsan reduced while ammonia is controlled`,
      `Heat factor 1.22 in Z4 raises demand; Z4 reservoir at 31%`,
      `Contribution to the worst zone: reallocation +${aR.dWorst.toFixed(1)} pts, window shift +${aS.dWorst.toFixed(1)} pts, potable top-up +${aT.dWorst.toFixed(1)} pts`,
    ],
    steps, impact: worst ? `Landscape in ${short.map(z => z.id).join(', ')} is under-irrigated: ${n(econ.unmet0)} m³ short. Covering that with potable water would cost about AED ${n(econ.cost0)}; with the plan the potable top-up is AED ${n(econ.costWith)}.` : 'No impact expected.',
    level, routedTo: prev?.routedTo ?? 3, stage: prev?.stage ?? 1, status, cost: econ.cost0, category: 'TSE balance',
    engine: 'Astrikos Balance · hydraulic + storage + quality model', source: 'model', created: prev?.created ?? NOW0 - 22 * 60000,
    escalateAt: sev === 'S1' ? (prev?.escalateAt ?? NOW0 + 12 * 60000) : prev?.escalateAt, wo: prev?.wo,
  };
}
