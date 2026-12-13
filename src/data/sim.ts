import type { Alarm, Asset, AssetType, Status } from './types';
import { GEO } from './geo';

/* ---------- deterministic helpers ---------- */
export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const hash = (s: string) => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; };
export const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
export const fmtInt = (v: number) => Math.round(v).toLocaleString('en-US');
export const fmtDec = (v: number, d = 1) => v.toLocaleString('en-US', { minimumFractionDigits: d, maximumFractionDigits: d });

/* ---------- sewage pump stations (15) ---------- */
export interface Sps {
  id: string; name: string; area: string; lon: number; lat: number; n: number; pumpCap: number; dry: number; well: number;
  catch: number; ii: number; level0: number; status: Status; risk: boolean; maint: string; neighbour: string;
}
const S = (id: string, name: string, area: string, n: number, pumpCap: number, dry: number, well: number, catchHa: number, ii: number, level0: number, status: Status, risk: boolean, maint: string, neighbour: string): Sps =>
  ({ id, name, area, lon: GEO[id].lon, lat: GEO[id].lat, n, pumpCap, dry, well, catch: catchHa, ii, level0, status, risk, maint, neighbour });
export const SPS: Sps[] = [
  S('SPS-01', 'Al Quoz PS', 'Al Quoz', 4, 700, 1500, 900, 310, 0.014, 58, 'warning', true, '02 Nov 2026', 'SPS-11'),
  S('SPS-02', 'Business Bay PS', 'Business Bay', 4, 650, 1450, 800, 260, 0.016, 74, 'critical', true, '21 Oct 2026', 'SPS-12'),
  S('SPS-03', 'Jumeirah 1 PS', 'Jumeirah', 3, 600, 900, 700, 190, 0.018, 49, 'warning', false, '09 Nov 2026', 'SPS-02'),
  S('SPS-04', 'Umm Suqeim PS', 'Umm Suqeim', 3, 550, 820, 650, 170, 0.012, 44, 'healthy', false, '18 Nov 2026', 'SPS-01'),
  S('SPS-05', 'Al Barsha PS', 'Al Barsha', 4, 600, 1100, 900, 280, 0.010, 52, 'warning', true, '27 Oct 2026', 'SPS-01'),
  S('SPS-06', 'Dubai Marina PS', 'Dubai Marina', 4, 700, 1700, 1000, 220, 0.012, 55, 'warning', false, '05 Nov 2026', 'SPS-07'),
  S('SPS-07', 'Jumeirah Lakes PS', 'JLT', 3, 500, 760, 600, 150, 0.011, 47, 'healthy', false, '12 Nov 2026', 'SPS-06'),
  S('SPS-08', 'Deira Al Rigga PS', 'Deira', 4, 600, 1350, 700, 240, 0.020, 66, 'critical', true, '30 Oct 2026', 'SPS-13'),
  S('SPS-09', 'Al Qusais PS', 'Al Qusais', 3, 650, 950, 800, 230, 0.013, 50, 'healthy', false, '14 Nov 2026', 'SPS-10'),
  S('SPS-10', 'Al Mizhar PS', 'Al Mizhar', 3, 550, 800, 650, 210, 0.010, 46, 'healthy', false, '20 Nov 2026', 'SPS-14'),
  S('SPS-11', 'Nad Al Sheba PS', 'Nad Al Sheba', 3, 500, 640, 620, 200, 0.011, 42, 'healthy', false, '25 Nov 2026', 'SPS-01'),
  S('SPS-12', 'Ras Al Khor PS', 'Ras Al Khor', 4, 650, 1400, 900, 300, 0.015, 64, 'warning', true, '03 Nov 2026', 'SPS-13'),
  S('SPS-13', 'Al Garhoud PS', 'Al Garhoud', 3, 600, 900, 700, 180, 0.017, 51, 'warning', false, '16 Nov 2026', 'SPS-12'),
  S('SPS-14', 'Mirdif PS', 'Mirdif', 3, 550, 780, 600, 170, 0.009, 45, 'warning', true, '08 Nov 2026', 'SPS-10'),
  S('SPS-15', 'Jebel Ali Village PS', 'Jebel Ali', 3, 500, 650, 550, 190, 0.008, 40, 'healthy', false, '22 Nov 2026', 'SPS-07'),
];

