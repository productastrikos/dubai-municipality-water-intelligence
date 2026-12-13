import { useEffect, useMemo, useRef } from 'react';
import { ArrowRight, Download, RefreshCw, Sparkles, X } from 'lucide-react';
import { Illustration, MediaSlot } from './Illustrations';
import { BarBox, LineBox, TrendChart } from './charts';
import { MapPanel, type ZoneTag } from './MapPanel';
import { ActionBar, Bar, Chip, Countdown, LevelChip, Panel, RoutedLine, SevChip, Stepper, STAGES } from './ui';
import { useStore, type UcId } from '../store';
import { AiReasoning } from './AiReasoning';
import { RECORD_TOTAL, aiMeta } from '../lib/aimeta';
import { advVisible } from '../lib/scope';
import { ASSETS, IPS, PRESSURE_BAND, ZONES, fmtDT, fmtDec, fmtInt } from '../data/sim';
import { roleOf, type Advisory } from '../data/types';
import { useMapOverrides, useTse, useTwin } from '../lib/hooks';
import { OUT_MAX, OUT_MIN, PLAN_RULES, TOPUP_CAP, WIN_TXT, ZONE_PRIORITY, zoneStatus, type ZoneModel } from '../lib/tse';
import { UCS, detailOf, maintWindow, pressureGrid, priorityOf, pumpPeers, schedule, stpRisk, ucById, weatherWeek, type UcDetail } from '../lib/usecases';
import type { DocSpec } from '../lib/doc';

const hourLabels48 = () => Array.from({ length: 48 }, (_, i) => `${new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Dubai' }).format(new Date(Date.now() + i * 3600000))}:00`);
const priTone = (p: string) => (p === 'Critical' ? 'danger' : p === 'High' ? 'warning' : p === 'Clear' ? 'success' : 'info') as 'danger' | 'warning' | 'success' | 'info';
const stageName = (a?: Advisory) => (!a ? '—' : a.status === 'rejected' ? 'Rejected' : a.status === 'cleared' ? 'No shortfall' : STAGES[a.stage]);

/** One hook that gives every use case its advisory (from the shared store) and its model-driven detail. */
export function useUc(id: UcId) {
  const def = ucById(id); const adv = useStore(s => s.advisories.find(a => a.id === def.advId));
  const twin = useTwin(); const tse = useTse();
  const detail: UcDetail = useMemo(() => detailOf(id, twin.current, tse), [id, twin.current, tse]);
  return { def, adv, detail, tse, twin };
}

/* ---------- Hub strip ---------- */
function UcCard({ id }: { id: UcId }) {
  const { def, adv, detail } = useUc(id); const openUc = useStore(s => s.openUc); const pri = priorityOf(adv);
  return (
    <button className="uc-card" onClick={() => openUc(id)} aria-label={`${def.title}, ${pri} priority. ${detail.headline}`}>
      <div className="uc-card-thumb"><Illustration id={id} small /></div>
      <div className="uc-card-body">
        <span className="uc-card-n">USE CASE {def.n}</span>
        <span className="uc-card-title">{def.title}</span>
        <div className="uc-card-meta"><Chip tone="neutral">{def.domain}</Chip>{adv && adv.status !== 'cleared' ? <SevChip sev={adv.sev} /> : <Chip tone={priTone(pri)}>{pri}</Chip>}{adv && <Chip tone="ai">{stageName(adv)}</Chip>}</div>
        <span className="uc-card-head">{detail.headline}</span>
        {adv && adv.status !== 'cleared' && <span className="uc-card-conf">{adv.conf}% confidence · {adv.steps.length} steps · needs {`L${adv.level}`}</span>}
      </div>
    </button>
  );
}
export function UseCaseStrip() {
  const role = useStore(s => s.role); const advisories = useStore(s => s.advisories);
  const list = UCS.filter(u => { const a = advisories.find(x => x.id === u.advId); return !a || advVisible(role, a); });
  return (
    <Panel flush title="AI Advisory Centre" eyebrow={`${list.length === UCS.length ? 'Six AI use cases' : `${list.length} of ${UCS.length} AI use cases in your scope`} · open one for the full analysis`} actions={<><Chip tone="ai" title="Predictions confirmed by verified SCADA outcomes"><Sparkles size={10} /> Verified precision {Math.round((RECORD_TOTAL.ok / RECORD_TOTAL.n) * 100)}% · {RECORD_TOTAL.ok} of {RECORD_TOTAL.n}</Chip><Chip tone="ai">Advisory only</Chip></>}>
      {list.length ? <div className="uc-strip" role="list">{list.map(u => <div role="listitem" key={u.id} style={{ display: 'contents' }}><UcCard id={u.id} /></div>)}</div> : <div className="app-empty" style={{ padding: 18 }}>None of the AI use cases relate to your cluster right now.</div>}
    </Panel>
  );
}

