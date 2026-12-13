import type { UcId } from '../store';
import type { Advisory } from '../data/types';
import { ASSETS, EQUIP, ZONES, PRESSURE_BAND, clamp, fmtDec, fmtInt, hash, rng, assetReadings, SPS } from '../data/sim';
import type { TwinResult } from './twin';
import { coverOf, WIN_TXT, type BalancePlan, type ZoneModel } from './tse';

/* ---------- the six AI use cases ---------- */
export interface UcDef { id: UcId; n: number; title: string; short: string; domain: string; sector: 'sewer' | 'tse'; advId: string; blurb: string; media: { heroImage: string; video: string; caption: string } }
const cap = '';
export const UCS: UcDef[] = [
  { id: 'balance', n: 1, title: 'Plant-to-Irrigation Balancing', short: 'Balancing', domain: 'Treatment → TSE network', sector: 'tse', advId: 'ADV-3040', blurb: 'STP output drop leads to a TSE deficit; reallocate between zones within network limits.', media: { heroImage: 'assets/uc-balance.jpg', video: 'assets/uc-balance.mp4', caption: cap } },
  { id: 'blockage', n: 2, title: 'Predictive Sewer Blockage Detection', short: 'Blockage', domain: 'Sewerage', sector: 'sewer', advId: 'ADV-3002', blurb: 'Flow falling while the wet-well level rises, matched to historical blockages.', media: { heroImage: 'assets/uc-blockage.jpg', video: 'assets/uc-blockage.mp4', caption: cap } },
  { id: 'pump', n: 3, title: 'Pump Failure Prediction', short: 'Pump failure', domain: 'Sewerage · asset health', sector: 'sewer', advId: 'ADV-3003', blurb: 'Vibration, current, temperature and efficiency against the pump’s own baseline.', media: { heroImage: 'assets/uc-pump.jpg', video: 'assets/uc-pump.mp4', caption: cap } },
  { id: 'stp', n: 4, title: 'STP Process and Energy Optimisation', short: 'STP optimisation', domain: 'Treatment', sector: 'sewer', advId: 'ADV-3005', blurb: 'Over-aeration and drifting DO or ammonia; lower aeration in steps without risking compliance.', media: { heroImage: 'assets/uc-stp.jpg', video: 'assets/uc-stp.mp4', caption: cap } },
  { id: 'irrigation', n: 5, title: 'Weather-Adjusted Irrigation Scheduling', short: 'Irrigation scheduling', domain: 'Irrigation (TSE)', sector: 'tse', advId: 'ADV-3041', blurb: 'ET₀ from temperature, wind, humidity and solar radiation sizes and times each zone cycle.', media: { heroImage: 'assets/uc-irrigation.jpg', video: 'assets/uc-irrigation.mp4', caption: cap } },
  { id: 'tse-anomaly', n: 6, title: 'TSE Pressure and Pump Anomaly Detection', short: 'Pressure anomaly', domain: 'Irrigation (TSE)', sector: 'tse', advId: 'ADV-3042', blurb: 'Normal pump discharge with falling downstream pressure points to a restriction, not the pump.', media: { heroImage: 'assets/uc-tse-anomaly.jpg', video: 'assets/uc-tse-anomaly.mp4', caption: cap } },
];
export const ucById = (id: UcId) => UCS.find(u => u.id === id)!;
export const ucOfAdv = (advId: string) => UCS.find(u => u.advId === advId);
export const priorityOf = (a?: Advisory) => (!a || a.status === 'cleared' ? 'Clear' : ({ S1: 'Critical', S2: 'High', S3: 'Medium' } as const)[a.sev]);

/* ---------- shared detail shape ---------- */
export type Tone = 'success' | 'warning' | 'danger';
export interface Trend { label: string; unit: string; dec: number; labels: string[]; hist: number[]; fc: number[]; lo: number[]; hi: number[]; normal: number; critical: number; dir: 'up' | 'down'; crossing: { idx: number; hours: number; level: 'warning' | 'critical'; value: number } | null; stepH: number }
export interface UcDetail {
  headline: string; trendTitle: string; trend?: Trend;
  obs: { rows: [string, string, Tone?][]; text: string };
  factors: { name: string; pct: number; note: string }[];
  impactAssets: string[]; impactStats: [string, string][]; impactText: string;
  benefit: [string, string][]; benefitNote: string; verify: string;
  benefitTable?: { cols: string[]; rows: string[][] };
}