/* ---------- plants ---------- */
export interface Plant { id: 'warsan' | 'jebelali' | 'alawir'; assetId: string; name: string; short: string; design: number; inflow: number; lon: number; lat: number; status: Status; risk: boolean; biogas: boolean }
export const PLANTS: Plant[] = [
  { id: 'warsan', assetId: 'STP-WAR', name: 'Warsan STP', short: 'Warsan', design: 240000, inflow: 7900, lon: GEO['STP-WAR'].lon, lat: GEO['STP-WAR'].lat, status: 'warning', risk: true, biogas: true },
  { id: 'jebelali', assetId: 'STP-JA', name: 'Jebel Ali STP', short: 'Jebel Ali', design: 340000, inflow: 12100, lon: GEO['STP-JA'].lon, lat: GEO['STP-JA'].lat, status: 'healthy', risk: false, biogas: false },
  { id: 'alawir', assetId: 'STP-AA', name: 'Al Awir STP', short: 'Al Awir', design: 140000, inflow: 3900, lon: GEO['STP-AA'].lon, lat: GEO['STP-AA'].lat, status: 'warning', risk: false, biogas: false },
];
export const DESIGN_TOTAL = PLANTS.reduce((a, p) => a + p.design, 0);

/* ---------- irrigation (TSE) ---------- */
export interface Ips { id: string; name: string; zone: string; lon: number; lat: number; status: Status; risk: boolean; maint: string }
export const IPS: Ips[] = [
  { id: 'IPS-01', name: 'Sheikh Zayed Rd Median PS', zone: 'Z1', lon: GEO['IPS-01'].lon, lat: GEO['IPS-01'].lat, status: 'healthy', risk: false, maint: '11 Nov 2026' },
  { id: 'IPS-02', name: 'Al Barsha South Greenbelt PS', zone: 'Z2', lon: GEO['IPS-02'].lon, lat: GEO['IPS-02'].lat, status: 'healthy', risk: false, maint: '19 Nov 2026' },
  { id: 'IPS-03', name: 'Dubai Hills Corridor PS', zone: 'Z2', lon: GEO['IPS-03'].lon, lat: GEO['IPS-03'].lat, status: 'warning', risk: true, maint: '04 Nov 2026' },
  { id: 'IPS-04', name: 'Al Warqa Parks PS', zone: 'Z3', lon: GEO['IPS-04'].lon, lat: GEO['IPS-04'].lat, status: 'warning', risk: false, maint: '26 Oct 2026' },
  { id: 'IPS-05', name: 'Mushrif Park PS', zone: 'Z4', lon: GEO['IPS-05'].lon, lat: GEO['IPS-05'].lat, status: 'warning', risk: true, maint: '13 Nov 2026' },
  { id: 'IPS-06', name: 'Al Khawaneej Farms PS', zone: 'Z4', lon: GEO['IPS-06'].lon, lat: GEO['IPS-06'].lat, status: 'healthy', risk: false, maint: '24 Nov 2026' },
  { id: 'IPS-07', name: 'Jumeirah Coastal Park PS', zone: 'Z5', lon: GEO['IPS-07'].lon, lat: GEO['IPS-07'].lat, status: 'critical', risk: true, maint: '29 Oct 2026' },
  { id: 'IPS-08', name: 'Emirates Rd Green Belt PS', zone: 'Z6', lon: GEO['IPS-08'].lon, lat: GEO['IPS-08'].lat, status: 'warning', risk: false, maint: '07 Nov 2026' },
];
export interface Zone { id: string; name: string; peak: number; supplyShare: number; eff: number; pBar: number; res: number; heat: number }
export const ZONES: Zone[] = [
  { id: 'Z1', name: 'Sheikh Zayed Rd Corridor', peak: 1500, supplyShare: 0.19, eff: 0.93, pBar: 4.6, res: 74, heat: 1.0 },
  { id: 'Z2', name: 'Al Barsha – Al Quoz Greenbelt', peak: 1700, supplyShare: 0.21, eff: 0.86, pBar: 4.1, res: 66, heat: 1.05 },
  { id: 'Z3', name: 'Mirdif – Al Warqa Parks', peak: 1350, supplyShare: 0.15, eff: 0.92, pBar: 3.6, res: 58, heat: 1.08 },
  { id: 'Z4', name: 'Al Khawaneej – Mushrif', peak: 1900, supplyShare: 0.20, eff: 0.88, pBar: 4.4, res: 31, heat: 1.22 },
  { id: 'Z5', name: 'Jumeirah Coastal Parks', peak: 1050, supplyShare: 0.11, eff: 0.90, pBar: 2.4, res: 49, heat: 1.0 },
  { id: 'Z6', name: 'Emirates Rd Green Belt', peak: 1200, supplyShare: 0.14, eff: 0.91, pBar: 6.1, res: 62, heat: 0.98 },
];
export const PRESSURE_BAND: [number, number] = [3.5, 5.5];

