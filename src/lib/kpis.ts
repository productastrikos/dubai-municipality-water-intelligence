import type { KStatus, Level, PageId, Step } from '../data/types';
import { DESIGN_TOTAL, PLANTS, SPS, ZONES, clamp, fmtDec, fmtInt, hash, availOf, dubaiHours } from '../data/sim';
import type { TwinResult } from './twin';
import { forecast } from './forecast';
import { coverOf, networkLoss, tseModel, type ZoneModel } from './tse';

export interface KCtx { role?: Level; tick: number; twin?: TwinResult; twinBase?: TwinResult; pend?: [number, number, number, number]; verified?: number; plant?: string; zones?: ZoneModel[]; done?: string[] }

/** Approved advisories that change a KPI once they are in effect (stage Approved or later). Illustrative effect sizes. */
const EFFECT: Record<string, [string, number][]> = {
  'hub.pumpavail': [['ADV-3001', 0.7], ['ADV-3003', 0.5]],
  'hub.wetwell': [['ADV-3001', -2.5], ['ADV-3002', -2]],
  'hub.energy': [['ADV-3005', -0.008]],
  'tse.press': [['ADV-3042', -1]],
  'tse.loss': [['ADV-3041', -60]],
};
const effect = (id: string, ctx: KCtx) => (EFFECT[id] ?? []).reduce((a, [adv, d]) => a + (ctx.done?.includes(adv) ? d : 0), 0);

export interface KAdv { why: string[]; impact: string; conf: number; steps: Step[]; cat: string }
export interface KpiCfg {
  id: string; page: PageId; label: string; icon: string; unit: string; dir: 'up' | 'down'; normal: number; critical: number; dec: number; tu?: string;
  base: number; amp: number; vol: number; drift: number; delta: number; cap: string; min?: number; max?: number; int?: boolean;
  desc: string; interval: string; measures: string; formula: string; source: string;
  bd: { key: string; label: string; labels: string[]; spread: number; sum?: boolean }[];
  adv: KAdv; go: { label: string; page: PageId };
}

const ST = (text: string, owner: string, level: Level): Step => ({ text, owner, level });
const STATIONS = SPS.map(s => s.name.replace(' PS', ''));
const PL = PLANTS.map(p => p.short);
const ZN = ZONES.map(z => z.id + ' · ' + z.name.split(' – ')[0].replace(' Corridor', ''));
const LV = ['L1 Operator', 'L2 Supervisor', 'L3 Plant Manager', 'L4 Director'];
const base = { cap: 'vs yesterday', interval: 'every 10 s' };

function K(c: Partial<KpiCfg> & Pick<KpiCfg, 'id' | 'page' | 'label' | 'icon' | 'unit' | 'dir' | 'normal' | 'critical' | 'base' | 'desc' | 'measures' | 'formula' | 'source' | 'adv' | 'go'>): KpiCfg {
  return { dec: 1, amp: 0, vol: 0, drift: 0, delta: 0, bd: [], ...base, ...c } as KpiCfg;
}