/* ---------- section wrapper ---------- */
const Sec = ({ n, title, children, right }: { n: number; title: string; children: React.ReactNode; right?: React.ReactNode }) => (
  <section className="uc-sec" aria-label={title}><div className="uc-sec-head"><span className="uc-num">{n}</span><h3 className="uc-sec-title">{title}</h3><span style={{ flex: 1 }} />{right}</div>{children}</section>
);
const toneCol = (t?: string) => (t ? `var(--app-${t})` : undefined);

/* ---------- use-case specific blocks ---------- */
export function BalanceControl({ tse }: { tse: ReturnType<typeof useTse> }) {
  const out = useStore(s => s.stpOutput); const set = useStore(s => s.setStpOutput); const balAt = useStore(s => s.balAt); const recalc = useStore(s => s.recalcBalance);
  return (
    <div className="kpi-well" style={{ gap: 8 }}>
      <div className="uc-slider-row">
        <div style={{ flex: 1 }}><label htmlFor="stp-out" className="kpi-sec-title" style={{ margin: 0 }}>STP TSE output (forecast, % of nominal)</label>
          <input id="stp-out" className="uc-slider" type="range" min={OUT_MIN} max={OUT_MAX} step={1} value={out} onChange={e => set(Number(e.target.value))} aria-valuetext={`${out} percent of nominal`} /></div>
        <div className="uc-slider-val">{out}%</div>
      </div>
      <div className="kpi-note" style={{ margin: 0 }}>Moving the slider recalculates zone supply, the shortfall flags, both irrigation KPIs, Attention required and the map. Recalculated every 30 minutes (next in <Countdown until={balAt + 30 * 60000} />). <button className="link-btn" onClick={() => recalc('Manual recalculation')}><RefreshCw size={10} style={{ verticalAlign: -1 }} /> Recalculate now</button></div>
      <ZoneTable tse={tse} />
    </div>
  );
}
const covTone = (c: number) => (c >= 95 ? 'success' : c >= 85 ? 'warning' : 'danger') as 'success' | 'warning' | 'danger';
export function ZoneTable({ tse }: { tse: ReturnType<typeof useTse> }) {
  return (
    <div className="table-wrap"><table className="app-table compact"><thead><tr><th>Zone</th><th className="numeric">Demand 48 h (m³)</th><th className="numeric">Supply 48 h (m³)</th><th>Coverage</th><th className="numeric">After plan</th><th className="numeric">Reservoir</th></tr></thead>
      <tbody>{tse.before.map((z, i) => { const af = tse.after[i]; const live = tse.applied ? af : z; return (
        <tr key={z.id} className={live.cover < 85 ? 'row-urgent' : live.cover < 95 ? 'row-warn' : ''}><td><b>{z.id}</b> · {z.name}</td><td className="numeric">{fmtInt(z.demandTot)}</td><td className="numeric">{fmtInt(live.supplyTot)}</td>
          <td style={{ minWidth: 120 }}><div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><span style={{ flex: 1 }}><Bar value={live.cover} tone={covTone(live.cover)} /></span><Chip tone={covTone(live.cover)}>{fmtDec(live.cover, 0)}%</Chip></div></td>
          <td className="numeric">{fmtDec(af.cover, 0)}%</td><td className="numeric">{z.res}%</td></tr>); })}</tbody></table></div>
  );
}
function Transfers({ tse }: { tse: ReturnType<typeof useTse> }) {
  const { plan } = tse;
  return (
    <>
      <div className="table-wrap"><table className="app-table compact"><thead><tr><th>Action</th><th>What</th><th className="numeric">Volume (m³)</th><th className="numeric">Worst zone</th><th className="numeric">Network</th></tr></thead>
        <tbody>
          <tr><td><b>a</b> · Reallocate between zones</td><td>{plan.transfers.length ? plan.transfers.map(t => `${t.from} → ${t.to} ${fmtInt(t.m3)} m³ (${fmtInt(t.rate)} m³/h)`).join(', ') : 'No donor zone has surplus within the limits'}</td><td className="numeric">{fmtInt(plan.actions[0].m3)}</td><td className="numeric">{signed(plan.actions[0].dWorst)}</td><td className="numeric">{signed(plan.actions[0].dNetwork)}</td></tr>
          <tr><td><b>b</b> · Shift non-critical windows</td><td>{plan.shifts.length ? plan.shifts.map(x => `${x.zone} ${fmtInt(x.m3)} m³`).join(', ') : 'Nothing to shift'} · ADV-3007 schedule change</td><td className="numeric">{fmtInt(plan.actions[1].m3)}</td><td className="numeric">{signed(plan.actions[1].dWorst)}</td><td className="numeric">{signed(plan.actions[1].dNetwork)}</td></tr>
          <tr><td><b>c</b> · Limited potable top-up</td><td>{plan.topups.length ? plan.topups.map(x => `${x.zone} ${fmtInt(x.m3)} m³`).join(', ') : 'Not needed'} · cap {fmtInt(TOPUP_CAP)} m³, priority {ZONE_PRIORITY.slice(0, 3).join(' › ')}</td><td className="numeric">{fmtInt(plan.actions[2].m3)}</td><td className="numeric">{signed(plan.actions[2].dWorst)}</td><td className="numeric">{signed(plan.actions[2].dNetwork)}</td></tr>
        </tbody></table></div>
      <div className="kpi-note" style={{ margin: 0 }}>Reallocation limits: hydraulic ≤ {PLAN_RULES.hydraulic} m³/h per link · storage: donors keep at least {PLAN_RULES.storage}% reservoir · quality: {PLAN_RULES.quality} · allocation: donors release at most {PLAN_RULES.allocation}% of their surplus. Points are the extra gain after the action above it. Volumes are generated from the zone model; potable cost uses the AED 7/m³ potable rate.</div>
    </>
  );
}
const signed = (v: number) => `${v >= 0 ? '+' : ''}${v.toFixed(1)} pts`;
function Process() {
  const box = (x: number, w: number, t: string, hl?: boolean) => (<g key={t}><rect x={x} y="40" width={w} height="46" rx="8" fill={hl ? 'var(--app-accent-soft, var(--app-surface-raised))' : 'var(--app-surface-raised)'} stroke={hl ? 'var(--app-accent)' : 'var(--app-border-strong)'} strokeWidth={hl ? 2 : 1} /><text x={x + w / 2} y="68" textAnchor="middle" fontSize="10.5" fontWeight="700" fill="var(--app-text)">{t}</text></g>);
  return (
    <svg className="il" viewBox="0 0 600 130" role="img" aria-label="Process: inlet, primary, aeration, clarifier, tertiary, disinfection, TSE" style={{ height: 130 }}>
      {box(6, 70, 'Inlet works')}{box(96, 70, 'Primary')}{box(186, 110, 'Aeration · B2', true)}{box(316, 78, 'Clarifier')}{box(414, 78, 'Tertiary')}{box(512, 84, 'To TSE')}
      <path className="il-dash" style={{ ['--d' as string]: '6s' }} d="M76 63 H96 M166 63 H186 M296 63 H316 M394 63 H414 M492 63 H512" stroke="var(--app-info)" strokeWidth="2" fill="none" />
      <text x="241" y="26" textAnchor="middle" fontSize="10" fontWeight="700" fill="var(--app-warning)">DO 3.1 mg/L · target 1.9</text>
      <text x="241" y="108" textAnchor="middle" fontSize="9.5" fill="var(--app-text-faint)">lower in steps, hold 2 h per step</text>
      <text x="552" y="108" textAnchor="middle" fontSize="9.5" fill="var(--app-text-faint)">NH₄-N 2.1 (limit 5)</text>
    </svg>
  );
}
function Heat() {
  const tick = useStore(s => s.tick); const g = useMemo(() => pressureGrid(tick), [tick]);
  const col = (v: number) => (v < 3.0 || v > 6.0 ? 'var(--app-danger-bar)' : v < PRESSURE_BAND[0] || v > PRESSURE_BAND[1] ? 'var(--app-warning-bar)' : 'var(--app-success-bar)');
  return (
    <div role="img" aria-label="Pressure heatmap by zone for the last 24 hours" className="heat">
      <span />{Array.from({ length: 24 }, (_, i) => <span key={i} className="hx">{i % 4 === 0 ? String(i).padStart(2, '0') : ''}</span>)}
      {g.map(r => (<div key={r.zone} style={{ display: 'contents' }}><span className="hl">{r.zone}</span>{r.vals.map((v, i) => <span key={i} className="hc" style={{ background: col(v) }} title={`${r.zone} · ${String(i).padStart(2, '0')}:00 · ${fmtDec(v, 1)} bar`} />)}</div>))}
      <span /><span style={{ gridColumn: '2 / 26', fontSize: 10, color: 'var(--app-text-faint)', paddingTop: 4 }}>Hour of day (last 24 h) · green inside {PRESSURE_BAND[0]}–{PRESSURE_BAND[1]} bar, amber outside, red below 3.0 or above 6.0</span>
    </div>
  );
}