/* ---------- map assets (3 STP, 15 SPS, 8 IPS, 28 manholes, 12 chambers) ---------- */
function build(): Asset[] {
  const out: Asset[] = [];
  PLANTS.forEach(p => out.push({ id: p.assetId, name: p.name, type: 'stp', lon: p.lon, lat: p.lat, sector: 'sewer', area: p.short, status: p.status, risk: p.risk, lastMaint: p.id === 'warsan' ? '01 Dec 2026' : p.id === 'jebelali' ? '28 Nov 2026' : '24 Nov 2026', riskNote: p.id === 'warsan' ? 'Effluent ammonia forecast to approach limit within 36 h' : undefined }));
  SPS.forEach(s => out.push({ id: s.id, name: s.name, type: 'sps', lon: s.lon, lat: s.lat, sector: 'sewer', area: s.area, status: s.status, risk: s.risk, lastMaint: s.maint }));
  IPS.forEach(s => out.push({ id: s.id, name: s.name, type: 'ips', lon: s.lon, lat: s.lat, sector: 'tse', area: ZONES.find(z => z.id === s.zone)!.name, status: s.status, risk: s.risk, lastMaint: s.maint }));
  const r = rng(77);
  const bad: Record<number, Status> = { 3: 'warning', 8: 'critical', 14: 'warning', 19: 'warning', 24: 'warning', 26: 'warning' };
  const riskIdx = new Set([8, 14, 19, 5]);
  for (let i = 0; i < 28; i++) {
    const a = SPS[i % 15]; const b = SPS[(i * 7 + 3) % 15] === a ? SPS[(i * 7 + 4) % 15] : SPS[(i * 7 + 3) % 15];
    const t = 0.25 + r() * 0.5;
    out.push({ id: `MH-${String(i + 11).padStart(3, '0')}`, name: `${a.area} trunk MH-${String(i + 11).padStart(3, '0')}`, type: 'manhole', sector: 'sewer', area: a.area,
      lon: a.lon + (b.lon - a.lon) * t + (r() - 0.5) * 0.01, lat: a.lat + (b.lat - a.lat) * t + (r() - 0.5) * 0.01,
      status: bad[i] ?? 'healthy', risk: riskIdx.has(i), lastMaint: `${String(3 + Math.floor(r() * 24)).padStart(2, '0')} ${['Sep', 'Oct', 'Nov'][Math.floor(r() * 3)]} 2026` });
  }
  const chStatus: Status[] = ['healthy', 'healthy', 'warning', 'healthy', 'healthy', 'critical', 'healthy', 'warning', 'healthy', 'healthy', 'healthy', 'warning'];
  for (let i = 0; i < 12; i++) {
    const tse = i >= 6;
    const a = tse ? IPS[i - 6] : SPS[(i * 2 + 1) % 15]; const b = tse ? IPS[(i - 5) % 8] : SPS[(i * 2 + 4) % 15];
    const t = 0.35 + r() * 0.3;
    out.push({ id: `CH-${String(i + 1).padStart(2, '0')}`, name: `${tse ? 'TSE valve chamber' : 'Screen / valve chamber'} CH-${String(i + 1).padStart(2, '0')}`, type: 'chamber', sector: tse ? 'tse' : 'sewer',
      area: 'area' in a ? a.area : a.name, lon: a.lon + (b.lon - a.lon) * t + 0.004, lat: a.lat + (b.lat - a.lat) * t - 0.004,
      status: chStatus[i], risk: i === 5 || i === 7, lastMaint: `${String(5 + i * 2).padStart(2, '0')} Oct 2026` });
  }
  return out;
}
export const ASSETS: Asset[] = build();
export const assetById = (id: string) => ASSETS.find(a => a.id === id);
export const spsById = (id: string) => SPS.find(s => s.id === id);