export const KPI_CFG: KpiCfg[] = [
  /* ---- Navigation Hub ---- */
  K({ id: 'hub.treated', page: 'hub', label: 'Wastewater treated today', icon: 'droplets', unit: '%', tu: '%', dir: 'down', normal: 85, critical: 95, base: 79.7, amp: 3, vol: 0.5, drift: 2.4, delta: 0.024, max: 120,
    desc: 'Volume treated since 00:00 and plant load against design capacity.', measures: 'Wastewater treated at Jebel Ali, Warsan and Al Awir since 00:00 (UTC+04), with the plant load as a share of design capacity.',
    formula: 'Treated m³ = Σ plant inflow × hours elapsed. Load % = Σ inflow × 24 ÷ Σ design daily capacity (720,000 m³/d).', source: 'Plant inlet flow meters via SCADA historian.',
    bd: [{ key: 'plant', label: 'Plant', labels: PL, spread: 0.18 }],
    adv: { why: ['Load is climbing 2.4% day on day as evening inflow arrives earlier.', 'Jebel Ali already runs at 85% of design.'], impact: 'Above 85% load, treatment margin narrows and storm inflow can exceed hydraulic capacity.', conf: 80,
      steps: [ST('Rebalance a share of Jebel Ali catchment inflow to Al Awir', 'Plant Manager · Operations', 3), ST('Pre-position sludge handling for peak load', 'Supervisor · plants', 2)], cat: 'Process' },
    go: { label: 'Open STP Process Optimisation', page: 'stp' } }),
  K({ id: 'hub.inflow', page: 'hub', label: 'Network inflow now', icon: 'waves', unit: 'm³/h', tu: ' m³/h', dir: 'down', normal: 26000, critical: 29000, dec: 0, base: 23900, amp: 1800, vol: 350, drift: 900, delta: 0.018,
    desc: 'Combined inflow to the three treatment plants right now.', measures: 'Instantaneous wastewater inflow across the sewerage network, measured at plant inlets.', formula: 'Σ inlet flow at Jebel Ali + Warsan + Al Awir (m³/h).', source: 'Plant inlet flow meters via SCADA.',
    bd: [{ key: 'plant', label: 'Plant', labels: PL, spread: 0.2, sum: true }],
    adv: { why: ['Inflow is trending up 900 m³/h over seven days.', 'Evening peak overlaps rainfall-derived inflow risk.'], impact: 'Sustained inflow above 26,000 m³/h loads inlet works and pump stations beyond comfortable margins.', conf: 78,
      steps: [ST('Prepare flow-balancing between Warsan and Al Awir catchments', 'Plant Manager · Operations', 3), ST('Place standby pumps on hot standby at top-5 stations', 'Operator', 1)], cat: 'Hydraulic risk' },
    go: { label: 'Open Hydraulic Twin Simulator', page: 'twin' } }),
  K({ id: 'hub.pumpavail', page: 'hub', label: 'Critical pump availability, network-wide', icon: 'gauge', unit: '%', tu: '%', dir: 'up', normal: 98, critical: 95, base: 96.1, amp: 0.25, vol: 0.12, drift: -3, delta: -0.006, max: 100,
    desc: 'Share of critical pumps ready to run across all stations.', measures: 'Critical pumps available (running or healthy standby) as a share of all critical pumps.', formula: 'Available critical pumps ÷ installed critical pumps × 100.', source: 'Pump status and fault flags via SCADA; maintenance register.',
    bd: [{ key: 'station', label: 'Station', labels: STATIONS, spread: 0.06 }],
    adv: { why: ['Five pumps are out: two faulted and three in maintenance.', 'Business Bay, Ras Al Khor and Deira carry the largest share of the loss.'], impact: 'Below 95%, standby cover is lost at several stations ahead of the forecast rainfall.', conf: 84,
      steps: [ST('Expedite return of the three maintenance pumps', 'Supervisor · maintenance planning', 2), ST('Pre-position a mobile pump for Business Bay', 'Plant Manager · Operations', 3)], cat: 'Asset health' },
    go: { label: 'Open pump availability drill-down', page: 'diag' } }),
  K({ id: 'hub.wetwell', page: 'hub', label: 'Average wet-well level', icon: 'activity', unit: '%', tu: '%', dir: 'down', normal: 60, critical: 75, base: 54.5, amp: 6, vol: 1, drift: 9, delta: 0.031, max: 100,
    desc: 'Average fill level of pump-station wet wells.', measures: 'Mean wet-well fill across the 15 sewage pump stations.', formula: 'Σ (level % of each well) ÷ 15.', source: 'Ultrasonic level sensors via SCADA.',
    bd: [{ key: 'station', label: 'Station', labels: STATIONS, spread: 0.3 }],
    adv: { why: ['Levels rise 9 points over the week, led by Business Bay and Deira.', 'Evening inflow peak adds about 6 points.'], impact: 'Average above 60% leaves little buffer for a storm; individual wells may reach overflow level.', conf: 82,
      steps: [ST('Pre-drain wells above 70% before the evening peak', 'Supervisor · shift lead', 2), ST('Hold standby pumps ready at flagged stations', 'Operator', 1)], cat: 'Hydraulic risk' },
    go: { label: 'Open Hydraulic Twin Simulator', page: 'twin' } }),
  K({ id: 'hub.energy', page: 'hub', label: 'Treatment energy intensity', icon: 'zap', unit: 'kWh/m³', tu: ' kWh/m³', dir: 'down', normal: 0.55, critical: 0.65, dec: 2, base: 0.57, amp: 0.02, vol: 0.005, drift: 0.02, delta: 0.012,
    desc: 'Energy used to treat each cubic metre.', measures: 'Electrical energy used for treatment per m³ treated, across the three plants.', formula: 'Σ plant kWh ÷ Σ m³ treated (rolling 24 h).', source: 'Plant energy meters and inlet flow meters.',
    bd: [{ key: 'plant', label: 'Plant', labels: PL, spread: 0.12 }],
    adv: { why: ['Blower energy is 11% above need at Jebel Ali during low load.', 'Al Awir aeration share of energy is 57%.'], impact: 'Each +0.01 kWh/m³ costs about AED 2,200/day at AED 0.30/kWh.', conf: 79,
      steps: [ST('Trim aeration setpoints in low-load windows', 'Plant Manager · Plants', 3), ST('Inspect blower inlet filters', 'Maintenance crew C', 1)], cat: 'Energy' },
    go: { label: 'Open STP Process Optimisation', page: 'stp' } }),
  K({ id: 'hub.reuse', page: 'hub', label: 'Recycled water (TSE) reuse rate', icon: 'recycle', unit: '%', tu: '%', dir: 'up', normal: 75, critical: 60, base: 71.4, amp: 1.5, vol: 0.4, drift: 1, delta: 0.009, max: 100,
    desc: 'Share of treated effluent reused as TSE.', measures: 'Treated effluent delivered for reuse (irrigation) as a share of total treated effluent.', formula: 'TSE delivered ÷ treated effluent × 100.', source: 'TSE outlet and plant effluent meters.',
    bd: [{ key: 'plant', label: 'Plant', labels: PL, spread: 0.1 }],
    adv: { why: ['Z4 and Z2 draw is capped by low reservoir level and leakage.', 'Off-peak TSE storage is under-used.'], impact: 'Below 75%, more effluent is discharged and fresh water is used for irrigation.', conf: 76,
      steps: [ST('Increase off-peak TSE storage fill at Z4 and Z2', 'Plant Manager · TSE operations', 3)], cat: 'TSE balance' },
    go: { label: 'Open TSE Network & Irrigation Balance', page: 'tse' } }),
  K({ id: 'hub.tse48', page: 'hub', label: 'Irrigation supply covers demand, next 48 h', icon: 'sprout', unit: '%', tu: '%', dir: 'up', normal: 95, critical: 85, base: 84.3, amp: 1, vol: 0.3, drift: -6, delta: -0.012, max: 100,
    desc: 'Forecast share of irrigation demand that supply can meet.', measures: 'Network-wide share of forecast 48 h irrigation demand that forecast TSE supply can cover.', formula: 'Σ min(supply, demand) ÷ Σ demand over the next 48 h × 100.', source: 'TSE flow meters, reservoir levels, weather-driven demand forecast.',
    bd: [{ key: 'zone', label: 'Zone', labels: ZN, spread: 0.1 }],
    adv: { why: ['Z4 forecast heat factor is 1.22.', 'Z3 and Z4 irrigation windows overlap on the same main.'], impact: 'Up to 21% of Z4 landscape under-irrigated across 48 h.', conf: 87,
      steps: [ST('Shift Z4 irrigation window to 02:00–04:30', 'Plant Manager · TSE operations', 3), ST('Shift Z3 start to 04:30', 'Plant Manager · TSE operations', 3), ST('Apply schedules in SCADA', 'Operator · TSE', 1)], cat: 'TSE balance' },
    go: { label: 'Open TSE Network & Irrigation Balance', page: 'tse' } }),
  K({ id: 'hub.telemetry', page: 'hub', label: 'Telemetry availability', icon: 'radio', unit: '%', tu: '%', dir: 'up', normal: 99, critical: 97, base: 99.2, amp: 0.05, vol: 0.05, drift: -0.9, delta: 0.001, max: 100, interval: 'every 30 s',
    desc: 'Share of SCADA tags reporting valid values.', measures: 'Share of monitored tags with fresh, valid readings.', formula: 'Tags reporting valid in last 60 s ÷ total tags × 100.', source: 'SCADA link health and tag quality flags.',
    bd: [{ key: 'station', label: 'Station', labels: STATIONS, spread: 0.01 }],
    adv: { why: ['RTU at Nad Al Sheba lost communication for 2 minutes.', 'Three RTUs show rising packet loss.'], impact: 'Below 99%, diagnosis and forecasts lose evidence at some stations.', conf: 72,
      steps: [ST('Inspect Nad Al Sheba RTU antenna and power', 'Maintenance crew B', 2)], cat: 'Data quality' },
    go: { label: 'Open Asset Diagnostic Matrix', page: 'diag' } }),

  /* ---- Asset Diagnostic Matrix ---- */
  K({ id: 'diag.degr', page: 'diag', label: 'Pump efficiency degradation vs baseline', icon: 'trendingDown', unit: '%', tu: '%', dir: 'down', normal: 8, critical: 12, base: 8.4, amp: 0.2, vol: 0.12, drift: 1.4, delta: 0.02,
    desc: 'Average efficiency loss of monitored pumps against their baseline curve.', measures: 'Mean drop in hydraulic efficiency of monitored pumps versus the commissioned baseline.', formula: 'Mean over pumps of (baseline kWh per m³ lifted ÷ current kWh per m³ lifted − 1) × 100.', source: 'Pump power, flow and head via SCADA; baseline curves.',
    bd: [{ key: 'station', label: 'Station', labels: STATIONS, spread: 0.7 }],
    adv: { why: ['Business Bay P2 (−19%) and Mirdif P1 (−14%) pull the average up.', 'Efficiency loss is accelerating after the dust season.'], impact: 'Each additional point adds about 2.3 MWh/month and raises failure probability.', conf: 83,
      steps: [ST('Schedule impeller replacement on the three worst pumps', 'Supervisor · maintenance planning', 2), ST('Include wear-ring clearance checks in the next PM round', 'Plant Manager · Maintenance', 3)], cat: 'Asset health' },
    go: { label: 'Open equipment matrix', page: 'diag' } }),
  K({ id: 'diag.fail', page: 'diag', label: 'Failures predicted', icon: 'alertTriangle', unit: '7 d · 30 d', dir: 'down', normal: 2, critical: 4, dec: 0, int: true, tu: '', base: 3, amp: 0.4, vol: 0.2, drift: 1.5, delta: 0.1,
    desc: 'Failures expected in 7 and 30 days at 70% confidence or higher.', measures: 'Count of assets predicted to fail within 7 days (status basis) and within 30 days.', formula: 'Assets with failure probability ≥ 70% inside the window.', source: 'Condition model on vibration, temperature, power and flow trends.',
    bd: [{ key: 'type', label: 'Type', labels: ['Submersible pump', 'Motor', 'VFD', 'Check valve', 'Blower'], spread: 0.6, sum: true }],
    adv: { why: ['Three pumps show failure signatures inside 7 days.', 'Two more are inside 14 days.'], impact: 'Unplanned failures cost about three times planned work.', conf: 85,
      steps: [ST('Convert the three 7-day items into planned jobs this week', 'Supervisor · maintenance planning', 2), ST('Reserve spare impellers and bearings', 'Plant Manager · Maintenance', 3)], cat: 'Asset health' },
    go: { label: 'Open equipment matrix', page: 'diag' } }),
  K({ id: 'diag.rul', page: 'diag', label: 'Lowest remaining useful life, critical assets', icon: 'timer', unit: 'days', tu: ' days', dir: 'up', normal: 30, critical: 10, dec: 0, int: true, base: 9, amp: 0, vol: 0.2, drift: -7, delta: -0.2, cap: 'vs 7 days ago', min: 0,
    desc: 'Shortest remaining life among critical assets.', measures: 'Smallest remaining useful life (RUL) among assets flagged critical.', formula: 'min over critical assets of RUL (days), from the condition model.', source: 'Condition model, maintenance history.',
    bd: [{ key: 'asset', label: 'Asset', labels: ['Business Bay P2', 'Jumeirah Coastal P1', 'Al Quoz P3', 'Jumeirah 1 CV-1', 'Mirdif P1', 'Jebel Ali B2'], spread: 1 }],
    adv: { why: ['Business Bay P2 has 9 days of life and is already derated.', 'Jumeirah Coastal P1 follows at 12 days.'], impact: 'Failure of P2 removes the pumping margin ahead of the forecast storm.', conf: 91,
      steps: [ST('Pull Business Bay P2 for impeller replacement', 'Maintenance crew A', 2), ST('Pre-order replacement for Jumeirah Coastal P1', 'Supervisor · maintenance planning', 2)], cat: 'Asset health' },
    go: { label: 'Open equipment matrix', page: 'diag' } }),
  K({ id: 'diag.pm', page: 'diag', label: 'Planned maintenance share', icon: 'calendarCheck', unit: '%', tu: '%', dir: 'up', normal: 85, critical: 75, base: 83.5, amp: 0.4, vol: 0.2, drift: -1, delta: -0.008, max: 100, cap: 'vs last week',
    desc: 'Share of maintenance work done as planned (target 85% or more).', measures: 'Planned maintenance hours as a share of all maintenance hours.', formula: 'Planned work-order hours ÷ total work-order hours × 100.', source: 'Maintenance work-order register.',
    bd: [{ key: 'crew', label: 'Crew', labels: ['Crew A', 'Crew B', 'Crew C', 'Crew D'], spread: 0.08 }],
    adv: { why: ['Four planned jobs slipped after crews were reassigned.', 'Reactive callouts are up 18% this month.'], impact: 'Below target, failures and repair costs rise.', conf: 83,
      steps: [ST('Protect two crews for planned work', 'Plant Manager · Maintenance', 3), ST('Bring forward four planned jobs', 'Supervisor · maintenance planning', 2)], cat: 'Asset health' },
    go: { label: 'Open Governance & Audit Trail', page: 'gov' } }),

  /* ---- Hydraulic Twin ---- */
  K({ id: 'twin.risk', page: 'twin', label: 'Stations at overflow risk', icon: 'cloudRain', unit: 'stations', tu: '', dir: 'down', normal: 0, critical: 2, dec: 0, int: true, base: 3, vol: 0, drift: 1, delta: 0.5, cap: 'vs yesterday',
    desc: 'Stations whose wet well is forecast to overflow under the scenario.', measures: 'Pump stations with modelled overflow probability of 50% or more under the current scenario.', formula: 'Count of stations where the twin predicts wet-well level ≥ 95% inside 12 h (risk ≥ 50%).', source: 'Hydraulic twin; rainfall forecast; pump availability.',
    bd: [{ key: 'station', label: 'Station', labels: STATIONS, spread: 0.5 }],
    adv: { why: ['Rain-derived inflow exceeds available pumping at three stations.', 'Business Bay and Ras Al Khor have a faulted pump; Deira has one in maintenance.'], impact: 'Overflow near the three stations in 2.5–4 h at the forecast rain.', conf: 84,
      steps: [ST('Pre-drain the three wet wells to 45%', 'Supervisor · shift lead', 2), ST('Divert 15% of inflow to neighbouring stations', 'Plant Manager · Operations', 3), ST('Stage two tankers', 'Plant Manager · Operations', 3)], cat: 'Hydraulic risk' },
    go: { label: 'Open scenario controls', page: 'twin' } }),
  K({ id: 'twin.block', page: 'twin', label: 'Blockage risk · segments above 70%', icon: 'shield', unit: 'segments', tu: '', dir: 'down', normal: 1, critical: 3, dec: 0, int: true, base: 2, drift: 0.5, delta: 0.3, cap: 'vs yesterday',
    desc: 'Sewer segments above 70% blockage probability in the next 72 h.', measures: 'Segments whose modelled blockage probability over the next 72 h is 70% or higher.', formula: 'Count of segments with P(blockage, 72 h) ≥ 70%. Probability from flow, level, H₂S and cleaning history.', source: 'Blockage model; level and flow sensors; jetting records.',
    bd: [{ key: 'segment', label: 'Segment', labels: ['DR-S-14 Deira', 'AQ-S-14 Al Quoz', 'BB-S-03 Business Bay', 'JU-S-07 Jumeirah', 'RK-S-11 Ras Al Khor', 'GH-S-05 Garhoud'], spread: 0.2 }],
    adv: { why: ['DR-S-14 sits at 71% and AQ-S-14 rises with rainfall.', 'Last jetting of DR-S-14 was 14 months ago.'], impact: 'Blocked segments cause surcharge even when pumps are healthy.', conf: 80,
      steps: [ST('Jet DR-S-14 and AQ-S-14', 'Network crew B', 2), ST('CCTV inspect after jetting', 'Network crew B', 1)], cat: 'Hydraulic risk' },
    go: { label: 'Open blockage risk table', page: 'twin' } }),
  K({ id: 'twin.ready', page: 'twin', label: 'Stations storm-ready', icon: 'shield', unit: '/ 15', tu: ' of 15', dir: 'up', normal: 13, critical: 9, dec: 0, int: true, base: 10, drift: -1, delta: -0.1, cap: 'vs yesterday',
    desc: 'Stations with full pumping, standby and low overflow risk.', measures: 'Stations with all pumps available, no scenario outage and modelled overflow risk below 25%.', formula: 'Count of stations meeting all three conditions (out of 15).', source: 'Hydraulic twin; pump status.',
    bd: [{ key: 'station', label: 'Station', labels: STATIONS, spread: 0.5 }],
    adv: { why: ['Five stations have a pump faulted or in maintenance.', 'Higher rainfall pushes more stations above 25% risk.'], impact: 'Fewer than 13 storm-ready stations reduces network resilience.', conf: 82,
      steps: [ST('Return maintenance pumps to service at Al Barsha, Deira and Mirdif', 'Supervisor · maintenance planning', 2), ST('Pre-position a mobile pump', 'Plant Manager · Operations', 3)], cat: 'Asset health' },
    go: { label: 'Open scenario controls', page: 'twin' } }),
  K({ id: 'twin.spare', page: 'twin', label: 'Spare pumping capacity', icon: 'gauge', unit: '%', tu: '%', dir: 'up', normal: 35, critical: 20, base: 43, drift: -3, delta: -0.02, cap: 'vs yesterday', max: 100,
    desc: 'Network pumping capacity left after inflow under the scenario.', measures: 'Pumping capacity not used by dry-weather plus scenario rain inflow, as a share of available capacity.', formula: '(Σ available pump capacity − Σ inflow) ÷ Σ available pump capacity × 100.', source: 'Hydraulic twin; pump status.',
    bd: [{ key: 'station', label: 'Station', labels: STATIONS, spread: 0.5 }],
    adv: { why: ['Pumps out of service cut capacity by about 15%.', 'Rain inflow consumes the remaining margin.'], impact: 'Below 20% spare, a single further pump trip can cause overflow.', conf: 83,
      steps: [ST('Start standby pumps at the flagged stations (in SCADA)', 'Operator', 1), ST('Bring forward return-to-service of maintenance pumps', 'Supervisor · maintenance planning', 2)], cat: 'Hydraulic risk' },
    go: { label: 'Open scenario controls', page: 'twin' } }),

  /* ---- Governance ---- */
  K({ id: 'gov.pending', page: 'gov', label: 'Pending approvals by level', icon: 'clock', unit: 'pending', tu: '', dir: 'down', normal: 20, critical: 35, dec: 0, int: true, base: 29, drift: 4, delta: 0.1,
    desc: 'Advisories waiting for a decision.', measures: 'Advisories raised but not yet approved, rejected or closed, by the level they are routed to.', formula: 'Count of open advisories with stage Solution ready, split by routed-to level (L1–L4).', source: 'Platform approval queue.',
    bd: [{ key: 'level', label: 'Level', labels: LV, spread: 0.4, sum: true }],
    adv: { why: ['L3 holds the most waiting items, two of them critical.', 'Median wait at L3 is 31 minutes.'], impact: 'Delays on critical items raise overflow probability.', conf: 85,
      steps: [ST('Allow L2 to approve pre-drain for wells above 70%', 'Director · Operations', 4), ST('Clear the L3 queue in this shift', 'Plant Manager · Operations', 3)], cat: 'Governance' },
    go: { label: 'Open approvals queue', page: 'gov' } }),
  K({ id: 'gov.ttd', page: 'gov', label: 'Median time to decision', icon: 'timer', unit: 'min', tu: ' min', dir: 'down', normal: 12, critical: 25, base: 17, amp: 1.5, vol: 0.5, drift: 3, delta: 0.06, min: 0,
    desc: 'Median minutes from advisory raised to decision.', measures: 'Median elapsed time between an advisory reaching Solution ready and its approval, rejection or escalation decision.', formula: 'Median of (decision time − solution-ready time), last 7 days.', source: 'Platform audit trail.',
    bd: [{ key: 'level', label: 'Level', labels: LV, spread: 0.5 }],
    adv: { why: ['L3 decisions take 31 minutes at median.', 'Critical items wait as long as routine ones.'], impact: 'Each extra 10 minutes on a critical item adds about 4 points of overflow probability.', conf: 80,
      steps: [ST('Add a 10-minute auto-escalation reminder', 'Plant Manager · Operations', 3), ST('Nominate deputy approvers', 'Director · Operations', 4)], cat: 'Governance' },
    go: { label: 'Open audit trail', page: 'gov' } }),
  K({ id: 'gov.closed', page: 'gov', label: 'Advisories closed and verified, 30 days', icon: 'checkCircle', unit: 'closed', tu: '', dir: 'up', normal: 40, critical: 25, dec: 0, int: true, base: 47, amp: 1, vol: 0.3, drift: 4, delta: 0.09, cap: 'vs prior 30 d',
    desc: 'Advisories that reached Verified in the last 30 days.', measures: 'Advisories whose outcome was verified from SCADA read-back.', formula: 'Count of advisories with stage Verified in the last 30 days.', source: 'Platform lifecycle tracker; SCADA read-back.',
    bd: [{ key: 'cat', label: 'Category', labels: ['Asset health', 'Hydraulic risk', 'Process', 'TSE balance', 'Energy'], spread: 0.4, sum: true }],
    adv: { why: ['Closure rate is steady.', 'Two items were closed without read-back.'], impact: 'Unverified closures weaken the accuracy measure.', conf: 80, steps: [ST('Enable mandatory read-back before Verified', 'Plant Manager · Quality', 3)], cat: 'Governance' },
    go: { label: 'Open audit trail', page: 'gov' } }),
  K({ id: 'gov.precision', page: 'gov', label: 'Prediction precision, verified outcomes only', icon: 'target', unit: '%', tu: '%', dir: 'up', normal: 85, critical: 75, base: 85.4, amp: 0.3, vol: 0.15, drift: -2.5, delta: -0.004, max: 100, cap: 'vs prior 30 d',
    desc: 'Share of predictions confirmed by verified outcomes.', measures: 'Of predictions with a verified outcome, the share that proved correct.', formula: 'Correct verified predictions ÷ all verified predictions × 100 (unverified excluded).', source: 'Platform lifecycle tracker; SCADA read-back; work-order findings.',
    bd: [{ key: 'model', label: 'Model', labels: ['Failure', 'Blockage', 'Overflow', 'Compliance', 'TSE balance'], spread: 0.12 }],
    adv: { why: ['Blockage model precision is 78%.', 'False alarms cluster in Deira and Al Garhoud.'], impact: 'Below 85%, crews lose trust in advisories.', conf: 80, steps: [ST('Approve blockage-model recalibration', 'Plant Manager · Analytics', 3)], cat: 'Governance' },
    go: { label: 'Open AI accuracy', page: 'gov' } }),

  /* ---- TSE ---- */
  K({ id: 'tse.cover', page: 'tse', label: 'Supply covers demand, 48 h (worst case)', icon: 'sprout', unit: '%', tu: '%', dir: 'up', normal: 95, critical: 85, base: 68.1, amp: 1.2, vol: 0.4, drift: -4, delta: -0.031, max: 100,
    desc: 'Lowest zone coverage of forecast irrigation demand.', measures: 'The worst zone’s forecast supply as a share of forecast demand over the next 48 h.', formula: 'min over zones of Σ min(supply, demand) ÷ Σ demand × 100.', source: 'Zone flow meters, reservoir levels, demand forecast.',
    bd: [{ key: 'zone', label: 'Zone', labels: ZN, spread: 0.1 }],
    adv: { why: ['Z4 reservoir at 31% and heat factor 1.22.', 'Z3 and Z4 windows overlap 02:00–05:00.'], impact: 'Up to 21% of Z4 under-irrigated across 48 h.', conf: 87,
      steps: [ST('Shift Z4 irrigation to 02:00–04:30', 'Plant Manager · TSE operations', 3), ST('Shift Z3 start to 04:30', 'Plant Manager · TSE operations', 3)], cat: 'TSE balance' },
    go: { label: 'Open zone supply vs demand', page: 'tse' } }),
  K({ id: 'tse.press', page: 'tse', label: 'Network pressure deviation', icon: 'gauge', unit: 'of 6 zones', tu: '', dir: 'down', normal: 0, critical: 2, dec: 0, int: true, base: 2, drift: 0.8, delta: 0.1,
    desc: 'Zones with pressure outside the 3.5–5.5 bar band.', measures: 'Zones whose average pressure is outside the 3.5–5.5 bar band.', formula: 'Count of zones with mean pressure < 3.5 or > 5.5 bar (last hour).', source: 'Zone pressure transmitters via SCADA.',
    bd: [{ key: 'zone', label: 'Zone', labels: ZN, spread: 0.1 }],
    adv: { why: ['Z5 pressure is low (2.4 bar) from a leak near CH-07.', 'Z6 is high (6.1 bar) from pump over-speed.'], impact: 'Low pressure starves sprinklers; high pressure stresses pipes.', conf: 84,
      steps: [ST('Isolate and inspect the main near CH-07', 'Network crew D', 2), ST('Lower VFD minimum speed at IPS-08', 'Supervisor · TSE', 2)], cat: 'TSE network' },
    go: { label: 'Open pressure anomalies', page: 'tse' } }),
  K({ id: 'tse.eff', page: 'tse', label: 'Distribution efficiency', icon: 'percent', unit: '%', tu: '%', dir: 'up', normal: 92, critical: 88, base: 89.8, amp: 0.3, vol: 0.12, drift: -1.1, delta: -0.007, max: 100,
    desc: 'Delivered volume as a share of supplied volume.', measures: 'TSE delivered to demand points as a share of TSE supplied into the network.', formula: 'Delivered ÷ supplied × 100.', source: 'Supply and delivery flow meters.',
    bd: [{ key: 'zone', label: 'Zone', labels: ZN, spread: 0.04 }],
    adv: { why: ['Zone Z2 night flow is up 310 m³/h.', 'Z5 leak adds about 90 m³/h.'], impact: 'Each point of efficiency is about 84 m³/h of TSE.', conf: 78, steps: [ST('Acoustic leak survey in Z2', 'Network crew D', 2), ST('Repair the Z5 main at CH-07', 'Network crew D', 2)], cat: 'TSE network' },
    go: { label: 'Open loss anomalies', page: 'tse' } }),
  K({ id: 'tse.loss', page: 'tse', label: 'Network losses', icon: 'arrowDown', unit: 'm³/h', tu: ' m³/h', dir: 'down', normal: 600, critical: 1000, dec: 0, base: 860, amp: 40, vol: 15, drift: 90, delta: 0.03,
    desc: 'Supplied minus delivered TSE.', measures: 'Volume of TSE supplied but not delivered (leaks, overflows, metering error).', formula: 'Supplied m³/h − delivered m³/h.', source: 'Supply and delivery flow meters.',
    bd: [{ key: 'zone', label: 'Zone', labels: ZN, spread: 0.5, sum: true }],
    adv: { why: ['Losses grew 90 m³/h in a week.', 'Z2 and Z5 hold more than half of them.'], impact: 'About AED 8,700/day of treated water lost.', conf: 78, steps: [ST('Leak survey in Z2 and Z5', 'Network crew D', 2)], cat: 'TSE network' },
    go: { label: 'Open loss anomalies', page: 'tse' } }),

  /* ---- Executive ---- */
  K({ id: 'exe.overflow', page: 'exec', label: 'Overflow events, 30 days', icon: 'cloudRain', unit: 'actual', tu: '', dir: 'down', normal: 1, critical: 3, dec: 0, int: true, base: 2, drift: 1, delta: 0.2, cap: 'vs prior 30 d',
    desc: 'Actual overflow events; prevented events counted separately.', measures: 'Wet-well or manhole overflow events (actual) and events avoided by pre-emptive action (prevented).', formula: 'Actual = confirmed overflows. Prevented = at-risk events where a recommended action was approved and no overflow followed.', source: 'SCADA overflow alarms; platform lifecycle tracker.',
    bd: [{ key: 'cause', label: 'Cause', labels: ['Pump fault', 'Blockage', 'Storm inflow', 'Power'], spread: 0.5, sum: true }],
    adv: { why: ['Both events were at stations without a pre-drain playbook.', 'Six stations still lack one.'], impact: 'Each overflow costs about AED 180,000.', conf: 78, steps: [ST('Roll the pre-drain playbook out to six stations', 'Director · Operations', 4)], cat: 'Outcomes' },
    go: { label: 'Open outcomes', page: 'exec' } }),
  K({ id: 'exe.energy', page: 'exec', label: 'Energy, last 30 days', icon: 'zap', unit: 'GWh', tu: ' GWh', dir: 'down', normal: 14.5, critical: 15.5, dec: 2, base: 14.8, amp: 0.05, vol: 0.03, drift: 0.4, delta: 0.012, cap: 'vs prior 30 d',
    desc: 'Network energy use and cost at the tariff.', measures: 'Electrical energy used by plants and pump stations over 30 days; cost at AED 0.30/kWh.', formula: 'Σ metered kWh over 30 days. AED = kWh × 0.30.', source: 'Plant and station energy meters; tariff assumption.',
    bd: [{ key: 'plant', label: 'Plant', labels: ['Jebel Ali STP', 'Warsan STP', 'Al Awir STP', 'Sewage pump stations', 'Irrigation pump stations'], spread: 0.4, sum: true }],
    adv: { why: ['Peak-band load is 9% above the 30-day mean.', 'Blower over-delivery at low load.'], impact: 'About AED 38,000/month avoidable.', conf: 77, steps: [ST('Shift sludge pumping and non-critical blower cycles off-peak', 'Director · Operations', 4)], cat: 'Energy' },
    go: { label: 'Open energy breakdown', page: 'exec' } }),
  K({ id: 'exe.savings', page: 'exec', label: 'AI-attributed savings, 30 days', icon: 'coins', unit: 'AED M', tu: ' AED M', dir: 'up', normal: 1, critical: 0.6, dec: 2, base: 1.27, amp: 0.01, vol: 0.01, drift: 0.18, delta: 0.07, cap: 'vs prior 30 d',
    desc: 'Savings credited to approved advisories.', measures: 'Avoided breakdowns, avoided overflows and energy saved, credited to advisories that were approved and verified.', formula: 'Σ (avoided-breakdown count × AED 85,000) + (avoided overflows × AED 180,000) + energy saved × AED 0.30/kWh.', source: 'Platform lifecycle tracker; unit costs as listed.',
    bd: [{ key: 'cat', label: 'Source', labels: ['Avoided breakdowns', 'Avoided overflows', 'Energy optimisation', 'Reduced TSE losses'], spread: 0.4, sum: true }],
    adv: { why: ['Savings are above target and rising.'], impact: 'No action needed.', conf: 75, steps: [ST('Extend playbooks to six more stations', 'Director · Operations', 4)], cat: 'Outcomes' },
    go: { label: 'Open savings', page: 'exec' } }),
  K({ id: 'exe.health', page: 'exec', label: 'Network health index', icon: 'heartPulse', unit: '/ 100', tu: '', dir: 'up', normal: 85, critical: 75, base: 81.6, amp: 0.3, vol: 0.2, drift: -2.3, delta: -0.012, cap: 'vs 14 d ago', max: 100,
    desc: 'Composite score of asset condition, availability and risk.', measures: 'Composite of asset condition, pump availability, telemetry quality, maintenance adherence and open risk.', formula: '0.35·condition + 0.25·availability + 0.15·telemetry + 0.15·maintenance + 0.10·(100 − open risk).', source: 'Platform health model.',
    bd: [{ key: 'component', label: 'Component', labels: ['Asset condition', 'Pump availability', 'Telemetry', 'Maintenance adherence', 'Open risk'], spread: 0.1 }],
    adv: { why: ['Four stations drive 70% of the decline.', 'Eleven assets have under 30 days of life.'], impact: 'Index forecast to fall below 80 within 5 days.', conf: 81, steps: [ST('Approve the bundled refurbishment package (AED 640,000)', 'Director · Operations', 4)], cat: 'Asset health' },
    go: { label: 'Open health index', page: 'exec' } }),
];