/* ---------- download ---------- */
function toDoc(def: ReturnType<typeof ucById>, a: Advisory | undefined, d: UcDetail): DocSpec {
  return {
    product: 'Water Infrastructure Intelligence', title: def.title, slug: `dubai-municipality_use-case-${def.id}`, subtitle: d.headline,
    filters: [{ k: 'Domain', v: def.domain }, { k: 'Priority', v: priorityOf(a) }, { k: 'Advisory', v: a?.id ?? '—' }],
    sections: [
      { type: 'kv', title: '1. Operational observation', rows: d.obs.rows.map(([k, v]) => [k, v] as [string, string]) },
      { type: 'text', title: 'Observation', text: d.obs.text },
      { type: 'table', title: '3. Root-cause analysis (ranked)', cols: ['Rank', 'Factor', 'Weight %', 'Note'], rows: d.factors.map((f, i) => [i + 1, f.name, f.pct, f.note]) },
      { type: 'kv', title: '4. Impact assessment', rows: d.impactStats },
      { type: 'table', title: '5. Recommended intervention', cols: ['Step', 'Action', 'Owner', 'Minimum approval'], rows: (a?.steps ?? []).map((s, i) => [i + 1, s.text, s.owner, roleOf(s.level).short]) },
      { type: 'kv', title: '6. Expected benefit', rows: d.benefit },
      { type: 'text', title: '7. Approval and verification', text: `Lifecycle: ${stageName(a)}. ${d.verify} The platform is advisory only; crews and operators make changes in SCADA.` },
    ],
  };
}