export const TYPE_LABEL: Record<AssetType, string> = { stp: 'Sewage treatment plant', sps: 'Sewage pump station', ips: 'Irrigation pump station', manhole: 'Manhole', chamber: 'Chamber' };

/* ---------- live readings per asset ---------- */
export interface Reading { label: string; value: string; unit?: string; tone?: 'success' | 'warning' | 'danger' }
export function assetReadings(a: Asset, tick: number): { readings: Reading[]; trendLabel: string; trend: number[] } {
  const r = rng(hash(a.id) + tick * 31);
  const bad = a.status === 'critical' ? 2 : a.status === 'warning' ? 1 : 0;
  const j = (b: number, s: number) => b + (r() - 0.5) * s;
  const series = (base: number, amp: number, up = 0) => { const q = rng(hash(a.id)); return Array.from({ length: 24 }, (_, i) => base + Math.sin((i / 24) * Math.PI * 2 - 1) * amp + (q() - 0.5) * amp * 0.5 + (i / 23) * up); };
  const tone = (n: number): Reading['tone'] => (n === 2 ? 'danger' : n === 1 ? 'warning' : 'success');
  if (a.type === 'stp') {
    const p = PLANTS.find(x => x.assetId === a.id)!;
    return { readings: [
      { label: 'Inflow', value: fmtInt(j(p.inflow, 120)), unit: 'm³/h' },
      { label: 'Load vs design', value: fmtDec(((p.inflow * 24) / p.design) * 100, 0), unit: '%', tone: tone(bad) },
      { label: 'Effluent BOD', value: fmtDec(j(bad ? 8.6 : 5.2, 0.4)), unit: 'mg/L (limit 10)' },
      { label: 'Effluent NH₄-N', value: fmtDec(j(a.id === 'STP-WAR' ? 3.9 : 2.1, 0.2)), unit: 'mg/L (limit 5)', tone: a.id === 'STP-WAR' ? 'warning' : undefined },
      { label: 'Specific energy', value: fmtDec(j(0.58, 0.02), 2), unit: 'kWh/m³' }],
      trendLabel: 'Inflow, last 24 h (m³/h)', trend: series(p.inflow, p.inflow * 0.14) };
  }
  if (a.type === 'sps') {
    const s = spsById(a.id)!;
    const lvl = clamp(j(s.level0, 3), 5, 98);
    return { readings: [
      { label: 'Wet-well level', value: fmtDec(lvl, 0), unit: '%', tone: lvl > 80 ? 'danger' : lvl > 65 ? 'warning' : 'success' },
      { label: 'Pumps running', value: `${Math.max(1, s.n - 2 + (bad === 2 ? -1 : 0))} of ${s.n}`, unit: bad ? '(1 degraded)' : '' , tone: bad ? 'warning' : undefined },
      { label: 'Flow', value: fmtInt(j(s.dry, 80)), unit: 'm³/h' },
      { label: 'Vibration (duty pump)', value: fmtDec(j(bad ? 6.8 : 2.4, 0.3)), unit: 'mm/s', tone: bad ? (bad === 2 ? 'danger' : 'warning') : undefined },
      { label: 'Motor temperature', value: fmtDec(j(bad ? 84 : 61, 2), 0), unit: '°C' }],
      trendLabel: 'Wet-well level, last 24 h (%)', trend: series(s.level0, 9, bad ? 8 : 0) };
  }
  if (a.type === 'ips') {
    const low = a.id === 'IPS-07';
    return { readings: [
      { label: 'Discharge pressure', value: fmtDec(j(low ? 2.1 : bad ? 5.9 : 4.4, 0.2), 1), unit: 'bar (band 3.5–5.5)', tone: low ? 'danger' : bad ? 'warning' : 'success' },
      { label: 'Flow', value: fmtInt(j(620, 60)), unit: 'm³/h' },
      { label: 'Reservoir level', value: fmtDec(j(a.id === 'IPS-05' ? 31 : 62, 3), 0), unit: '%', tone: a.id === 'IPS-05' ? 'warning' : undefined },
      { label: 'Pumps running', value: bad ? '2 of 3' : '2 of 3', unit: '' },
      { label: 'Specific energy', value: fmtDec(j(0.41, 0.02), 2), unit: 'kWh/m³' }],
      trendLabel: 'Discharge pressure, last 24 h (bar)', trend: series(low ? 2.6 : 4.4, 0.5, low ? -0.5 : 0) };
  }
  if (a.type === 'manhole') {
    const p = bad === 2 ? 82 : bad === 1 ? 61 : 14;
    return { readings: [
      { label: 'Level', value: fmtDec(j(bad ? 71 : 34, 4), 0), unit: '% of depth', tone: bad ? tone(bad) : undefined },
      { label: 'Blockage probability (72 h)', value: fmtDec(j(p, 3), 0), unit: '%', tone: tone(bad) },
      { label: 'H₂S', value: fmtDec(j(bad ? 8.4 : 1.1, 0.5)), unit: 'ppm' },
      { label: 'Flow velocity', value: fmtDec(j(bad ? 0.35 : 0.85, 0.05), 2), unit: 'm/s' }],
      trendLabel: 'Level, last 24 h (% of depth)', trend: series(bad ? 66 : 32, 8, bad ? 8 : 0) };
  }
  return { readings: [
    { label: 'Line pressure', value: fmtDec(j(bad ? 2.6 : 4.5, 0.2), 1), unit: 'bar', tone: bad ? tone(bad) : undefined },
    { label: 'Valve position', value: fmtDec(j(100, 0), 0), unit: '% open' },
    { label: 'Surge events (24 h)', value: String(bad * 2 + (r() > 0.6 ? 1 : 0)) },
    { label: 'Leak detector', value: bad === 2 ? 'Acoustic alert' : bad ? 'Elevated' : 'Normal', tone: bad ? tone(bad) : undefined }],
    trendLabel: 'Line pressure, last 24 h (bar)', trend: series(bad ? 3 : 4.5, 0.5) };
}