/* STP per-plant KPI variants */
const STP_BASE: Record<string, { comp: number; load: number; energy: number; k4: number }> = { warsan: { comp: 98.2, load: 79, energy: 0.62, k4: 31 }, jebelali: { comp: 99.6, load: 85.4, energy: 0.52, k4: 54 }, alawir: { comp: 99.1, load: 66.9, energy: 0.68, k4: 57 } };
export function stpCfgs(plantId: string): KpiCfg[] {
  const p = PLANTS.find(x => x.id === plantId)!; const b = STP_BASE[plantId];
  const bg = [{ key: 'unit', label: 'Process unit', labels: ['Inlet works', 'Primary', 'Aeration', 'Clarifiers', 'Tertiary', 'Disinfection'], spread: 0.1 }];
  const sdv = (id: string) => `${id}.${plantId}`;
  const k4 = p.biogas
    ? K({ id: sdv('stp.k4'), page: 'stp', label: 'Biogas share of plant power', icon: 'flame', unit: '%', tu: '%', dir: 'up', normal: 35, critical: 25, base: b.k4, amp: 1, vol: 0.4, drift: -2.5, delta: -0.02, max: 100,
        desc: 'Share of plant power supplied by on-site biogas.', measures: 'Electricity generated from digester biogas as a share of total plant electricity.', formula: 'Biogas generation kWh ÷ plant consumption kWh × 100.', source: 'CHP meters and plant energy meters.', bd: bg,
        adv: { why: ['Digester 2 runs 2.2 °C below setpoint.', 'Heat-exchanger fouling cuts gas yield 8%.'], impact: 'Below 30%, about AED 9,000/month of energy is bought instead.', conf: 74, steps: [ST('Schedule heat-exchanger HX-2 cleaning', 'Maintenance crew C', 2)], cat: 'Process' }, go: { label: 'Open process view', page: 'stp' } })
    : K({ id: sdv('stp.k4'), page: 'stp', label: 'Aeration share of energy', icon: 'wind', unit: '%', tu: '%', dir: 'down', normal: 50, critical: 60, base: b.k4, amp: 1.2, vol: 0.4, drift: 1.5, delta: 0.012, max: 100,
        desc: 'Share of plant energy used by aeration.', measures: 'Blower energy as a share of total plant energy.', formula: 'Blower kWh ÷ plant kWh × 100.', source: 'Blower and plant energy meters.', bd: bg,
        adv: { why: ['DO overshoots at low overnight load.', 'Fixed-speed blowers cannot trim.'], impact: 'About AED 8,000–17,000/month recoverable.', conf: 78, steps: [ST('Lower overnight DO setpoint', 'Process engineer', 3)], cat: 'Energy' }, go: { label: 'Open setpoint advisories', page: 'stp' } });
  return [
    K({ id: sdv('stp.compliance'), page: 'stp', label: 'Effluent compliance, 30 days', icon: 'flask', unit: '%', tu: '%', dir: 'up', normal: 99, critical: 97, base: b.comp, amp: 0.1, vol: 0.05, drift: plantId === 'warsan' ? -1.1 : 0.1, delta: plantId === 'warsan' ? -0.006 : 0.001, max: 100, cap: 'vs prior 30 d',
      desc: 'Share of effluent samples within permit limits.', measures: 'Samples within BOD, TSS, NH₄-N, turbidity and chlorine limits as a share of samples taken.', formula: 'Compliant sample parameters ÷ total sample parameters × 100 (30 days).', source: 'Plant laboratory and online analysers.', bd: [{ key: 'param', label: 'Parameter', labels: ['BOD', 'TSS', 'NH₄-N', 'Turbidity', 'Residual chlorine'], spread: 0.01 }],
      adv: { why: ['NH₄-N effluent is rising toward its 5 mg/L limit.', 'Basin 3 DO is below 1.5 mg/L most evenings.'], impact: 'Ammonia exceedance is forecast within about 48 h.', conf: 82, steps: [ST('Raise basin 3 DO setpoint to 2.2 mg/L, 16:00–02:00', 'Process engineer · Warsan', 3), ST('Re-check NH₄-N at the 02:00 sample', 'Lab technician', 1)], cat: 'Process' }, go: { label: 'Open compliance risk', page: 'stp' } }),
    K({ id: sdv('stp.inflow'), page: 'stp', label: 'Inflow vs design capacity', icon: 'waves', unit: '%', tu: '%', dir: 'down', normal: 85, critical: 95, base: b.load, amp: 3, vol: 0.5, drift: 2, delta: 0.012, max: 130,
      desc: 'Plant inflow as a share of design daily capacity.', measures: 'Current inflow rate expressed against design capacity.', formula: 'Inflow m³/h × 24 ÷ design m³/d × 100.', source: 'Plant inlet flow meter; design data.', bd: bg,
      adv: { why: ['Evening load rises toward design capacity.', 'Rain would add inflow.'], impact: 'Above 85%, treatment margin narrows.', conf: 78, steps: [ST('Rebalance catchment inflow to a plant with headroom', 'Plant Manager · Operations', 3)], cat: 'Process' }, go: { label: 'Open process view', page: 'stp' } }),
    K({ id: sdv('stp.energy'), page: 'stp', label: 'Specific energy', icon: 'zap', unit: 'kWh/m³', tu: ' kWh/m³', dir: 'down', normal: 0.55, critical: 0.7, dec: 2, base: b.energy, amp: 0.02, vol: 0.005, drift: 0.02, delta: 0.01,
      desc: 'Energy used per cubic metre treated.', measures: 'Plant electrical energy per m³ treated.', formula: 'Plant kWh ÷ m³ treated (rolling 24 h).', source: 'Plant energy and flow meters.', bd: bg,
      adv: { why: ['Aeration is the largest energy consumer.', 'Blowers over-deliver at low load.'], impact: 'Each +0.01 kWh/m³ costs about AED 700/day at this plant.', conf: 79, steps: [ST('Trim DO setpoint in low-load windows', 'Process engineer', 3)], cat: 'Energy' }, go: { label: 'Open setpoint advisories', page: 'stp' } }),
    k4,
  ];
}