/* ---------- the shared seven-section detail view ---------- */
export function UseCaseDrawer() {
  const id = useStore(s => s.ucOpen); const close = useStore(s => s.closeUc);
  const ref = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!id) return; ref.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !useStore.getState().studio && !document.querySelector('.app-modal-backdrop')) close(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [id, close]);
  if (!id) return null;
  return <UcBody id={id} close={close} titleRef={ref} />;
}

function UcBody({ id, close, titleRef }: { id: UcId; close: () => void; titleRef: React.RefObject<HTMLHeadingElement> }) {
  const { def, adv, detail: d, tse, twin } = useUc(id); const openStudio = useStore(s => s.openStudio); const audit = useStore(s => s.audit); const openAdv = useStore(s => s.openAdv);
  const map = useMapOverrides(); const labels48 = useMemo(hourLabels48, []);
  const wx = useMemo(weatherWeek, []); const sch = useMemo(schedule, []);
  const pri = priorityOf(adv); const log = audit.filter(e => e.advId === def.advId);
  const meta = useMemo(() => aiMeta(id, adv, d, tse), [id, adv, d, tse]);
  const liveZones = tse.model;
  const zoneStatusMap = useMemo(() => Object.fromEntries(IPS.map(i => [i.id, zoneStatus(liveZones.find(z => z.id === i.zone)!.cover)])), [liveZones]);
  const shortIps = useMemo(() => IPS.filter(i => liveZones.find(z => z.id === i.zone)!.cover < 95).map(i => i.id), [liveZones]);
  const zoneTags: ZoneTag[] = useMemo(() => liveZones.map(z => { const ips = IPS.filter(i => i.zone === z.id); return { id: z.id, name: z.name, lon: ips.reduce((a, i) => a + i.lon, 0) / ips.length, lat: ips.reduce((a, i) => a + i.lat, 0) / ips.length, cover: z.cover, status: zoneStatus(z.cover), below: z.id === 'Z1' }; }), [liveZones]);
  const t = d.trend;
  const net = useMemo(() => ({ demand: labels48.map((_, i) => tse.before.reduce((a, z) => a + z.demand[i], 0)), before: labels48.map((_, i) => tse.before.reduce((a, z) => a + z.supply[i], 0)), after: labels48.map((_, i) => tse.after.reduce((a, z) => a + z.supply[i], 0)) }), [tse, labels48]);

  return (
    <>
      <div className="app-drawer-catcher" onMouseDown={close} />
      <aside className="app-drawer uc-drawer" role="dialog" aria-modal="true" aria-labelledby="uc-title" tabIndex={-1}>
        <div className="app-drawer-head">
          <span className="kpi-icon is-ai"><Sparkles size={16} /></span>
          <div className="app-drawer-titles"><h2 className="app-drawer-title" id="uc-title" tabIndex={-1} ref={titleRef}>{def.n}. {def.title}</h2><div className="app-drawer-sub">{def.domain} · AI use case</div></div>
          <button className="app-control-btn btn-sm" onClick={() => openStudio(toDoc(def, adv, d))}><Download size={13} /> Download</button>
          <button className="icon-btn sm" aria-label="Close" onClick={close}><X size={15} /></button>
        </div>
        <div className="app-drawer-body">
          <div className="uc-hero">
            <MediaSlot id={id} />
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, justifyContent: 'center' }}>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>{adv && adv.status !== 'cleared' ? <SevChip sev={adv.sev} /> : <Chip tone={priTone(pri)}>{pri}</Chip>}{adv && <Chip tone="neutral"><span className="mono">{adv.id}</span></Chip>}{adv && <Chip tone="ai">{stageName(adv)}</Chip>}</div>
              <div style={{ fontFamily: 'Lexend Deca', fontWeight: 700, fontSize: 20, lineHeight: 1.25 }}>{d.headline}</div>
              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--app-text-muted)', lineHeight: 1.5 }}>{def.blurb}</p>
              {adv && <><div className="kpi-note" style={{ margin: 0 }}>SCADA alarm: <span className="mono">{adv.scada}</span></div><div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><b className="astk-numeric" style={{ fontFamily: 'Lexend Deca' }}>{adv.conf}%</b><span style={{ fontSize: 11, color: 'var(--app-text-muted)' }}>confidence</span><span style={{ flex: 1 }}><Bar value={adv.conf} tone="accent" /></span></div>
                <button className="link-btn" style={{ alignSelf: 'flex-start' }} onClick={() => openAdv(adv.id)}>Open the standard advisory view <ArrowRight size={11} style={{ verticalAlign: -1 }} /></button></>}
            </div>
          </div>

          <AiReasoning key={id} meta={meta} adv={adv} />

          {/* 1 */}
          <Sec n={1} title="Operational observation">
            <p style={{ margin: 0, fontSize: 12.5, color: 'var(--app-text-muted)', lineHeight: 1.5 }}>{d.obs.text}</p>
            {id === 'balance' && <BalanceControl tse={tse} />}
            <dl className="uc-rows">{d.obs.rows.map(([k, v, tone]) => (<div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd style={{ color: toneCol(tone) }}>{v}</dd></div>))}</dl>
            {id === 'stp' && <Process />}
            {id === 'tse-anomaly' && <><div className="sub-h" style={{ marginTop: 0 }}>Pressure by zone, last 24 h</div><Heat /></>}
            {id === 'irrigation' && <div className="table-wrap"><table className="app-table compact"><thead><tr><th>Day</th><th className="numeric">Temp °C</th><th className="numeric">RH %</th><th className="numeric">Wind m/s</th><th className="numeric">Solar MJ/m²</th><th className="numeric">ET₀ mm/day</th></tr></thead><tbody>{wx.map(w => <tr key={w.day}><td>{w.day}</td><td className="numeric">{w.T}</td><td className="numeric">{w.RH}</td><td className="numeric">{fmtDec(w.u2, 1)}</td><td className="numeric">{w.Rs}</td><td className="numeric"><b>{fmtDec(w.et0, 1)}</b></td></tr>)}</tbody></table></div>}
          </Sec>

          {/* 2 */}
          <Sec n={2} title="Prediction and forecast">
            <div className="sub-h" style={{ marginTop: 0 }}>{d.trendTitle}</div>
            {t && <TrendChart labels={t.labels} hist={t.hist} fc={t.fc} lo={t.lo} hi={t.hi} fmt={v => fmtDec(v, t.dec)} normal={t.normal} critical={t.critical} dir={t.dir} showFc showPrev={false} crossing={t.crossing} label={`${t.label} history and forecast (${t.unit})`} />}
            {t && <div className="kpi-note" style={{ margin: 0 }}>{t.label}, {t.unit}. Solid = history, dashed = forecast with 95% band; amber and red lines are the warning and critical limits.{t.crossing ? ` Crosses ${t.crossing.level} in about ${t.crossing.hours >= 48 ? `${fmtDec(t.crossing.hours / 24, 0)} days` : `${t.crossing.hours} h`}.` : ' No limit is crossed in the forecast window.'}</div>}
            {id === 'balance' && (<div className="uc-grid2">
              <div><div className="sub-h" style={{ marginTop: 0 }}>Network supply vs demand, next 48 h (m³/h)</div><LineBox labels={labels48} interval={5} height={210} fmt={v => fmtInt(v)} ariaLabel="Network supply and demand for the next 48 hours" series={[{ name: 'Demand', values: net.demand, color: 'var(--app-warning)' }, { name: 'Supply', values: net.before }, { name: 'Supply after plan', values: net.after, color: 'var(--app-success)', dashed: true }]} /></div>
              <div><div className="sub-h" style={{ marginTop: 0 }}>Coverage by zone, % of demand</div><BarBox horizontal height={210} domainMax={110} name1="Now" name2="After plan" data={tse.before.map((z, i) => ({ name: z.id, value: Math.round(z.cover), value2: Math.round(tse.after[i].cover), tone: z.cover >= 95 ? 'ok' as const : z.cover >= 85 ? 'warn' as const : 'bad' as const }))} refLine={{ y: 95, label: '95%', tone: 'warn' }} fmt={v => `${Math.round(v)}%`} ariaLabel="Coverage by zone now and after the plan" /></div></div>)}
            {id === 'irrigation' && (<div className="uc-grid2">
              <div><div className="sub-h" style={{ marginTop: 0 }}>ET₀, next 7 days (mm/day)</div><LineBox labels={wx.map(w => w.day)} interval={0} height={200} fmt={v => fmtDec(v, 1)} ariaLabel="Reference evapotranspiration forecast" series={[{ name: 'ET₀', values: wx.map(w => Number(w.et0.toFixed(2))) }]} /></div>
              <div><div className="sub-h" style={{ marginTop: 0 }}>Fixed schedule vs AI demand (m³/day)</div><LineBox labels={wx.map(w => w.day)} interval={0} height={200} fmt={v => fmtInt(v)} ariaLabel="Fixed schedule volume against weather-based AI demand" series={[{ name: 'Fixed schedule', values: wx.map(w => w.fixed), color: 'var(--app-warning)' }, { name: 'AI demand', values: wx.map(w => w.ai) }]} /></div></div>)}
            {id === 'stp' && <div><div className="sub-h" style={{ marginTop: 0 }}>Compliance risk, next 24 h (probability NH₄-N above 5 mg/L, %)</div><BarBox height={170} domainMax={10} data={stpRisk()} fmt={v => `${Math.round(v)}%`} ariaLabel="Compliance risk by four-hour block" name1="Risk" /></div>}
            {id === 'pump' && <div className="uc-grid2"><div><div className="sub-h" style={{ marginTop: 0 }}>Efficiency loss vs own baseline, Al Quoz pumps (%)</div><BarBox horizontal height={170} domainMax={12} data={pumpPeers().map(p => ({ ...p, tone: p.value > 5 ? 'bad' as const : 'ok' as const }))} fmt={v => `${fmtDec(v, 1)}%`} ariaLabel="Efficiency loss against baseline by pump" /></div>
              <div><div className="sub-h" style={{ marginTop: 0 }}>Maintenance window</div><p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5 }}>{maintWindow()}.</p></div></div>}
            {id === 'blockage' && <div><div className="sub-h" style={{ marginTop: 0 }}>Segment risk, next 72 h</div><ul className="list-plain">{twin.current.segments.slice(0, 6).map(s => (<li key={s.id} style={{ display: 'grid', gridTemplateColumns: '84px 1fr 120px 44px', gap: 8, alignItems: 'center', fontSize: 12, padding: '4px 0' }}><b className="mono">{s.id}</b><span>{s.name}</span><Bar value={s.prob} tone={s.prob >= 70 ? 'danger' : s.prob >= 50 ? 'warning' : 'success'} /><b className="astk-numeric">{s.prob}%</b></li>))}</ul></div>}
          </Sec>

          {/* 3 */}
          <Sec n={3} title="Root-cause analysis (multi-variable, ranked)">
            <div className="uc-factor">{d.factors.map((f, i) => (<div key={f.name} style={{ display: 'contents' }}><span className="rk">{i + 1}</span><span><b>{f.name}</b><Bar value={f.pct * 2} tone={i === 0 ? 'accent' : 'info'} /></span><b className="astk-numeric" style={{ textAlign: 'right' }}>{f.pct}%</b><span className="nt">{f.note}</span></div>))}</div>
            {id === 'tse-anomaly' && <div className="kpi-note" style={{ margin: 0 }}>Normal pump discharge with falling downstream pressure and reduced flow ranks a distribution-side restriction above pump failure. Suspect valve: <b>CH-08</b>.</div>}
          </Sec>

          {/* 4 */}
          <Sec n={4} title="Impact assessment">
            <div className="uc-grid2"><dl className="uc-rows" style={{ alignContent: 'start' }}>{d.impactStats.map(([k, v]) => (<div key={k} style={{ display: 'contents' }}><dt>{k}</dt><dd>{v}</dd></div>))}</dl><p style={{ margin: 0, fontSize: 12.5, color: 'var(--app-text-muted)', lineHeight: 1.5 }}>{d.impactText}</p></div>
            <div className="uc-map"><MapPanel page="hub" only={d.impactAssets} compact height={id === 'balance' ? 420 : 320} statusOverride={id === 'balance' ? { ...map.status, ...zoneStatusMap } : map.status} riskOverride={map.risk} bigIds={id === 'balance' ? shortIps : undefined} zoneTags={id === 'balance' ? zoneTags : undefined}
              miniLegend={id === 'balance' ? <><div className="lg-sub" style={{ marginTop: 0 }}>Zone coverage, 48 h</div><div className="lg-row"><i className="lg-dot" style={{ background: 'var(--app-success)' }} /> 95% or more <i className="lg-dot" style={{ background: 'var(--app-warning)', marginLeft: 8 }} /> 85–95% <i className="lg-dot" style={{ background: 'var(--app-danger)', marginLeft: 8 }} /> below 85%</div><div className="lg-row">Larger marker = zone falls short · I = irrigation station · T = plant</div></> : undefined} /></div>
          </Sec>

          {/* 5 */}
          <Sec n={5} title="Recommended intervention" right={adv && <LevelChip level={adv.level} />}>
            {adv && <p style={{ margin: 0, fontSize: 12.5, fontWeight: 700 }}>{adv.solution}</p>}
            {id === 'balance' && <Transfers tse={tse} />}
            {id === 'irrigation' && <div className="table-wrap"><table className="app-table compact"><thead><tr><th>Zone</th><th>Existing window</th><th>Optimised window</th><th className="numeric">Evaporation loss now</th><th className="numeric">After</th></tr></thead><tbody>{sch.map(s => <tr key={s.id}><td><b>{s.id}</b> · {s.name}</td><td>{s.now}</td><td><b>{s.opt}</b></td><td className="numeric">{fmtDec(s.evNow, 0)}%</td><td className="numeric">{fmtDec(s.evOpt, 0)}%</td></tr>)}</tbody></table></div>}
            {id === 'pump' && <div className="kpi-note" style={{ margin: 0 }}>Planned window: {maintWindow()}.</div>}
            {adv && <ol className="kpi-recs">{adv.steps.map(s => <li key={s.text} className="kpi-rec"><div className="kpi-rec-text">{s.text}<div className="kpi-rec-meta"><span>Owner: {s.owner}</span><LevelChip level={s.level} /></div></div></li>)}</ol>}
            {adv && <RoutedLine a={adv} />}
            {adv && adv.sev === 'S1' && adv.stage < 2 && adv.escalateAt && adv.routedTo < 4 && <div className="kpi-note" style={{ margin: 0, color: 'var(--app-danger)' }}>Escalation timer: auto-escalates to {roleOf((adv.routedTo + 1) as 1).name} in <Countdown until={adv.escalateAt} />.</div>}
          </Sec>

          {/* 6 */}
          <Sec n={6} title="Expected benefit">
            <div className="stat-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))' }}>{d.benefit.map(([k, v]) => <div className="stat" key={k}><div className="stat-label">{k}</div><div className="stat-value" style={{ fontSize: v.length > 22 ? 13 : 16, lineHeight: 1.3 }}>{v}</div></div>)}</div>
            {d.benefitTable && <div className="table-wrap"><table className="app-table compact"><thead><tr>{d.benefitTable.cols.map((c, i) => <th key={c} className={i ? 'numeric' : ''}>{c}</th>)}</tr></thead><tbody>{d.benefitTable.rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j} className={j ? 'numeric' : ''}>{c}</td>)}</tr>)}</tbody></table></div>}
            <div className="kpi-note" style={{ margin: 0 }}>{d.benefitNote}</div>
          </Sec>

          {/* 7 */}
          <Sec n={7} title="Approval and verification">
            {adv ? (<>
              <Stepper stage={adv.stage} rejected={adv.status === 'rejected'} />
              {adv.status === 'cleared' ? <div className="kpi-note" style={{ margin: 0 }}>The model currently shows no shortfall, so there is nothing to approve. Lower the STP output slider to see the advisory return.</div> : <ActionBar adv={adv} />}
              <div className="kpi-note" style={{ margin: 0 }}>{d.verify}</div>
              {log.length > 0 && <ul className="timeline" style={{ padding: '4px 0', maxHeight: 180 }}>{log.slice(0, 6).map(e => <li key={e.id}><span className="tl-dot" /><div><div className="tl-text"><b>{e.action}</b> · {e.role}</div><div className="tl-meta">{fmtDT(e.t)} · {e.reason}</div></div></li>)}</ul>}
            </>) : <div className="kpi-note">No advisory for this use case.</div>}
          </Sec>
          <div className="kpi-note">A person decides; approved changes are made by crews and operators in SCADA and verified here.</div>
        </div>
      </aside>
    </>
  );
}

export type { ZoneModel };
void ASSETS; void ZONES; void WIN_TXT;