/* ---------- equipment (diagnostic matrix) ---------- */
export interface Equip { id: string; name: string; station: string; stationId: string; type: string; health: number; degr: number; rul: number; winFrom: number; winTo: number; conf: number; advId?: string }
const E = (id: string, name: string, stationId: string, type: string, health: number, degr: number, rul: number, conf: number, advId?: string): Equip => {
  const st = SPS.find(s => s.id === stationId);
  return { id, name, station: st ? st.name : (stationId === 'STP-WAR' ? 'Warsan STP' : stationId === 'STP-JA' ? 'Jebel Ali STP' : IPS.find(i => i.id === stationId)?.name ?? stationId), stationId, type, health, degr, rul, winFrom: Math.max(1, Math.round(rul * 0.8)), winTo: Math.round(rul * 1.25), conf, advId };
};
export const EQUIP: Equip[] = [
  E('P-0102-P2', 'Pump P2', 'SPS-02', 'Submersible pump', 41, 19.2, 9, 91, 'ADV-3001'),
  E('P-0101-P3', 'Pump P3', 'SPS-01', 'Submersible pump', 58, 14.6, 16, 88, 'ADV-3003'),
  E('P-0814-P1', 'Pump P1', 'SPS-08', 'Submersible pump', 63, 11.8, 24, 84),
  E('P-1412-P1', 'Pump P1', 'SPS-14', 'Submersible pump', 66, 14.0, 31, 83, 'ADV-3016'),
  E('M-0602-M2', 'Motor M2', 'SPS-06', 'Motor', 69, 8.9, 38, 80, 'ADV-3017'),
  E('V-1201-VFD1', 'VFD 1', 'SPS-12', 'Variable-speed drive', 72, 6.4, 46, 78, 'ADV-3018'),
  E('CV-0301', 'Check valve CV-1', 'SPS-03', 'Check valve', 61, 9.7, 20, 81, 'ADV-3019'),
  E('P-0503-P4', 'Pump P4', 'SPS-05', 'Submersible pump', 74, 7.2, 52, 76),
  E('P-1301-P2', 'Pump P2', 'SPS-13', 'Submersible pump', 77, 6.1, 61, 74),
  E('P-0901-P1', 'Pump P1', 'SPS-09', 'Submersible pump', 83, 3.9, 96, 72),
  E('P-1001-P3', 'Pump P3', 'SPS-10', 'Submersible pump', 86, 3.1, 120, 70),
  E('P-1101-P2', 'Pump P2', 'SPS-11', 'Submersible pump', 88, 2.4, 150, 70),
  E('B-JA-B2', 'Aeration blower B2', 'STP-JA', 'Blower', 70, 10.9, 41, 79, 'ADV-3005'),
  E('B-WAR-B1', 'Aeration blower B1', 'STP-WAR', 'Blower', 79, 5.8, 74, 75),
  E('IP-03-P2', 'Booster pump P2', 'IPS-03', 'Irrigation pump', 68, 9.1, 33, 77),
  E('IP-07-P1', 'Booster pump P1', 'IPS-07', 'Irrigation pump', 52, 16.3, 12, 85, 'ADV-3006'),
  E('IP-05-P2', 'Booster pump P2', 'IPS-05', 'Irrigation pump', 75, 6.8, 58, 73),
  E('IP-08-P1', 'Booster pump P1', 'IPS-08', 'Irrigation pump', 71, 8.1, 44, 74, 'ADV-3028'),
];