export const ALL_KPIS = (plant: string) => [...KPI_CFG, ...stpCfgs(plant)];
export const kpiCfgById = (id: string, plant = 'warsan') => ALL_KPIS(plant).find(k => k.id === id);

/** Every role sees the network KPIs. Kept as one hook point for role-specific KPI views. */
export const scopeCfg = (c: KpiCfg, _role?: Level): KpiCfg => c;
function twinOf(id: string, t: TwinResult): number {
  switch (id) {
    case 'twin.risk': return t.atRisk.length;
    case 'twin.block': return t.blockHigh;
    case 'twin.ready': return t.ready;
    default: return t.spare;
  }
}

/* ---------- status & thresholds ---------- */
export function statusOf(c: KpiCfg, v: number): KStatus {
  if (c.dir === 'up') return v >= c.normal ? 'normal' : v >= c.critical ? 'warning' : 'critical';
  return v <= c.normal ? 'normal' : v <= c.critical ? 'warning' : 'critical';
}
const nf = (c: KpiCfg, v: number) => fmtDec(v, c.dec).replace(/\.0+$/, c.dec ? '' : '$0').replace(/(\.\d*?)0+$/, '$1').replace(/\.$/, '');
const numFmt = (c: KpiCfg, v: number) => (c.dec === 0 ? fmtInt(v) : fmtDec(v, c.dec));
const thFmt = (c: KpiCfg, v: number) => (Number.isInteger(v) || c.dec === 0 ? fmtInt(v) : fmtDec(v, c.dec).replace(/0+$/, '').replace(/\.$/, ''));
export function thresholdText(c: KpiCfg): string {
  const u = c.tu ?? '';
  if (c.int && c.dir === 'down') return `Normal ≤ ${thFmt(c, c.normal)}${u} · Warning ${thFmt(c, c.normal + 1)}–${thFmt(c, c.critical)}${u} · Critical > ${thFmt(c, c.critical)}${u}`;
  if (c.int && c.dir === 'up') return `Normal ≥ ${thFmt(c, c.normal)}${u} · Warning ${thFmt(c, c.critical)}–${thFmt(c, c.normal - 1)}${u} · Critical < ${thFmt(c, c.critical)}${u}`;
  if (c.dir === 'up') return `Normal ≥ ${thFmt(c, c.normal)}${u} · Warning ${thFmt(c, c.critical)}–${thFmt(c, c.normal)}${u} · Critical < ${thFmt(c, c.critical)}${u}`;
  return `Normal ≤ ${thFmt(c, c.normal)}${u} · Warning ${thFmt(c, c.normal)}–${thFmt(c, c.critical)}${u} · Critical > ${thFmt(c, c.critical)}${u}`;
}
void nf;

