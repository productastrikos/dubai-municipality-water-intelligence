import { ZONES } from '../data/sim';

/** Nominal TSE the three plants can send to the irrigation network (m³/h, simulated). */
export const S_TOT = 8400;
/** Forecast STP TSE output, % of nominal, in the default scenario. The balancing slider moves around this value. */
export const BASE_OUT = 90;
/** Where the demo opens: STP output forecast at 70% of nominal, a visible problem. */
export const DEFAULT_OUT = 70;
export const OUT_MIN = 50, OUT_MAX = 110;
export const POTABLE_AED_M3 = 7; // illustrative

const WIN: Record<string, number> = { Z1: 4, Z2: 3, Z3: 2, Z4: 5, Z5: 22, Z6: 4 };
const CAPF: Record<string, number> = { Z1: 1.25, Z2: 1.0, Z3: 1.2, Z4: 1.12, Z5: 1.04, Z6: 1.3 };
export const WIN_TXT = (z: string) => `${String(WIN[z]).padStart(2, '0')}:00–${String((WIN[z] + 3) % 24).padStart(2, '0')}:00`;

export interface ZoneModel {
  id: string; name: string; demand: number[]; supply: number[]; demandTot: number; supplyTot: number; cover: number; res: number; pBar: number; eff: number; loss: number; supplied: number;
  /** m³ received (+) or released (−) by the reallocation plan; 0 when the plan is not applied. */
  moved: number;
  /** m³ of non-critical irrigation shifted out of the short window into spare hours. */
  shifted: number;
  /** m³ of potable top-up added. */
  potable: number;
}

/** Zone supply and demand for the next 48 h. `out` is the STP TSE output (% of nominal); the default scenario is BASE_OUT. */
function base(_tick: number, out: number): ZoneModel[] {
  const h0 = (new Date().getUTCHours() + 4) % 24; const f = out / BASE_OUT;
  return ZONES.map(z => {
    const supplied = S_TOT * z.supplyShare; const cap = supplied * CAPF[z.id] * f;
    const demand: number[] = [], supply: number[] = [];
    for (let k = 0; k < 48; k++) {
      const hr = (h0 + k) % 24; const inWin = (hr - WIN[z.id] + 24) % 24 < 3; const day2 = k >= 24;
      const d = (inWin ? z.peak * z.heat : z.peak * 0.06) * (day2 && z.id === 'Z4' ? 1.04 : 1);
      const decl = z.id === 'Z4' ? 1 - 0.14 * (k / 47) : z.id === 'Z5' ? 1 - 0.08 * (k / 47) : 1;
      demand.push(Math.round(d)); supply.push(Math.round(inWin ? cap * decl : cap * 0.4));
    }
    return stats({ id: z.id, name: z.name, demand, supply, res: z.res, pBar: z.pBar, eff: z.eff * 100, loss: supplied * (1 - z.eff), supplied, moved: 0, shifted: 0, potable: 0 });
  });
}
function stats(z: Omit<ZoneModel, 'demandTot' | 'supplyTot' | 'cover'>): ZoneModel {
  const dt = z.demand.reduce((a, b) => a + b, 0); const covered = z.demand.reduce((a, d, i) => a + Math.min(d, z.supply[i]), 0);
  return { ...z, demandTot: dt, supplyTot: z.supply.reduce((a, b) => a + b, 0), cover: (covered / dt) * 100 };
}

/* ---------- reallocation plan (STP → zones) ---------- */
export interface Transfer { from: string; to: string; m3: number; rate: number; limit: 'allocation' | 'storage' | 'hydraulic' | 'need' }
export interface ActionResult { key: 'realloc' | 'shift' | 'topup'; label: string; m3: number; worst: number; network: number; dWorst: number; dNetwork: number }
export interface Econ { unmet0: number; unmet1: number; cost0: number; costWith: number; net: number; topupM3: number }
export interface BalancePlan {
  transfers: Transfer[]; need: Record<string, number>; closed: Record<string, number>; residual: Record<string, number>;
  rules: { hydraulic: number; storage: number; quality: string; allocation: number };
  shifts: { zone: string; m3: number }[]; topups: { zone: string; m3: number; cost: number }[];
  actions: ActionResult[]; econ: Econ;
}
/** Zones that share a main, so water can move between them. */
const LINKS: [string, string][] = [['Z1', 'Z2'], ['Z1', 'Z5'], ['Z1', 'Z6'], ['Z2', 'Z6'], ['Z3', 'Z6'], ['Z3', 'Z4'], ['Z4', 'Z6']];
const HYD = 450;   // m³/h per link while the receiving zone is irrigating
const ALLOC = 0.8; // a donor may release at most 80% of its surplus
export const PLAN_RULES = { hydraulic: HYD, storage: 40, quality: 'Z5 coastal parks accept only Z1 (class A) water', allocation: ALLOC * 100 };
const storeFactor = (res: number) => Math.min(1, Math.max(0, (res - 40) / 30)); // donors below 40% reservoir release nothing