const fmtDay = (plusDays: number) => new Intl.DateTimeFormat('en-GB', { weekday: 'short', day: '2-digit', month: 'short', timeZone: 'Asia/Dubai' }).format(new Date(Date.now() + plusDays * 86400000));
const fmtHr = (plusH: number, step: number) => new Intl.DateTimeFormat('en-GB', step >= 24 ? { day: '2-digit', month: 'short', timeZone: 'Asia/Dubai' } : { day: '2-digit', month: 'short', hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Dubai' }).format(new Date(Date.now() + plusH * 3600000)).replace(',', '');

/** Build a history + forecast trend with a 95% band that widens with the horizon. */
export function mkTrend(o: { label: string; unit: string; dec: number; seed: string; hist: [number, number]; fc: number; normal: number; critical: number; dir: 'up' | 'down'; stepH: number; n?: number; noise: number; band: number; max?: number; min?: number }): Trend {
  const n = o.n ?? 12; const r = rng(hash(o.seed));
  const hist = Array.from({ length: n }, (_, i) => o.hist[0] + ((o.hist[1] - o.hist[0]) * i) / (n - 1) + (r() - 0.5) * o.noise);
  hist[n - 1] = o.hist[1];
  const cl = (v: number) => clamp(v, o.min ?? -Infinity, o.max ?? Infinity);
  const fc = Array.from({ length: n }, (_, i) => cl(o.hist[1] + ((o.fc - o.hist[1]) * (i + 1)) / n));
  const lo = fc.map((v, i) => cl(v - o.band * Math.sqrt(i + 1))); const hi = fc.map((v, i) => cl(v + o.band * Math.sqrt(i + 1)));
  const bad = (x: number, t: number) => (o.dir === 'up' ? x < t : x > t);
  const cur = hist[n - 1]; let crossing: Trend['crossing'] = null;
  const lvl = (t: number, level: 'warning' | 'critical') => { if (crossing || !bad(fc[fc.length - 1], t) || bad(cur, t)) return; const i = fc.findIndex(x => bad(x, t)); if (i >= 0) crossing = { idx: i, hours: (i + 1) * o.stepH, level, value: fc[i] }; };
  lvl(o.normal, 'warning'); lvl(o.critical, 'critical');
  if (!crossing && !bad(cur, o.critical)) { /* no crossing */ }
  const labels = [...Array.from({ length: n }, (_, i) => fmtHr((i - (n - 1)) * o.stepH, o.stepH)), ...Array.from({ length: n }, (_, i) => fmtHr((i + 1) * o.stepH, o.stepH))];
  return { label: o.label, unit: o.unit, dec: o.dec, labels, hist, fc, lo, hi, normal: o.normal, critical: o.critical, dir: o.dir, crossing, stepH: o.stepH };
}

const pickAssets = (ids: string[], f?: (a: typeof ASSETS[number]) => boolean) => ASSETS.filter(a => ids.includes(a.id) || (f ? f(a) : false)).map(a => a.id);

/* ---------- 2. sewer blockage ---------- */
export function blockageDetail(twin: TwinResult): UcDetail {
  const seg = twin.segments.find(s => s.id === 'DR-S-14') ?? { id: 'DR-S-14', name: 'Deira Al Rigga trunk', prob: 82, station: 'SPS-08' };
  const p = seg.prob; const well = ASSETS.find(a => a.id === 'SPS-08')!; const lvl = assetReadings(well, 1).readings[0];
  const trend = mkTrend({ label: `${seg.id} blockage probability`, unit: '%', dec: 0, seed: 'blk', hist: [Math.round(p * 0.5), Math.round(p * 0.82)], fc: Math.min(97, p), normal: 50, critical: 70, dir: 'down', stepH: 6, noise: 3, band: 2.2, max: 100, min: 0 });
  const top = twin.segments.slice(0, 3).map(s => s.id).join(', ');
  return {
    headline: `${seg.id} · ${p}% in 72 h`, trendTitle: `Blockage probability, ${seg.id} (${seg.name})`, trend,
    obs: { text: 'Level rises with every duty pump healthy, while the flow in the segment downstream falls. Both signals together separate a blockage from a pump problem.',
      rows: [['Wet-well level, Deira Al Rigga PS', `${lvl.value} %`, 'warning'], ['Pumps healthy', '3 of 4 (1 in maintenance)'], ['Downstream flow vs 30-day baseline', '−18 %', 'danger'], ['Upstream flow vs baseline', '+6 %'], ['Level–flow curve shift', '+23 % to the right', 'warning'], ['Last jetting of DR-S-14', '14 months ago (interval 9)', 'warning'], ['Historical pattern match', '86 % to 6 past blockages', 'danger'], ['Segments above 70 % in 72 h', `${twin.blockHigh} (${top})`]] },
    factors: [{ name: 'Grease build-up, Al Rigga food district', pct: 33, note: 'High fat load in the catchment; the same signature as the 2025 Deira events' }, { name: 'Low flow velocity, deposition', pct: 25, note: 'Downstream flow −18%, velocity about 0.35 m/s against 0.85 normal' }, { name: 'Time since last jetting', pct: 19, note: '14 months against a 9-month interval' }, { name: 'Level rise with healthy pumps', pct: 13, note: 'Rules out pump failure as the main cause' }, { name: 'Pattern match to history', pct: 10, note: '5 of 6 similar cases surcharged within 30 h' }],
    impactAssets: pickAssets(['SPS-08', 'SPS-13', 'SPS-12'], a => a.type === 'manhole' && ['Deira', 'Al Garhoud', 'Ras Al Khor'].includes(a.area)),
    impactStats: [['Segments above 70 %', String(twin.blockHigh)], ['Stations affected', '3'], ['Surcharge window', '< 24 h'], ['Exposure', 'AED 95,000']],
    impactText: 'Surcharge and possible overflow at Al Rigga Road. Segments at the top of the 72 h risk list are marked on the map.',
    benefit: [['Overflow avoided', '1 event'], ['Clean-up cost avoided', 'AED 95,000'], ['Jetting cost', 'AED 6,500'], ['Net benefit', 'AED 88,500']],
    benefitNote: 'One avoided overflow at AED 95,000 for this location, less a planned jetting crew.',
    verify: 'After jetting, the platform reads the downstream flow and the wet-well level back from SCADA. Success is flow within 5% of baseline and the level falling.',
  };
}

/* ---------- 3. pump failure ---------- */
export function pumpDetail(): UcDetail {
  const e = EQUIP.find(x => x.id === 'P-0101-P3')!;
  const trend = mkTrend({ label: 'Pump P3 vibration', unit: 'mm/s', dec: 1, seed: 'pmp', hist: [2.4, 7.9], fc: 12.4, normal: 7.1, critical: 9, dir: 'down', stepH: 24, noise: 0.5, band: 0.35, min: 0 });
  return {
    headline: `P3 · RUL ${e.rul} d`, trendTitle: 'Drive-end vibration, last 12 days and forecast', trend,
    obs: { text: 'Four signals move together on P3 while its sister pumps stay flat, which is the fingerprint of bearing wear rather than a process change.',
      rows: [['Health score', `${e.health} / 100`, 'warning'], ['Remaining useful life', `${e.rul} days (window ${e.winFrom}–${e.winTo} d)`, 'warning'], ['Vibration (drive end)', '7.9 mm/s · baseline 2.4', 'danger'], ['Motor current', '142 A · baseline 128 A', 'warning'], ['Bearing temperature', '81 °C · baseline 61 °C', 'warning'], ['Efficiency vs baseline', '−8.5 %', 'warning'], ['Spectrum', '2× running-speed harmonic'], ['Model confidence', `${e.conf} %`]] },
    factors: [{ name: 'Drive-end bearing wear', pct: 46, note: '2× harmonic and temperature rise on the same side' }, { name: 'Shaft misalignment', pct: 17, note: 'Coupling check advised at the same visit' }, { name: 'Impeller wear or rags', pct: 14, note: 'Efficiency −8.5%, lower than a clogged impeller would give' }, { name: 'Lubrication', pct: 13, note: 'Grease interval exceeded by 2 weeks' }, { name: 'Cavitation', pct: 10, note: 'Wet-well level is normal, so unlikely' }],
    impactAssets: pickAssets(['SPS-01', 'SPS-04', 'SPS-05', 'SPS-11']),
    impactStats: [['Failure window', `${e.winFrom}–${e.winTo} days`], ['Spare capacity if P3 fails', '−25 % at Al Quoz'], ['Neighbour stations', 'Umm Suqeim, Al Barsha'], ['Reactive repair', 'AED 42,000']],
    impactText: 'If P3 fails unplanned, Al Quoz loses a quarter of its pumping while neighbours Umm Suqeim and Al Barsha carry diverted flow.',
    benefit: [['Planned repair', 'AED 14,000'], ['Reactive repair avoided', 'AED 42,000'], ['Net benefit', 'AED 28,000'], ['Unplanned downtime avoided', '≈ 14 h']],
    benefitNote: 'Planned work costs about one third of a reactive repair.',
    verify: `The platform reads vibration, current and temperature back from SCADA after the bearing change. Success is vibration under 3 mm/s and efficiency within 2% of baseline.`,
  };
}
export const pumpPeers = () => [{ name: 'P1', value: 1.5 }, { name: 'P2', value: 2.1 }, { name: 'P3', value: 8.5 }, { name: 'P4', value: 1.1 }];
export const maintWindow = () => `${fmtDay(5)} 22:00 – ${fmtDay(6)} 04:00 (between the failure window start and the lowest inflow)`;

/* ---------- 4. STP optimisation ---------- */
export function stpDetail(): UcDetail {
  const trend = mkTrend({ label: 'Jebel Ali effluent NH₄-N', unit: 'mg/L', dec: 1, seed: 'stp', hist: [2.0, 2.1], fc: 2.6, normal: 4, critical: 5, dir: 'down', stepH: 2, noise: 0.12, band: 0.07, min: 0 });
  return {
    headline: 'Save 1.9 MWh/day', trendTitle: 'Effluent NH₄-N, last 24 h and 24 h forecast with the lower DO setpoint', trend,
    obs: { text: 'Overnight the aeration basins carry far more oxygen than the load needs, so blower B2 burns energy while ammonia removal already has a wide margin.',
      rows: [['Dissolved oxygen, overnight', '3.1 mg/L · target 2.0', 'warning'], ['Blower B2 specific energy', '+11 % in 14 days', 'warning'], ['Effluent NH₄-N', '2.1 mg/L · limit 5.0', 'success'], ['Overnight load vs design', '64 %'], ['Aeration share of plant energy', '52 %'], ['Blower inlet filter', 'Normal (cause is control, not fouling)'], ['Compliance headroom (NH₄-N)', '58 %', 'success'], ['Related item at Warsan', 'ADV-3004 raises DO there']] },
    factors: [{ name: 'DO setpoint above need', pct: 41, note: '2.4 mg/L against about 1.9 needed at night' }, { name: 'Low overnight load', pct: 27, note: 'Plant at 64% of design from 22:00 to 06:00' }, { name: 'No blower trim', pct: 18, note: 'Fixed guide vanes cannot follow the load' }, { name: 'Large ammonia margin', pct: 9, note: 'Effluent at 42% of the limit' }, { name: 'Filter or fouling', pct: 5, note: 'Differential pressure normal, ruled out' }],
    impactAssets: pickAssets(['STP-JA', 'SPS-15', 'SPS-07']),
    impactStats: [['Energy wasted', '1.9 MWh/day'], ['Cost', 'AED 17,000/month'], ['Compliance risk after change', '< 3 %'], ['Plants affected', 'Jebel Ali']],
    impactText: 'Continued over-aeration wastes energy every night. The change is made in steps, with ammonia checked at each hold, so compliance is never put at risk.',
    benefit: [['Energy saved', '1.9 MWh/day'], ['Saving at AED 0.30/kWh', 'AED 570/day'], ['Saving per month', 'AED 17,000'], ['Compliance risk', '< 3 %']],
    benefitNote: 'Tariff of AED 0.30/kWh. Saving counts only after SCADA read-back confirms the setpoint and the energy drop.',
    verify: 'The platform compares blower kWh per m³ aerated and effluent NH₄-N before and after each step. Success is energy down about 11% with ammonia under 3 mg/L.',
  };
}
export const stpRisk = () => [{ name: '00–04', value: 1, tone: 'ok' as const }, { name: '04–08', value: 2, tone: 'ok' as const }, { name: '08–12', value: 3, tone: 'ok' as const }, { name: '12–16', value: 2, tone: 'ok' as const }, { name: '16–20', value: 3, tone: 'ok' as const }, { name: '20–24', value: 2, tone: 'ok' as const }];

/* ---------- 5. weather-adjusted irrigation (FAO-56 Penman–Monteith, daily) ---------- */
export function et0(T: number, RH: number, u2: number, Rs: number): number {
  const es = 0.6108 * Math.exp((17.27 * T) / (T + 237.3)); const ea = (es * RH) / 100;
  const delta = (4098 * es) / Math.pow(T + 237.3, 2); const gamma = 0.0665;
  const Rns = 0.77 * Rs; const Rnl = 4.903e-9 * Math.pow(T + 273.16, 4) * (0.34 - 0.14 * Math.sqrt(ea)) * 0.85; const Rn = Rns - Rnl;
  return Math.max(0, (0.408 * delta * Rn + ((gamma * 900) / (T + 273)) * u2 * (es - ea)) / (delta + gamma * (1 + 0.34 * u2)));
}
export interface Wx { day: string; T: number; RH: number; u2: number; Rs: number; et0: number; fixed: number; ai: number }
const WX: [number, number, number, number][] = [[33, 48, 2.8, 22], [35, 45, 3.2, 23], [38, 40, 3.8, 24], [31, 52, 2.4, 19], [30, 56, 2.2, 18], [30, 55, 2.3, 18], [34, 47, 3.0, 22]];
export const FIXED_DAILY = 26500; // m³/day on the fixed calendar
export const AI_REF = 7.4;        // mm/day ET₀ the fixed calendar was sized for
export function weatherWeek(): Wx[] {
  return WX.map(([T, RH, u2, Rs], i) => { const e = et0(T, RH, u2, Rs); return { day: fmtDay(i), T, RH, u2, Rs, et0: e, fixed: FIXED_DAILY, ai: Math.round(FIXED_DAILY * (e / AI_REF) * 0.96) }; });
}
export const EVAP_BY_HOUR = (h: number) => (h < 5 ? 0.04 : h < 6 ? 0.06 : h < 7 ? 0.11 : h < 9 ? 0.14 : 0.17);
const winAvg = (start: number) => [0, 1, 2].map(k => EVAP_BY_HOUR((start + k) % 24)).reduce((a, b) => a + b, 0) / 3;
export const schedule = () => (['Z1', 'Z2', 'Z6'] as const).map(id => { const cur = Number(WIN_TXT(id).slice(0, 2)); const opt = id === 'Z2' ? 1 : 2; return { id, name: ZONES.find(z => z.id === id)!.name, now: WIN_TXT(id), opt: `${String(opt).padStart(2, '0')}:00–${String(opt + 3).padStart(2, '0')}:00`, evNow: winAvg(cur) * 100, evOpt: winAvg(opt) * 100 }; });
/** 7-day water saved by sizing cycles from ET₀ (`saved`) and by moving cycles to early morning (`evap`). */
export function irrigationSavings() {
  const w = weatherWeek(); const saved = w.reduce((a, x) => a + (x.fixed - x.ai), 0);
  const sch = schedule(); const evap = Math.round(((sch.reduce((a, s) => a + s.evNow - s.evOpt, 0) / 3) / 100) * FIXED_DAILY * 7 * 0.5);
  return { saved, evap };
}
export function irrigationDetail(): UcDetail {
  const w = weatherWeek(); const e = w.map(x => x.et0); const { saved, evap } = irrigationSavings(); const sch = schedule();
  return {
    headline: `ET₀ ${fmtDec(Math.min(...e), 1)}–${fmtDec(Math.max(...e), 1)} mm/d · save ${fmtInt(saved + evap)} m³`, trendTitle: 'ET₀ forecast, next 7 days',
    obs: { text: 'The calendar waters the same volume every day. ET₀ drives the real demand and moves by more than 50% across the week, so a fixed volume over-waters on cooler days.',
      rows: [['ET₀ today', `${fmtDec(e[0], 1)} mm/day`], ['ET₀ peak this week', `${fmtDec(Math.max(...e), 1)} mm/day · ${w[e.indexOf(Math.max(...e))].day}`, 'warning'], ['ET₀ lowest', `${fmtDec(Math.min(...e), 1)} mm/day`, 'success'], ['Fixed schedule volume', `${fmtInt(FIXED_DAILY)} m³/day`], ['AI demand, 7-day mean', `${fmtInt(w.reduce((a, x) => a + x.ai, 0) / 7)} m³/day`], ['Drivers', 'Temperature, solar radiation, humidity, wind']] },
    factors: [{ name: 'Air temperature', pct: 31, note: '30–38 °C across the week' }, { name: 'Solar radiation', pct: 28, note: '18–24 MJ/m²/day' }, { name: 'Humidity (vapour pressure deficit)', pct: 21, note: '40–56% relative humidity' }, { name: 'Wind speed', pct: 12, note: '2.2–3.8 m/s at 2 m' }, { name: 'Evaporation at cycle time', pct: 8, note: 'Cycles after 06:00 lose 11–17%' }],
    impactAssets: pickAssets(['IPS-01', 'IPS-02', 'IPS-03', 'IPS-08'], a => a.type === 'chamber' && a.sector === 'tse'),
    impactStats: [['Zones changed', 'Z1, Z2, Z6'], ['Over-watering, 7 days', `${fmtInt(saved)} m³`], ['Evaporation avoided', `${fmtInt(evap)} m³`], ['Value', `AED ${fmtInt((saved + evap) * 0.9)}`]],
    impactText: 'Stations that serve the three zones are marked. Cycles are sized from ET₀ and start earlier, so less water evaporates and the network draw is smoother.',
    benefit: [['Water saved, 7 days', `${fmtInt(saved + evap)} m³`], ['Share of weekly volume', `${fmtDec(((saved + evap) / (FIXED_DAILY * 7)) * 100, 1)} %`], ['Value at AED 0.90/m³', `AED ${fmtInt((saved + evap) * 0.9)}`], ['Pump energy', '−4 %']],
    benefitNote: 'TSE valued at AED 0.90/m³. Savings count only after cycle times and volumes are confirmed from SCADA.',
    verify: 'After the first week the platform compares delivered volume with AI demand per zone and checks soil moisture. Success is delivered volume within 5% of AI demand.',
  };
}

/* ---------- 6. TSE pressure anomaly ---------- */
export function pressureGrid(tick: number): { zone: string; vals: number[] }[] {
  return ZONES.map(z => {
    const r = rng(hash(z.id + 'p')); const base = z.pBar;
    const vals = Array.from({ length: 24 }, (_, i) => {
      let v = base + (r() - 0.5) * 0.12 + Math.sin(i / 3.8 + tick * 0.05) * 0.06;
      if (z.id === 'Z2' && i >= 10) v = base + 0.4 - ((i - 10) / 13) * 1.1 + (r() - 0.5) * 0.06; // falling restriction
      return Math.round(v * 100) / 100;
    });
    if (z.id === 'Z2') vals[23] = 3.4;
    return { zone: z.id, vals };
  });
}
export function anomalyDetail(): UcDetail {
  const trend = mkTrend({ label: 'Z2 downstream pressure', unit: 'bar', dec: 1, seed: 'prs', hist: [4.5, 3.4], fc: 2.1, normal: PRESSURE_BAND[0], critical: 3.0, dir: 'up', stepH: 3, noise: 0.08, band: 0.07, min: 0 });
  return {
    headline: 'Z2 · 3.4 bar (−17 %)', trendTitle: 'Zone Z2 downstream pressure, last 36 h and forecast', trend,
    obs: { text: 'The pump is doing its job: discharge pressure, motor current and flow at the station are normal. The loss shows up only downstream, which moves suspicion from the pump to the network.',
      rows: [['IPS-03 discharge pressure', '4.7 bar (normal)', 'success'], ['IPS-03 motor current', 'Normal', 'success'], ['IPS-03 flow', '612 m³/h (normal)', 'success'], ['Zone Z2 downstream pressure', '3.4 bar · band 3.5–5.5', 'danger'], ['Downstream flow', '−11 %', 'warning'], ['Valve CH-08 position feedback', '100 % open, actuator current flat', 'warning'], ['Pressure transmitter PT-Z2-04', 'Not yet checked'], ['Surge events, 24 h', '0']] },
    factors: [{ name: 'Distribution-side restriction (valve CH-08)', pct: 56, note: 'Normal pump + falling downstream pressure + reduced flow' }, { name: 'Pressure transmitter drift', pct: 14, note: 'Neighbour transmitters agree with the fall, so less likely' }, { name: 'Pump wear (IPS-03)', pct: 12, note: 'Discharge and current are normal, so ranked below the restriction' }, { name: 'Downstream leak', pct: 10, note: 'Night flow is normal; a leak would raise flow' }, { name: 'Air lock', pct: 8, note: 'Pressure fell gradually, not suddenly' }],
    impactAssets: pickAssets(['IPS-02', 'IPS-03', 'CH-07', 'CH-08', 'CH-09']),
    impactStats: [['Zone', 'Z2 Al Barsha – Al Quoz'], ['Flow shortfall', '≈ 70 m³/h'], ['Time to 3.0 bar', '≈ 12 h'], ['Exposure', 'AED 12,000']],
    impactText: 'Sprinkler coverage drops across the Al Barsha greenbelt. The suspect valve and the stations either side of it are marked.',
    benefit: [['Flow restored', '≈ 70 m³/h'], ['Missed cycles avoided', '2'], ['Exposure avoided', 'AED 12,000'], ['Unneeded pump work avoided', 'AED 6,000']],
    benefitNote: 'Finding the real cause avoids a pump overhaul that would not have fixed the pressure.',
    verify: 'After the inspection the platform reads Z2 pressure and flow back from SCADA. Success is pressure back above 3.5 bar and flow within 3% of baseline.',
  };
}

/* ---------- 1. plant-to-irrigation balancing ---------- */
const nf = (v: number) => fmtInt(v);
export function balanceDetail(out: number, before: ZoneModel[], plan: BalancePlan, after: ZoneModel[], applied: boolean): UcDetail {
  const live = applied ? after : before; const { econ } = plan;
  const short = live.filter(z => z.cover < 95).sort((a, b) => a.cover - b.cover);
  const worst = live.reduce((m, z) => (z.cover < m.cover ? z : m), live[0]);
  const w0 = Math.min(...before.map(z => z.cover)), w1 = Math.min(...after.map(z => z.cover));
  const net0 = coverOf(before), net1 = coverOf(after);
  const wStp = clamp(100 - out, 0, 45) + 15; const rest = [27, 18, 10, 7]; const k = (100 - wStp) / 62;
  const shortBefore = before.filter(z => z.cover < 95);
  return {
    headline: `STP ${out}% · ${short.length} zone${short.length === 1 ? '' : 's'} short · worst ${worst.id} ${Math.round(worst.cover)}%`, trendTitle: 'Network TSE supply and demand, next 48 h',
    obs: { text: 'The STP output slider sets how much TSE the plants send to the network. Moving it recalculates every zone’s supply, the shortfall flags and the combined plan (reallocate, shift windows, potable top-up).',
      rows: [['STP TSE output, forecast', `${out} % of nominal`, out < 85 ? 'danger' : out < 100 ? 'warning' : 'success'], ['Zones below 95 % coverage', `${short.length} of 6`, short.length ? 'warning' : 'success'], ['Worst zone', `${worst.id} · ${fmtDec(worst.cover, 1)} %`, worst.cover < 85 ? 'danger' : worst.cover < 95 ? 'warning' : 'success'], ['Network coverage, 48 h', `${fmtDec(coverOf(live), 1)} %`], ['Unmet demand, 48 h', `${nf(applied ? econ.unmet1 : econ.unmet0)} m³`, (applied ? econ.unmet1 : econ.unmet0) > 0 ? 'warning' : 'success'], ['Z4 reservoir', '31 %', 'warning']] },
    factors: [{ name: 'STP output below nominal', pct: Math.round(wStp), note: `Forecast ${out}% of nominal while Warsan holds ammonia` }, { name: 'Heat-driven demand', pct: Math.round(rest[0] * k), note: 'Heat factor 1.22 in Z4' }, { name: 'Low storage in the short zone', pct: Math.round(rest[1] * k), note: 'Z4 reservoir at 31%' }, { name: 'Overlapping irrigation windows', pct: Math.round(rest[2] * k), note: 'Z3 and Z4 draw from the same main' }, { name: 'Network losses', pct: Math.round(rest[3] * k), note: 'Z5 leak near CH-07 and Z2 night flow' }],
    impactAssets: pickAssets(['STP-WAR', 'STP-JA', 'STP-AA'], a => a.type === 'ips'),
    impactStats: [['Short zones', shortBefore.map(z => z.id).join(', ') || 'None'], ['Unmet demand, no plan', `${nf(econ.unmet0)} m³`], ['Landscape at risk', `${nf(econ.unmet0 / 40)} ha`], ['Potable cost to cover the gap, no plan', `AED ${nf(econ.cost0)}`]],
    impactText: 'Each zone’s marker is coloured by its 48 h coverage (green 95% or more, amber 85–95%, red below 85%). Larger markers are the zones that fall short.',
    benefit: [['Worst zone', `${Math.round(w0)} % → ${Math.round(w1)} %`], ['Network coverage', `${Math.round(net0)} % → ${Math.round(net1)} %`], ['Potable top-up cost', `AED ${nf(econ.cost0)} without the plan → AED ${nf(econ.costWith)} with the plan`], ['Net saving', `AED ${nf(econ.net)}`], ['Still unmet after the plan', `${nf(econ.unmet1)} m³`]],
    benefitTable: { cols: ['Action', 'Volume (m³)', 'Worst zone', 'Network', 'Worst zone after'], rows: plan.actions.map(a => [a.label, nf(a.m3), `${a.dWorst >= 0 ? '+' : ''}${a.dWorst.toFixed(1)} pts`, `${a.dNetwork >= 0 ? '+' : ''}${a.dNetwork.toFixed(1)} pts`, `${a.worst.toFixed(1)} %`]) },
    benefitNote: '"Without the plan" is the cost of covering the whole gap with potable water at AED 7/m³; "with the plan" is only the limited top-up, because reallocation and the window shift close most of the gap. Contributions are applied in order, so each line is the extra gain after the one above.',
    verify: 'After the crew applies the setpoints in SCADA, the platform recalculates every 30 minutes and reads zone flows and reservoir levels back. Success is coverage within 3 points of the plan.',
  };
}

export function detailOf(id: UcId, twin: TwinResult, tse: { out: number; before: ZoneModel[]; plan: BalancePlan; after: ZoneModel[]; applied: boolean }): UcDetail {
  switch (id) {
    case 'balance': return balanceDetail(tse.out, tse.before, tse.plan, tse.after, tse.applied);
    case 'blockage': return blockageDetail(twin);
    case 'pump': return pumpDetail();
    case 'stp': return stpDetail();
    case 'irrigation': return irrigationDetail();
    default: return anomalyDetail();
  }
}

export { SPS };
