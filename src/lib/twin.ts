import { SEGMENTS, SPS, clamp, pumpsOf } from '../data/sim';

export interface TwinState { rain: number; dur: number; out: Record<string, number> }
export interface TwinRow {
  id: string; name: string; dry: number; rainIn: number; cap: number; level0: number; peak: number; risk: number; hours: number | null;
  tone: 'success' | 'warning' | 'danger'; ready: boolean; profile: number[]; pumpsAvail: number; pumpsTotal: number;
}
export interface TwinResult {
  rows: TwinRow[]; atRisk: TwinRow[]; firstHours: number | null; first?: TwinRow; ready: number; spare: number;
  segments: { id: string; name: string; prob: number; station: string }[]; blockHigh: number; totalIn: number; totalCap: number;
}
export interface PlanAction { id: string; text: string; owner: string; level: 1 | 2 | 3 | 4; stationId: string }

const STEP = 0.25, HORIZON = 12;
const TANKER_M3H = 80;

function simStation(level0: number, well: number, dry: number, rainPeak: number, cap: number, dur: number, tanker: number) {
  let lvl = level0; let hours: number | null = null; let peak = lvl; const profile: number[] = [lvl];
  for (let k = 1; k <= HORIZON / STEP; k++) {
    const t = k * STEP;
    const ramp = t <= dur ? Math.min(1, t / 2) : Math.max(0, 1 - (t - dur) / 2);
    const net = dry + rainPeak * ramp - cap - tanker;
    lvl = clamp(lvl + (net / well) * 100 * STEP, 8, 140);
    if (lvl > peak) peak = lvl;
    if (hours === null && lvl >= 95) hours = t;
    if (k % 4 === 0) profile.push(lvl);
  }
  return { peak, hours, profile };
}

export function planFor(before: TwinResult): PlanAction[] {
  const risky = before.atRisk.slice(0, 3);
  const out: PlanAction[] = [];
  risky.forEach(r => {
    out.push({ id: `${r.id}-drain`, text: `Pre-drain ${r.name} wet well to 45%`, owner: 'Supervisor · shift lead', level: 2, stationId: r.id });
    out.push({ id: `${r.id}-divert`, text: `Divert 15% of ${r.name} inflow to its neighbour station`, owner: 'Plant Manager · Operations', level: 3, stationId: r.id });
  });
  risky.slice(0, 2).forEach(r => out.push({ id: `${r.id}-tanker`, text: `Stage a 20 m³ tanker at ${r.name}`, owner: 'Plant Manager · Operations', level: 3, stationId: r.id }));
  return out;
}

export function runTwin(s: TwinState, plan?: PlanAction[]): TwinResult {
  const drain = new Set((plan ?? []).filter(p => p.id.endsWith('-drain')).map(p => p.stationId));
  const divert = new Set((plan ?? []).filter(p => p.id.endsWith('-divert')).map(p => p.stationId));
  const tanker = new Set((plan ?? []).filter(p => p.id.endsWith('-tanker')).map(p => p.stationId));
  const extra: Record<string, number> = {};
  const raw = SPS.map(st => {
    const pumps = pumpsOf(st);
    const avail = pumps.filter(p => p.state === 'Running' || p.state === 'Standby').length;
    const availEff = Math.max(0, avail - (s.out[st.id] ?? 0));
    const rainIn = s.rain * st.catch * st.ii * 10;
    let dry = st.dry; let rainPeak = rainIn;
    if (divert.has(st.id)) { const mv = 0.15 * (dry + rainIn); dry -= (mv * dry) / (dry + rainIn); rainPeak -= (mv * rainIn) / (dry + rainIn + 1e-9); extra[st.neighbour] = (extra[st.neighbour] ?? 0) + mv; }
    return { st, avail, availEff, rainIn, dry, rainPeak, pumps };
  });
  const rows: TwinRow[] = raw.map(r => {
    const st = r.st;
    const cap = st.pumpCap * r.availEff;
    const level0 = drain.has(st.id) ? Math.min(st.level0, 45) : st.level0;
    const sim = simStation(level0, st.well, r.dry + (extra[st.id] ?? 0), r.rainPeak, cap, s.dur, tanker.has(st.id) ? TANKER_M3H : 0);
    const risk = Math.round(clamp(100 / (1 + Math.exp(-(sim.peak - 88) / 5)), 0, 100));
    const tone: TwinRow['tone'] = risk >= 50 ? 'danger' : risk >= 25 ? 'warning' : 'success';
    const ready = risk < 25 && r.pumps.every(p => p.state === 'Running' || p.state === 'Standby') && (s.out[st.id] ?? 0) === 0;
    return { id: st.id, name: st.name, dry: Math.round(r.dry + (extra[st.id] ?? 0)), rainIn: Math.round(r.rainPeak), cap, level0, peak: Math.round(sim.peak), risk, hours: sim.hours, tone, ready, profile: sim.profile, pumpsAvail: r.availEff, pumpsTotal: st.n };
  });
  const atRisk = rows.filter(r => r.risk >= 50).sort((a, b) => (a.hours ?? 99) - (b.hours ?? 99) || b.risk - a.risk);
  const first = atRisk.find(r => r.hours !== null);
  const totalIn = rows.reduce((a, r) => a + r.dry + r.rainIn, 0);
  const totalCap = rows.reduce((a, r) => a + r.cap, 0);
  const segments = SEGMENTS.map(g => ({ id: g.id, name: g.name, station: g.station, prob: Math.round(clamp(g.base + s.rain * 0.55 + (s.out[g.station] ?? 0) * 4, 3, 97)) })).sort((a, b) => b.prob - a.prob);
  return {
    rows, atRisk, first, firstHours: first?.hours ?? null, ready: rows.filter(r => r.ready).length,
    spare: totalCap > 0 ? Math.max(0, ((totalCap - totalIn) / totalCap) * 100) : 0, segments, blockHigh: segments.filter(g => g.prob >= 70).length, totalIn, totalCap,
  };
}

export const DEFAULT_TWIN: TwinState = { rain: 18, dur: 4, out: {} };