/* ---------- per-station pump availability ---------- */
export type PumpState = 'Running' | 'Standby' | 'Maintenance' | 'Fault';
export function pumpsOf(s: Sps): { id: string; state: PumpState }[] {
  const out: { id: string; state: PumpState }[] = [];
  for (let i = 0; i < s.n; i++) {
    let st: PumpState = i < s.n - 1 ? 'Running' : 'Standby';
    if (s.id === 'SPS-02' && i === 1) st = 'Fault';
    if (s.id === 'SPS-05' && i === 3) st = 'Maintenance';
    if (s.id === 'SPS-08' && i === 0) st = 'Maintenance';
    if (s.id === 'SPS-12' && i === 2) st = 'Fault';
    if (s.id === 'SPS-14' && i === 2) st = 'Maintenance';
    out.push({ id: `P${i + 1}`, state: st });
  }
  return out;
}
export const availOf = (s: Sps) => { const p = pumpsOf(s); return (p.filter(x => x.state === 'Running' || x.state === 'Standby').length / p.length) * 100; };

/* ---------- sewer segments (blockage model) ---------- */
export interface Segment { id: string; name: string; base: number; station: string }
export const SEGMENTS: Segment[] = [
  ['DR-S-14', 'Deira Al Rigga trunk', 71, 'SPS-08'], ['AQ-S-14', 'Al Quoz trunk', 63, 'SPS-01'], ['BB-S-03', 'Business Bay collector', 58, 'SPS-02'], ['JU-S-07', 'Jumeirah 1 branch', 49, 'SPS-03'],
  ['RK-S-11', 'Ras Al Khor main', 46, 'SPS-12'], ['GH-S-05', 'Al Garhoud branch', 44, 'SPS-13'], ['MD-S-02', 'Mirdif collector', 41, 'SPS-14'], ['MA-S-09', 'Marina outfall line', 38, 'SPS-06'],
  ['AB-S-04', 'Al Barsha trunk', 35, 'SPS-05'], ['QU-S-01', 'Al Qusais main', 31, 'SPS-09'], ['MZ-S-06', 'Al Mizhar branch', 27, 'SPS-10'], ['NS-S-08', 'Nad Al Sheba branch', 24, 'SPS-11'],
  ['US-S-12', 'Umm Suqeim branch', 22, 'SPS-04'], ['JL-S-10', 'JLT collector', 20, 'SPS-07'], ['JV-S-15', 'Jebel Ali village line', 17, 'SPS-15'],
].map(([id, name, base, station]) => ({ id: id as string, name: name as string, base: base as number, station: station as string }));