/* ---------- live values ---------- */
export interface KpiLive { cfg: KpiCfg; value: number; status: KStatus; main: string; unit: string; desc: string; prev: number; deltaPct: number; good: boolean | null; abs?: boolean; cap: string }
const wob = (id: string, tick: number) => { const p = hash(id) % 628 / 100; return Math.sin(tick * 0.9 + p) * 0.6 + Math.sin(tick * 0.37 + p * 2) * 0.4; };

const zones = (ctx: KCtx) => ctx.zones ?? tseModel(ctx.tick);
export function liveValue(c: KpiCfg, ctx: KCtx): number {
  const t = ctx.twin;
  let v: number;
  switch (c.id) {
    case 'twin.risk': case 'twin.block': case 'twin.ready': case 'twin.spare': v = t ? twinOf(c.id, t) : c.base; break;
    case 'gov.pending': v = ctx.pend ? ctx.pend.reduce((a, b) => a + b, 0) : c.base; break;
    case 'gov.closed': v = Math.round(c.base + (ctx.verified ?? 0)); break;
    case 'hub.treated': v = (liveValue(KPI_CFG[1], ctx) * 24) / DESIGN_TOTAL * 100; break;
    case 'tse.press': v = 2 + effect(c.id, ctx); break;
    case 'tse.cover': v = Math.min(...zones(ctx).map(z => z.cover)); break;
    case 'hub.tse48': v = coverOf(zones(ctx)); break;
    case 'tse.loss': v = networkLoss(ctx.tick) + effect(c.id, ctx); break;
    case 'tse.eff': v = (1 - (networkLoss(ctx.tick) + effect('tse.loss', ctx)) / 8400) * 100; break;
    case 'hub.pumpavail': v = (SPS.reduce((a, s) => a + availOf(s), 0) / SPS.length) * 0 + c.base + wob(c.id, ctx.tick) * c.vol + effect(c.id, ctx); break;
    default: v = c.base + wob(c.id, ctx.tick) * c.vol + effect(c.id, ctx);
  }
  if (c.int) v = Math.round(v);
  if (c.min !== undefined) v = Math.max(c.min, v);
  if (c.max !== undefined) v = Math.min(c.max, v);
  return v;
}

