import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Check, CheckCircle2, ChevronRight, Download, Info, Sparkles, X } from 'lucide-react';
import { icon } from './icons';
import { Chip, SevChip, Freshness, LevelChip, ActionBar, Stepper, TrendBadge, StatusPill, RoutedLine, useEvery } from './ui';
import { Legend, TrendChart } from './charts';
import { fmtClock, fmtDec, fmtInt } from '../data/sim';
import { roleOf, type Advisory, type Level, type PageId } from '../data/types';
import { useStore } from '../store';
import { useKCtx, useKpi, useKpiList } from '../lib/hooks';
import { FC_N, breakdownRows, findCrossing, labelsFor, seriesFor, thresholdText, type KpiLive } from '../lib/kpis';
import type { DocSpec } from '../lib/doc';

const fmtVal = (l: KpiLive, v: number) => (l.cfg.dec === 0 ? fmtInt(v) : fmtDec(v, l.cfg.dec));

/* ---------- card ---------- */
export function KpiCard({ k }: { k: KpiLive }) {
  const open = useStore(s => s.kpiOpen); const openKpi = useStore(s => s.openKpi); const plant = useStore(s => s.stpPlant);
  const Icon = icon(k.cfg.icon); const isOpen = open?.id === k.cfg.id;
  return (
    <button type="button" className={`kpi-card st-${k.status} ${isOpen ? 'is-open' : ''}`} aria-haspopup="dialog" aria-expanded={isOpen}
      aria-label={`${k.cfg.label}: ${k.main} ${k.unit}, ${k.status}. Open details`} onClick={() => openKpi(k.cfg.id, plant)} data-kpi={k.cfg.id}>
      <div className="kpi-top"><TrendBadge pct={k.deltaPct} good={k.good} cap={k.cap} abs={k.abs} /><StatusPill status={k.status} /></div>
      <div className="kpi-label"><Icon size={13} /><span>{k.cfg.label}</span></div>
      <div className="kpi-value astk-numeric">{k.main}<span className="kpi-unit">{k.unit}</span></div>
      <div className="kpi-desc">{k.desc}</div>
      <div className="kpi-thresh">{thresholdText(k.cfg)}</div>
      <div className="kpi-foot"><span className="kpi-foot-text"><Freshness seed={k.cfg.id} /></span><span className="kpi-more">Details <ChevronRight size={12} /></span></div>
    </button>
  );
}
export function KpiRow({ page, cols = 4 }: { page: PageId; cols?: 4 | 8 }) {
  const list = useKpiList(page);
  return <div className={`kpi-row kpi-${cols}`}>{list.map(k => <KpiCard key={k.cfg.id} k={k} />)}</div>;
}

/* ---------- advisory draft for a KPI ---------- */
export function kpiDraft(l: KpiLive, headline: string): Advisory {
  const c = l.cfg; const level = Math.max(...c.adv.steps.map(s => s.level)) as Level;
  return {
    id: `KPI-${c.id}`, sev: l.status === 'critical' ? 'S1' : l.status === 'warning' ? 'S2' : 'S3', pages: [c.page], sector: 'both', asset: c.label,
    scada: `KPI ${l.status} · ${l.main} ${l.unit}`.trim(), alarmAt: '', diagnosis: c.adv.why.join(' '), prediction: headline, solution: c.adv.steps.map(s => s.text)[0] ?? '', conf: c.adv.conf, evidence: c.adv.why,
    steps: c.adv.steps, impact: c.adv.impact, level, routedTo: Math.max(1, level - 1) as Level, stage: 1, status: 'open', category: c.adv.cat,
    engine: 'Astrikos KPI advisor · rules + forecast', source: 'kpi', kpiId: c.id, created: Date.now(),
  };
}