/* ---------- SCADA fault queue extras (no advisory) ---------- */
export const EXTRA_ALARMS: Alarm[] = [
  { id: 'AL-9101', t: '15:58', assetId: 'SPS-11', asset: 'Nad Al Sheba PS', text: 'RTU communication lost · 2 min', sev: 'S3', scada: 'Active', sector: 'sewer' },
  { id: 'AL-9102', t: '15:41', assetId: 'MH-011', asset: 'Al Quoz trunk MH-011', text: 'H₂S 12.4 ppm (alarm 10 ppm)', sev: 'S2', scada: 'Active', sector: 'sewer' },
  { id: 'AL-9103', t: '15:12', assetId: 'IPS-04', asset: 'Al Warqa Parks PS', text: 'Flow meter signal drift', sev: 'S3', scada: 'Acknowledged in SCADA', sector: 'tse' },
  { id: 'AL-9104', t: '14:47', assetId: 'STP-WAR', asset: 'Warsan STP', text: 'Inlet screen differential pressure high', sev: 'S3', scada: 'Acknowledged in SCADA', sector: 'sewer' },
  { id: 'AL-9105', t: '14:20', assetId: 'CH-06', asset: 'Valve chamber CH-06', text: 'Surge event · 3 in 1 h', sev: 'S2', scada: 'Active', sector: 'sewer' },
  { id: 'AL-9106', t: '13:55', assetId: 'SPS-13', asset: 'Al Garhoud PS', text: 'Pump P2 starts per hour above limit', sev: 'S3', scada: 'Acknowledged in SCADA', sector: 'sewer' },
];

export const CLOCK_TZ = 'Asia/Dubai';
export const dubaiHours = (d = new Date()) => Number(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: CLOCK_TZ }).format(d)) + d.getMinutes() / 60;
export const fmtClock = (d: Date) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23', timeZone: CLOCK_TZ }).format(d);
export const fmtDT = (t: number) => new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: CLOCK_TZ }).format(new Date(t));
export const fmtHM = (t: number) => new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: CLOCK_TZ }).format(new Date(t));