export function resolveKpi(c: KpiCfg, ctx: KCtx): KpiLive {
  const v = liveValue(c, ctx);
  const tb = c.id.startsWith('twin.') ? ctx.twinBase : undefined;
  const bv = tb ? twinOf(c.id, tb) : undefined;
  const prev = bv !== undefined ? bv : c.base / (1 + c.delta);
  const abs = bv !== undefined && (c.int ?? false);
  const deltaPct = abs ? v - prev : prev === 0 ? 0 : ((v - prev) / Math.abs(prev)) * 100;
  const good = Math.abs(deltaPct) < (abs ? 0.5 : 0.3) ? null : (c.dir === 'up') === deltaPct > 0;
  const cap = bv !== undefined ? 'vs dry weather' : c.cap;
  let main = numFmt(c, v), unit = c.unit, desc = c.desc;
  const hrs = dubaiHours();
  switch (c.id) {
    case 'hub.treated': { const inflow = liveValue(KPI_CFG[1], ctx); main = fmtInt(inflow * hrs); unit = 'm³'; desc = `${fmtDec(v, 1)}% of design capacity (${fmtInt(DESIGN_TOTAL)} m³/d), pro-rated to ${String(Math.floor(hrs)).padStart(2, '0')}:${String(Math.floor((hrs % 1) * 60)).padStart(2, '0')}`; break; }
    case 'hub.inflow': desc = 'Jebel Ali + Warsan + Al Awir inlet flow'; break;
    case 'diag.fail': main = `${v} · ${Math.round(v * 2.7)}`; desc = 'Predicted at ≥ 70% confidence'; break;
    case 'diag.rul': desc = 'Business Bay P2 is the lowest of 18 monitored'; break;
    case 'twin.risk': { const t = ctx.twin; desc = t && t.first ? `First in ${fmtDec(t.firstHours ?? 0, 1)} h · ${t.first.name}` : 'None under this scenario'; break; }
    case 'twin.block': desc = 'Next 72 h · rainfall raises probability'; break;
    case 'twin.ready': main = String(v); desc = 'Full pumping, no outage, risk < 25%'; break;
    case 'tse.press': desc = 'Z5 low (2.4 bar) · Z6 high (6.1 bar)'; break;
    case 'gov.pending': { const p = ctx.pend ?? [0, 0, 0, 0]; desc = `L1 ${p[0]} · L2 ${p[1]} · L3 ${p[2]} · L4 ${p[3]}`; break; }
    case 'exe.overflow': desc = '9 prevented'; break;
    case 'exe.energy': desc = `AED ${fmtDec(v * 0.3, 2)} M at AED 0.30/kWh`; break;
    case 'exe.savings': desc = 'Verified outcomes only'; break;
    case 'tse.loss': desc = 'Supplied − delivered across 6 zones'; break;
    default:
  }
  if (c.id.startsWith('stp.')) { unit = c.unit; }
  return { cfg: c, value: v, status: statusOf(c, v), main, unit, desc, prev, deltaPct, good, abs, cap };
}