function deficit(z: ZoneModel) { let s = 0, h = 0; z.demand.forEach((d, i) => { const g = d - z.supply[i]; if (g > 0) { s += g; h++; } }); return { short: s, hours: h }; }
function surplus(z: ZoneModel, peak: number) { let s = 0; z.demand.forEach((d, i) => { if (d >= peak * 0.5 && z.supply[i] > d) s += z.supply[i] - d; }); return s; }

export function planOf(zs: ZoneModel[]): BalancePlan {
  const need: Record<string, number> = {}, avail: Record<string, number> = {}, hrs: Record<string, number> = {};
  zs.forEach(z => { const d = deficit(z); const peak = ZONES.find(x => x.id === z.id)!.peak; need[z.id] = d.short; hrs[z.id] = d.hours; avail[z.id] = z.cover >= 99.5 ? surplus(z, peak) * ALLOC * storeFactor(z.res) : 0; });
  const linkUsed: Record<string, number> = {};
  const transfers: Transfer[] = []; const closed: Record<string, number> = {};
  [...zs].filter(z => need[z.id] > 1).sort((a, b) => a.cover - b.cover).forEach(r => {
    let left = need[r.id];
    const donors = LINKS.flatMap(([a, b]) => (a === r.id ? [b] : b === r.id ? [a] : [])).filter(d => r.id !== 'Z5' || d === 'Z1').sort((a, b) => avail[b] - avail[a]);
    donors.forEach(d => {
      if (left <= 1 || avail[d] <= 1) return;
      const key = [d, r.id].sort().join('-'); const linkCap = HYD * hrs[r.id] - (linkUsed[key] ?? 0);
      const take = Math.min(left, avail[d], Math.max(0, linkCap));
      if (take <= 1) return;
      const limit: Transfer['limit'] = take === left ? 'need' : take === linkCap ? 'hydraulic' : (ZONES.find(x => x.id === d)!.res < 70 ? 'storage' : 'allocation');
      transfers.push({ from: d, to: r.id, m3: Math.round(take), rate: Math.round(take / Math.max(1, hrs[r.id])), limit });
      avail[d] -= take; left -= take; linkUsed[key] = (linkUsed[key] ?? 0) + take; closed[r.id] = (closed[r.id] ?? 0) + take;
    });
  });
  const residual: Record<string, number> = {}; zs.forEach(z => { residual[z.id] = Math.max(0, need[z.id] - (closed[z.id] ?? 0)); });
  return { transfers, need, closed, residual, rules: PLAN_RULES, shifts: [], topups: [], actions: [], econ: { unmet0: 0, unmet1: 0, cost0: 0, costWith: 0, net: 0, topupM3: 0 } };
}

function applyPlan(zs: ZoneModel[], plan: BalancePlan): ZoneModel[] {
  return zs.map(z => {
    const supply = z.supply.slice(); let moved = 0;
    const got = plan.transfers.filter(t => t.to === z.id).reduce((a, t) => a + t.m3, 0);
    if (got > 0) { const gaps = z.demand.map((d, i) => Math.max(0, d - z.supply[i])); const tot = gaps.reduce((a, b) => a + b, 0) || 1; gaps.forEach((g, i) => { supply[i] = Math.round(supply[i] + (got * g) / tot); }); moved = got; }
    const gave = plan.transfers.filter(t => t.from === z.id).reduce((a, t) => a + t.m3, 0);
    if (gave > 0) { const peak = ZONES.find(x => x.id === z.id)!.peak; const sp = z.demand.map((d, i) => (d >= peak * 0.5 && z.supply[i] > d ? z.supply[i] - d : 0)); const tot = sp.reduce((a, b) => a + b, 0) || 1; sp.forEach((s, i) => { supply[i] = Math.round(supply[i] - (gave * s) / tot); }); moved = -gave; }
    return stats({ ...z, supply, moved });
  });
}

/* ---------- (b) shift non-critical irrigation windows (the ADV-3007 schedule change) ---------- */
const SHIFT_FRAC = 0.2; // up to 30% of a short zone's in-window demand is non-critical landscape that can move to spare hours
function shiftPlan(zs: ZoneModel[]): { zone: string; m3: number }[] {
  return zs.flatMap(z => {
    const peak = ZONES.find(x => x.id === z.id)!.peak; let mov = 0, spare = 0;
    z.demand.forEach((d, i) => { const g = d - z.supply[i]; if (g > 0) mov += Math.min(g, SHIFT_FRAC * d); else if (d < peak * 0.5) spare += z.supply[i] - d; });
    const m3 = Math.min(mov, spare); return m3 > 1 ? [{ zone: z.id, m3: Math.round(m3) }] : [];
  });
}
function applyShift(zs: ZoneModel[], shifts: { zone: string; m3: number }[]): ZoneModel[] {
  return zs.map(z => {
    const sh = shifts.find(x => x.zone === z.id); if (!sh) return z;
    const peak = ZONES.find(x => x.id === z.id)!.peak; const demand = z.demand.slice();
    const mv = z.demand.map((d, i) => { const g = d - z.supply[i]; return g > 0 ? Math.min(g, SHIFT_FRAC * d) : 0; }); const mt = mv.reduce((a, b) => a + b, 0) || 1;
    const sp = z.demand.map((d, i) => (d < peak * 0.5 && z.supply[i] > d ? z.supply[i] - d : 0)); const st = sp.reduce((a, b) => a + b, 0) || 1;
    demand.forEach((_, i) => { demand[i] = Math.round(z.demand[i] - (mv[i] * sh.m3) / mt + (sp[i] * sh.m3) / st); });
    return stats({ ...z, demand, shifted: sh.m3 });
  });
}