/* ---------- drawer ---------- */
export function KpiDrawer() {
  const open = useStore(s => s.kpiOpen); const close = useStore(s => s.closeKpi);
  const studioOpen = useStore(s => s.studio); const modalOpen = false;
  const ref = useRef<HTMLElement>(null); const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!open) return;
    const prev = document.activeElement as HTMLElement | null; titleRef.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !useStore.getState().studio && !document.querySelector('.app-modal-backdrop')) close(); };
    window.addEventListener('keydown', k);
    return () => { window.removeEventListener('keydown', k); const card = document.querySelector<HTMLElement>(`[data-kpi="${open.id}"]`); (card ?? prev)?.focus?.(); };
  }, [open?.id, close]); // eslint-disable-line react-hooks/exhaustive-deps
  void studioOpen; void modalOpen;
  if (!open) return null;
  return (<><div className="app-drawer-catcher" onMouseDown={close} /><aside className="app-drawer kpi-drawer" role="dialog" aria-modal="true" aria-labelledby="kpi-drawer-title" tabIndex={-1} ref={ref}><DrawerBody id={open.id} titleRef={titleRef} onClose={close} /></aside></>);
}

function DrawerBody({ id, titleRef, onClose }: { id: string; titleRef: React.RefObject<HTMLHeadingElement>; onClose: () => void }) {
  const l = useKpi(id); const ctx = useKCtx(); const setPage = useStore(s => s.setPage); const openStudio = useStore(s => s.openStudio);
  const advisories = useStore(s => s.advisories);
  const [showFc, setShowFc] = useState(true); const [showPrev, setShowPrev] = useState(true); const [dim, setDim] = useState(0);
  useEvery(1000);
  const data = useMemo(() => (l ? seriesFor(l.cfg, l.value) : null), [l?.cfg.id, l?.value]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!l || !data) return null;
  const c = l.cfg; const Icon = icon(c.icon); const labels = labelsFor();
  const fcEnd = data.fc[FC_N - 1]; const lo = data.lo[FC_N - 1], hi = data.hi[FC_N - 1];
  const bandPct = fcEnd ? ((hi - lo) / 2 / Math.abs(fcEnd)) * 100 : 0;
  const cr = findCrossing(c, data.fc, l.status);
  const crossing = cr ? { ...cr, value: data.fc[cr.idx] } : null;
  const wantsAdvisory = l.status !== 'normal' || !!cr;
  const crossTxt = cr ? ` and is forecast to cross into ${cr.level} in about ${cr.hours} h` : '';
  const headline = `${c.label} is ${l.status === 'normal' ? 'currently normal' : l.status} at ${l.main} ${l.unit}${crossTxt}. Forecast ${fmtVal(l, fcEnd)} ${c.tu?.trim() || c.unit} in 72 h (95% range ${fmtVal(l, lo)}–${fmtVal(l, hi)}).`;
  const draft = () => kpiDraft(l, headline);
  // The two irrigation-coverage KPIs share the balancing advisory, so confidence, severity, steps and status match everywhere.
  const bal = c.id === 'tse.cover' || c.id === 'hub.tse48' ? advisories.find(a => a.id === 'ADV-3040' && a.status !== 'cleared') : undefined;
  const existing: Advisory | undefined = bal ?? advisories.find(a => a.id === `KPI-${c.id}`);
  const advConf = bal?.conf ?? c.adv.conf; const advWhy = bal?.evidence ?? c.adv.why; const advImpact = bal?.impact ?? c.adv.impact; const advSteps = bal?.steps ?? c.adv.steps;
  const rows = c.bd.length ? breakdownRows(c, dim, l.value, fcEnd, ctx.tick, ctx.twin, ctx.zones) : [];
  const maxRow = Math.max(1, ...rows.flatMap(r => [r.value, showFc ? r.forecast : 0]));
  const updated = fmtClock(new Date()).slice(0, 5);
  const dChange = ((l.value - l.prev) / (Math.abs(l.prev) || 1)) * 100;

  const download = () => {
    const spec: DocSpec = {
      product: 'Water Infrastructure Intelligence', title: c.label, slug: `dubai-municipality_${c.id.replace(/\./g, '-')}`, subtitle: `KPI detail · current ${l.main} ${l.unit} · ${l.desc}`,
      filters: [{ k: 'Status', v: l.status.toUpperCase() }, { k: 'History', v: '7 days' }, { k: 'Forecast', v: '72 h' }],
      sections: [
        { type: 'kpis', title: 'Headline', items: [{ v: `${l.main} ${l.unit}`, l: 'Current value', s: l.status.toUpperCase() }, { v: `${fmtVal(l, fcEnd)}`, l: 'Forecast · 72 h', s: `95%: ${fmtVal(l, lo)}–${fmtVal(l, hi)}` }, { v: l.abs ? `${l.deltaPct > 0 ? '+' : ''}${fmtDec(l.deltaPct, 0)}` : `${dChange > 0 ? '+' : ''}${fmtDec(dChange, 1)}%`, l: l.cap }, { v: String(advConf) + '%', l: 'Advisory confidence' }] },
        { type: 'chart', title: 'Trend and forecast', kind: 'line', labels, series: [{ name: 'Actual', values: [...data.hist, ...Array(FC_N).fill(null)] }, { name: 'Forecast', values: [...Array(data.hist.length - 1).fill(null), data.hist[data.hist.length - 1], ...data.fc], style: 'dashed' }] },
        ...(wantsAdvisory ? [{ type: 'ai' as const, title: 'AI advisory', lead: headline, bullets: [...c.adv.why, `Impact if no action: ${c.adv.impact}`, `Confidence ${c.adv.conf}%`, ...c.adv.steps.map((s, i) => `Recommendation ${i + 1}: ${s.text} (${s.owner}; min approval ${roleOf(s.level).short})`)] }] : []),
        { type: 'text', title: 'Definition', text: `${c.measures}\nFormula: ${c.formula}\nSource: ${c.source}. Update interval: ${c.interval}.\nThresholds: ${thresholdText(c)}.` },
        ...(rows.length ? [{ type: 'table' as const, title: `Breakdown by ${c.bd[dim].label}`, cols: [c.bd[dim].label, 'Actual', 'Forecast'], rows: rows.map(r => [r.label, Number(fmtVal(l, r.value).replace(/,/g, '')), Number(fmtVal(l, r.forecast).replace(/,/g, ''))]) }] : []),
        { type: 'table', title: 'Data', cols: ['Period', 'Actual', 'Forecast', '95% low', '95% high'], rows: labels.map((lb, i) => [lb, i < data.hist.length ? +data.hist[i].toFixed(c.dec + 1) : '', i >= data.hist.length ? +data.fc[i - data.hist.length].toFixed(c.dec + 1) : '', i >= data.hist.length ? +data.lo[i - data.hist.length].toFixed(c.dec + 1) : '', i >= data.hist.length ? +data.hi[i - data.hist.length].toFixed(c.dec + 1) : '']) },
      ],
    };
    openStudio(spec);
  };

  return (
    <>
      <div className="app-drawer-head">
        <span className={`kpi-icon ${c.adv.cat === 'Governance' ? 'is-ai' : ''}`}><Icon size={16} className={l.status === 'normal' ? 'tone-success' : l.status === 'warning' ? 'tone-warning' : 'tone-danger'} /></span>
        <div className="app-drawer-titles"><h2 className="app-drawer-title" id="kpi-drawer-title" tabIndex={-1} ref={titleRef}>{c.label}</h2><div className="app-drawer-sub"><span className="status-dot is-live" /> KPI detail · updated {updated}</div></div>
        <button className="app-control-btn btn-sm" onClick={download}><Download size={13} /> Download</button>
        <button className="icon-btn sm" aria-label="Close" onClick={onClose}><X size={15} /></button>
      </div>
      <div className="app-drawer-body">
        {/* header: value, status, trend, thresholds */}
        <div className="kpi-hero">
          <div><div className="kpi-hero-value"><span className="kpi-hero-num">{l.main}</span><span className="kpi-hero-unit">{l.unit}</span></div><div className="kpi-hero-sub">{l.desc}</div></div>
          <div className="kpi-hero-badges"><TrendBadge pct={l.deltaPct} good={l.good} cap={l.cap} abs={l.abs} /><span className={`rag-label rag-${l.status}`}>{l.status}</span></div>
        </div>
        <div className="kpi-note" style={{ margin: '-8px 0 0' }}>{thresholdText(c)}</div>

        {/* description */}
        <ul className="kpi-desc-list">
          <li><b>What it measures · </b>{c.measures}</li>
          <li><b>Formula · </b>{c.formula}</li>
          <li><b>Data source · </b>{c.source}</li>
          <li><b>Update interval · </b>{c.interval}</li>
        </ul>

        {/* trend & prediction */}
        <div className="kpi-well">
          <div className="kpi-well-head"><h4 className="kpi-sec-title">Trend &amp; prediction</h4>
            <Legend items={[{ label: 'Actual', kind: 'dot', color: 'var(--app-series-1)' }, ...(showPrev ? [{ label: 'Previous', kind: 'dotted' as const, color: 'var(--app-chart-ref)' }] : []), ...(showFc ? [{ label: 'Forecast', kind: 'dashed' as const, color: 'var(--app-forecast)' }, { label: '95% range', kind: 'band' as const, color: 'var(--app-forecast-band)' }] : [])]} /></div>
          <div className="kpi-filter-row" style={{ marginBottom: 6 }}>
            <button className={`app-tchip is-ai ${showFc ? 'is-on' : ''}`} aria-pressed={showFc} onClick={() => setShowFc(!showFc)}><span className="app-tchip-box">{showFc && <Check size={9} strokeWidth={3} />}</span>Forecast</button>
            <button className={`app-tchip ${showPrev ? 'is-on' : ''}`} aria-pressed={showPrev} onClick={() => setShowPrev(!showPrev)}><span className="app-tchip-box">{showPrev && <Check size={9} strokeWidth={3} />}</span>Compare previous</button>
          </div>
          <TrendChart labels={labels} hist={data.hist} prevSeries={data.prevSeries} fc={data.fc} lo={data.lo} hi={data.hi} fmt={v => fmtVal(l, v)} normal={c.normal} critical={c.critical} dir={c.dir}
            showFc={showFc} showPrev={showPrev} crossing={crossing} label={`${c.label}, last 7 days and 72 hour forecast. Current ${l.main} ${l.unit}`} />
          <div className="kpi-note">7-day history (solid) and 72 h forecast (dashed) with 95% range. Amber and red lines mark the warning and critical thresholds.{crossing && showFc ? <b style={{ color: crossing.level === 'critical' ? 'var(--app-danger)' : 'var(--app-warning)' }}> Forecast crosses {crossing.level} in about {crossing.hours} h.</b> : null}</div>
        </div>
        <div className="kpi-mini-stats">
          <div className="app-mini-stat"><div className={`v ${showFc ? 'is-forecast' : 'is-none'}`}>{showFc ? fmtVal(l, fcEnd) : '—'}</div><div className="l">Forecast · +72 h</div></div>
          <div className="app-mini-stat"><div className={`v ${showFc ? '' : 'is-none'}`}>{showFc ? `±${fmtDec(bandPct, 1)}%` : '—'}</div><div className="l">95% range</div></div>
          <div className="app-mini-stat"><div className={`v ${l.good === null ? '' : l.good ? 'is-good' : 'is-bad'}`}>{l.deltaPct >= 0 ? '▲' : '▼'} {l.abs ? fmtDec(Math.abs(l.deltaPct), 0) : `${fmtDec(Math.abs(l.deltaPct), 1)}%`}</div><div className="l">{l.cap}</div></div>
        </div>

        {/* breakdown */}
        {rows.length > 0 && (
          <div className="kpi-well">
            <div className="kpi-well-head"><h4 className="kpi-sec-title">Breakdown</h4>
              {c.bd.length > 1 && <div className="app-timeframe-control" role="tablist" aria-label="Breakdown dimension">{c.bd.map((d, i) => <button key={d.key} role="tab" aria-selected={dim === i} className={`app-timeframe-btn ${dim === i ? 'is-active' : ''}`} onClick={() => setDim(i)}>{d.label}</button>)}</div>}
              {c.bd.length === 1 && <span className="kpi-note" style={{ margin: 0 }}>By {c.bd[0].label.toLowerCase()}</span>}</div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {rows.map(r => {
                const tone = c.id.startsWith('twin.risk') ? (r.value >= 50 ? 'danger' : r.value >= 25 ? 'warning' : 'success') : 'accent';
                return (
                  <div key={r.label} style={{ display: 'grid', gridTemplateColumns: '140px 1fr 56px', gap: 8, alignItems: 'center', fontSize: 11 }}>
                    <span title={r.label} style={{ fontWeight: 700, color: 'var(--app-text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{r.label}</span>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
                      <div className="progress-track" style={{ height: 8 }}><div className={`progress-fill fill-${tone}`} style={{ width: `${(r.value / maxRow) * 100}%` }} /></div>
                      {showFc && <div className="progress-track" style={{ height: 5, background: 'transparent' }}><div className="progress-fill" style={{ width: `${(r.forecast / maxRow) * 100}%`, background: 'var(--app-forecast-ghost)', boxShadow: 'inset 0 0 0 1px var(--app-forecast)' }} /></div>}
                    </div>
                    <span className="astk-numeric" style={{ textAlign: 'right', fontWeight: 700 }}>{fmtVal(l, r.value)}</span>
                  </div>
                );
              })}
            </div>
            <div className="kpi-note">{showFc ? 'Solid bar: now. Ghost bar: 72 h forecast. ' : ''}Top {rows.length} shown.</div>
          </div>
        )}

        {/* advisory */}
        {wantsAdvisory ? (
          <div className="kpi-advisory">
            <div className="kpi-advisory-eyebrow"><Sparkles size={12} /> AI advisory{bal && <SevChip sev={bal.sev} />}<span className="kpi-advisory-engine">{bal ? `${bal.id} · ` : ''}rules + forecast · {advConf}% confidence</span></div>
            <p className="kpi-advisory-headline">{headline}</p>
            <h4 className="kpi-sec-title">Why</h4>
            <ul className="kpi-drivers">{advWhy.map(w => <li key={w}>{w}</li>)}<li>95% range at +72 h: {fmtVal(l, lo)} to {fmtVal(l, hi)} (±{fmtDec(bandPct, 1)}%).</li></ul>
            <h4 className="kpi-sec-title">Impact if no action is taken</h4>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--app-text-muted)', lineHeight: 1.5 }}>{advImpact}</p>
            <h4 className="kpi-sec-title">Recommended action</h4>
            <ol className="kpi-recs">{advSteps.map(s => (
              <li key={s.text} className="kpi-rec"><div className="kpi-rec-text">{s.text}<div className="kpi-rec-meta"><span>Owner: {s.owner}</span><LevelChip level={s.level} /></div></div></li>))}</ol>
            <h4 className="kpi-sec-title">Approval and lifecycle</h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <Stepper stage={existing?.stage ?? 1} rejected={existing?.status === 'rejected'} />
              {existing && <RoutedLine a={existing} />}
              <ActionBar adv={existing} draft={draft} compact />
            </div>
            <div className="kpi-note" style={{ marginTop: 10 }}>The platform recommends; a person decides. Approved actions are carried out by crews and operators in SCADA, then verified here.</div>
          </div>
        ) : (
          <div className="callout callout-success"><span className="callout-icon"><CheckCircle2 size={15} /></span><div><div className="callout-title">No action needed</div><div className="callout-body">Forecast stays within normal range for the next 72 h.</div></div></div>
        )}

        <div className="kpi-definition"><Info size={13} /><span><b>Definition · </b>{c.measures} <b>Source · </b>{c.source}. <b>Updated</b> {updated} UTC+04.</span></div>
      </div>
      <div className="app-drawer-foot">
        <button className="app-control-btn btn-md" onClick={() => { onClose(); setPage(c.go.page); }}>{c.go.label} <ArrowRight size={13} /></button>
      </div>
    </>
  );
}