/* ---------- series, forecast, crossing ---------- */
export const HIST_N = 28, FC_N = 12; // 6-hour steps: 7 days history, 72 h forecast
export function history(c: KpiCfg, v: number): number[] {
  const r = (i: number) => { const x = Math.sin(hash(c.id) + i * 12.9898) * 43758.5453; return x - Math.floor(x) - 0.5; };
  const out: number[] = [];
  for (let i = 0; i < HIST_N; i++) {
    const start = c.base - c.drift;
    let y = start + (c.drift * i) / (HIST_N - 1) + c.amp * Math.sin((2 * Math.PI * i) / 4 + 1) + r(i) * c.vol * 1.6;
    if (c.int) y = Math.round(y);
    if (c.min !== undefined) y = Math.max(c.min, y);
    if (c.max !== undefined) y = Math.min(c.max, y);
    out.push(y);
  }
  out[HIST_N - 1] = v;
  return out;
}
export const labelsFor = () => {
  const now = Date.now();
  return Array.from({ length: HIST_N + FC_N }, (_, i) => {
    const t = now + (i - (HIST_N - 1)) * 6 * 3600 * 1000;
    return new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Dubai' }).format(new Date(t)).replace(',', '');
  });
};
export interface Crossing { level: 'warning' | 'critical'; hours: number; idx: number }
export function findCrossing(c: KpiCfg, fc: number[], status: KStatus): Crossing | null {
  const bad = (x: number, thr: number) => (c.dir === 'up' ? x < thr : x > thr);
  if (status === 'normal') { const i = fc.findIndex(x => bad(x, c.normal)); if (i >= 0) return { level: 'warning', hours: (i + 1) * 6, idx: i }; }
  if (status !== 'critical') { const i = fc.findIndex(x => bad(x, c.critical)); if (i >= 0) return { level: 'critical', hours: (i + 1) * 6, idx: i }; }
  return null;
}
export function seriesFor(c: KpiCfg, v: number) {
  const h = history(c, v);
  const bounds: [number, number] | undefined = c.min !== undefined || c.max !== undefined ? [c.min ?? -Infinity, c.max ?? Infinity] : undefined;
  const f = forecast(h, FC_N, 4, bounds, !!c.int);
  const prevRaw = h.map((y, i) => { const x = Math.sin(hash(c.id + 'p') + i * 7.7) * 9301.3; return y - c.drift * 0.35 + (x - Math.floor(x) - 0.5) * c.vol; });
  return { hist: h, ...f, prevSeries: prevRaw };
}