/* ---------- (c) limited potable top-up for the highest-priority zones ---------- */
export const TOPUP_CAP = 1600; // m³ over 48 h (potable allocation)
/** Priority by what the landscape is: arterial corridor and public parks first. */
export const ZONE_PRIORITY = ['Z1', 'Z5', 'Z4', 'Z2', 'Z3', 'Z6'];
function topupPlan(zs: ZoneModel[]): { zone: string; m3: number; cost: number }[] {
  let left = TOPUP_CAP; const out: { zone: string; m3: number; cost: number }[] = [];
  ZONE_PRIORITY.forEach(id => { const z = zs.find(x => x.id === id)!; const short = z.demand.reduce((a, d, i) => a + Math.max(0, d - z.supply[i]), 0); const m3 = Math.min(short, left); if (m3 > 1) { out.push({ zone: id, m3: Math.round(m3), cost: Math.round(m3 * POTABLE_AED_M3) }); left -= m3; } });
  return out;
}
function applyTopup(zs: ZoneModel[], tops: { zone: string; m3: number }[]): ZoneModel[] {
  return zs.map(z => {
    const t = tops.find(x => x.zone === z.id); if (!t) return z;
    const gaps = z.demand.map((d, i) => Math.max(0, d - z.supply[i])); const tot = gaps.reduce((a, b) => a + b, 0) || 1; const supply = z.supply.slice();
    gaps.forEach((g, i) => { supply[i] = Math.round(supply[i] + (t.m3 * g) / tot); });
    return stats({ ...z, supply, potable: t.m3 });
  });
}

const unmetOf = (m: ZoneModel[]) => m.reduce((a, z) => a + (z.demandTot - (z.cover / 100) * z.demandTot), 0);
const worstOf = (m: ZoneModel[]) => Math.min(...m.map(z => z.cover));

/** The combined plan, computed from one zone model: (a) reallocate, (b) shift windows, (c) potable top-up. */
export function tseBalance(tick: number, out = BASE_OUT) {
  const before = base(tick, out);
  const plan = planOf(before); const s1 = applyPlan(before, plan);
  const shifts = shiftPlan(s1); const s2 = applyShift(s1, shifts);
  const topups = topupPlan(s2); const after = applyTopup(s2, topups);
  const mk = (key: ActionResult['key'], label: string, m3: number, prev: ZoneModel[], cur: ZoneModel[]): ActionResult => ({ key, label, m3, worst: worstOf(cur), network: coverOf(cur), dWorst: worstOf(cur) - worstOf(prev), dNetwork: coverOf(cur) - coverOf(prev) });
  const actions = [
    mk('realloc', 'Reallocate TSE between zones', plan.transfers.reduce((a, t) => a + t.m3, 0), before, s1),
    mk('shift', 'Shift non-critical irrigation windows (ADV-3007 schedule change)', shifts.reduce((a, x) => a + x.m3, 0), s1, s2),
    mk('topup', 'Limited potable top-up, highest-priority zones', topups.reduce((a, x) => a + x.m3, 0), s2, after),
  ];
  const unmet0 = unmetOf(before), unmet1 = unmetOf(after); const topupM3 = topups.reduce((a, x) => a + x.m3, 0);
  const cost0 = Math.round(unmet0 * POTABLE_AED_M3), costWith = Math.round(topupM3 * POTABLE_AED_M3);
  const full: BalancePlan = { ...plan, shifts, topups, actions, econ: { unmet0, unmet1, cost0, costWith, net: cost0 - costWith, topupM3 } };
  return { before, plan: full, after, stages: [before, s1, s2, after] };
}
/** Zone model for the next 48 h. With `applied`, the approved combined plan is in effect. */
export function tseModel(tick: number, out = BASE_OUT, applied = false): ZoneModel[] {
  const b = tseBalance(tick, out); return applied ? b.after : b.before;
}

export const worstCover = (tick: number, out = BASE_OUT, applied = false) => Math.min(...tseModel(tick, out, applied).map(z => z.cover));
export const coverOf = (m: ZoneModel[]) => { const d = m.reduce((a, z) => a + z.demandTot, 0); return (m.reduce((a, z) => a + (z.cover / 100) * z.demandTot, 0) / d) * 100; };
export const networkCover = (tick: number, out = BASE_OUT, applied = false) => coverOf(tseModel(tick, out, applied));
export const networkLoss = (tick: number) => tseModel(tick).reduce((a, z) => a + z.loss, 0);
/** Zone status used on the map and in the use-case view: below 95% is a warning, below 85% critical. */
export const zoneStatus = (cover: number): 'healthy' | 'warning' | 'critical' => (cover < 85 ? 'critical' : cover < 95 ? 'warning' : 'healthy');