/* ---------- breakdown rows ---------- */
export function breakdownRows(c: KpiCfg, dimIdx: number, v: number, fcEnd: number, tick: number, twin?: TwinResult, zones?: ZoneModel[]) {
  const d = c.bd[dimIdx]; if (!d) return [];
  const ratio = v ? fcEnd / v : 1;
  let rows = d.labels.map((label, i) => {
    const r = Math.sin(hash(c.id + label) + tick * 0.05 + i) * 43758.5453; const jit = r - Math.floor(r) - 0.5;
    let val = d.sum ? 0 : v * (1 + jit * d.spread);
    if (d.sum) val = (v * (1 + jit * 0.6) * (d.labels.length - i * 0.35)) ;
    if (twin && c.id.startsWith('twin.') && d.key === 'station') {
      const row = twin.rows[i]; if (row) val = c.id === 'twin.spare' ? Math.max(0, ((row.cap - row.dry - row.rainIn) / (row.cap || 1)) * 100) : c.id === 'twin.ready' ? (row.ready ? 100 : 0) : row.risk;
    }
    if (zones && (c.id === 'tse.cover' || c.id === 'hub.tse48') && d.key === 'zone' && zones[i]) val = zones[i].cover;
    return { label, value: val, forecast: 0 };
  });
  if (d.sum) { const tot = rows.reduce((a, r) => a + r.value, 0) || 1; rows = rows.map(r => ({ ...r, value: (r.value / tot) * v })); }
  rows = rows.map(r => ({ ...r, value: c.int ? Math.round(r.value) : r.value, forecast: c.int ? Math.round(r.value * ratio) : r.value * ratio }));
  if (c.max !== undefined && !d.sum) rows = rows.map(r => ({ ...r, value: Math.min(c.max!, r.value), forecast: Math.min(c.max!, r.forecast) }));
  return rows.sort((a, b) => b.value - a.value).slice(0, 8);
}

export const clampN = clamp;
