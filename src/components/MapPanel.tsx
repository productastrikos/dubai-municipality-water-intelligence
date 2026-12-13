import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Layers, Minus, Plus, X, Sparkles } from 'lucide-react';
import { Chip, Modal, SevChip, statusTone } from './ui';
import { RealMap, BASES, type BaseId, type RealMapHandle, type ZoneTag } from './RealMap';
import { MAX_ZOOM, MIN_ZOOM } from '../data/geo';
import { CLUSTER_IDS, assetInScope } from '../lib/scope';
import { Spark } from './charts';
import { ASSETS, TYPE_LABEL, assetReadings, type Reading } from '../data/sim';
import type { Asset, AssetType, PageId, Status } from '../data/types';
import { useStore } from '../store';

const W = 1000, H = 813, LON0 = 54.86, KX = 1000 / 0.76, KY = 1452;
const P = (lon: number, lat: number): [number, number] => [(lon - LON0) * KX, (25.4 - lat) * KY];
const pts = (a: [number, number][]) => a.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
const path = (a: [number, number][]) => 'M' + a.map(p => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' L');

const COAST: [number, number][] = [[50.0, 20.2], [54.95, 24.93], [55.03, 25.01], [55.10, 25.065], [55.17, 25.12], [55.22, 25.17], [55.27, 25.25], [55.30, 25.275], [55.34, 25.305], [55.40, 25.36], [60.0, 30.0]].map(([a, b]) => P(a, b));
const SEA = [...COAST, [4000, -4000] as [number, number], [-6000, -4000] as [number, number]];
const CREEK = [[55.296, 25.268], [55.312, 25.250], [55.330, 25.232], [55.343, 25.212], [55.348, 25.192]].map(([a, b]) => P(a, b));
const ROADS: { n: string; p: [number, number][] }[] = [
  { n: 'E11', p: [[55.03, 24.985], [55.14, 25.07], [55.20, 25.13], [55.26, 25.195], [55.29, 25.235], [55.315, 25.268]].map(([a, b]) => P(a, b)) },
  { n: 'E311', p: [[55.20, 24.93], [55.30, 25.07], [55.38, 25.16], [55.45, 25.26], [55.50, 25.33]].map(([a, b]) => P(a, b)) },
  { n: 'E611', p: [[55.17, 24.99], [55.26, 25.10], [55.32, 25.19], [55.365, 25.245]].map(([a, b]) => P(a, b)) },
  { n: 'E44', p: [[55.38, 25.17], [55.50, 25.14], [55.62, 25.12]].map(([a, b]) => P(a, b)) },
];
const LABELS: [string, number, number][] = [['Jebel Ali', 55.02, 24.955], ['Dubai Marina', 55.115, 25.08], ['Al Barsha', 55.17, 25.095], ['Al Quoz', 55.215, 25.13], ['Jumeirah', 55.215, 25.205], ['Downtown', 55.285, 25.19], ['Deira', 55.335, 25.275], ['Al Garhoud', 55.365, 25.225], ['Warsan', 55.43, 25.14], ['Mirdif', 55.43, 25.2], ['Al Qusais', 55.41, 25.29], ['Al Khawaneej', 55.50, 25.27], ['Al Awir', 55.55, 25.13], ['Palm Jumeirah', 55.095, 25.15]];
const PALM = { c: P(55.128, 25.118) };
const VH = 500, VCX = 590, VCY = 372;
const ZOOMS = [1, 1.7, 2.8, 4.4]; const CENTERS: [number, number][] = [[VCX, VCY], [575, 352], [550, 335], [548, 322]];

export const LAYER_DEF: { t: AssetType; label: string }[] = [
  { t: 'stp', label: 'Sewage plants' }, { t: 'sps', label: 'Sewage pump stations' }, { t: 'ips', label: 'Irrigation pump stations' }, { t: 'manhole', label: 'Manholes' }, { t: 'chamber', label: 'Chambers' },
];
const PRESET: Record<PageId, AssetType[]> = {
  hub: ['stp', 'sps', 'ips', 'manhole', 'chamber'], diag: ['stp', 'sps', 'ips'], twin: ['sps', 'manhole', 'chamber'], stp: ['stp', 'sps'], tse: ['stp', 'ips', 'chamber'], gov: ['stp', 'sps', 'ips', 'manhole', 'chamber'], exec: ['stp', 'sps', 'ips'],
};
const stVar = (s: Status) => (s === 'healthy' ? 'var(--app-success)' : s === 'warning' ? 'var(--app-warning)' : 'var(--app-danger)');
const stName: Record<Status, string> = { healthy: 'Healthy', warning: 'Warning', critical: 'Critical' };

function Marker({ a, z, status, risk, selected, big, mine, onSelect, onHover }: { a: Asset; z: number; status: Status; risk: boolean; selected: boolean; big?: boolean; mine?: boolean; onSelect: () => void; onHover: (b: boolean) => void }) {
  const [x, y] = P(a.lon, a.lat); const fill = stVar(status);
  const shape = a.type === 'stp' ? <polygon points="0,-12 10.4,-6 10.4,6 0,12 -10.4,6 -10.4,-6" />
    : a.type === 'sps' ? <circle r="8" /> : a.type === 'ips' ? <rect x="-7.5" y="-7.5" width="15" height="15" rx="3" />
    : a.type === 'manhole' ? <circle r="4.3" /> : <polygon points="0,-6 6,0 0,6 -6,0" />;
  const R = a.type === 'stp' ? 17 : a.type === 'sps' ? 14 : a.type === 'ips' ? 13 : 9;
  return (
    <g transform={`translate(${x},${y}) scale(${(big ? 1.7 : 1) / z})`} tabIndex={0} role="button" aria-label={`${a.name}, ${TYPE_LABEL[a.type]}, ${stName[status]}${risk ? ', predicted risk' : ''}`}
      onClick={e => { e.stopPropagation(); onSelect(); }} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onSelect(); } }}
      onMouseEnter={() => onHover(true)} onMouseLeave={() => onHover(false)} style={{ cursor: 'pointer', outline: 'none' }}>
      {mine && <circle r={R + 7} style={{ fill: 'var(--app-accent)', fillOpacity: 0.22, stroke: 'var(--app-accent)', strokeWidth: 2.2 }} />}
      {risk && <circle r={R} fill="none" strokeWidth="1.6" strokeDasharray="3 2.4" style={{ stroke: 'var(--app-advisory-soft)' }} />}
      {selected && <circle r={R + 4} fill="none" strokeWidth="2" style={{ stroke: 'var(--app-accent)' }} />}
      <g style={{ fill, stroke: 'var(--app-bg-elevated)', strokeWidth: 1.6 }}>{shape}</g>
      {a.type === 'sps' && <text y="3" textAnchor="middle" fontSize="8" fontWeight={900} style={{ fill: 'var(--app-on-color)', pointerEvents: 'none' }}>S</text>}
      {a.type === 'ips' && <text y="3" textAnchor="middle" fontSize="8" fontWeight={900} style={{ fill: 'var(--app-on-color)', pointerEvents: 'none' }}>I</text>}
      {a.type === 'stp' && <text y="3.4" textAnchor="middle" fontSize="8.5" fontWeight={900} style={{ fill: 'var(--app-on-color)', pointerEvents: 'none' }}>T</text>}
    </g>
  );
}

export type { ZoneTag };
export function MapPanel({ page, statusOverride, riskOverride, caption, height = 580, only, compact, bigIds, zoneTags, miniLegend }: { page: PageId; statusOverride?: Record<string, Status>; riskOverride?: Record<string, boolean>; caption?: string; height?: number; only?: string[]; compact?: boolean; bigIds?: string[]; zoneTags?: ZoneTag[]; miniLegend?: React.ReactNode }) {
  const role = useStore(s => s.role); const sector = useStore(s => s.sector); const advisories = useStore(s => s.advisories); const openAdv = useStore(s => s.openAdv);
  const [zi, setZi] = useState(only ? 1 : 0); const [sel, setSel] = useState<string | null>(null); const [hover, setHover] = useState<string | null>(null);
  const [layers, setLayers] = useState<Set<AssetType>>(new Set(PRESET[page])); const [stats, setStats] = useState<Set<Status>>(new Set(['healthy', 'warning', 'critical'])); const [showRisk, setShowRisk] = useState(true);
  const [panel, setPanel] = useState(false);
  const [base, setBase] = useState<BaseId>('sat'); const [tiles, setTiles] = useState<'ok' | 'failed'>(typeof navigator !== 'undefined' && navigator.onLine === false ? 'failed' : 'ok'); const [retry, setRetry] = useState(0);
  const [showLinks, setShowLinks] = useState(true); const [mz, setMz] = useState(11); const mapRef = useRef<RealMapHandle>(null);
  const real = tiles === 'ok';
  const mineIds = useMemo(() => (role === 1 && !only ? Array.from(CLUSTER_IDS) : undefined), [role, only]);
  const box = useRef<HTMLDivElement>(null); const [asp, setAsp] = useState(2.2);
  useEffect(() => { setLayers(new Set(PRESET[page])); setSel(null); setZi(only ? 1 : 0); // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, role]);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setAsp(el.clientWidth / el.clientHeight)); ro.observe(el); setAsp(el.clientWidth / el.clientHeight); return () => ro.disconnect(); }, []);
  const z = ZOOMS[zi];
  const focus = useMemo<[number, number] | null>(() => { if (!only?.length) return null; const p = only.map(id => ASSETS.find(a => a.id === id)).filter(Boolean).map(a => P(a!.lon, a!.lat)); return p.length ? [p.reduce((s, q) => s + q[0], 0) / p.length, p.reduce((s, q) => s + q[1], 0) / p.length] : null; }, [only]);
  const [cx, cy] = focus ?? CENTERS[zi];
  const vbW = VH * asp; const vbX = VCX - vbW / 2; const vbY = VCY - VH / 2;
  const view = useMemo(() => ASSETS.map(a => ({ a, status: statusOverride?.[a.id] ?? a.status, risk: riskOverride?.[a.id] ?? a.risk }))
    .filter(({ a, status }) => (only ? only.includes(a.id) : assetInScope(role, a) && layers.has(a.type) && stats.has(status) && (sector === 'all' || a.sector === sector || a.type === 'stp'))), [layers, stats, sector, statusOverride, riskOverride, only, role]);
  const selA = sel ? ASSETS.find(a => a.id === sel) : undefined; const hovA = hover ? ASSETS.find(a => a.id === hover) : undefined;
  const toggle = <T,>(s: Set<T>, v: T, set: (x: Set<T>) => void) => { const n = new Set(s); n.has(v) ? n.delete(v) : n.add(v); set(n); };
  const counts = { healthy: 0, warning: 0, critical: 0 } as Record<Status, number>; view.forEach(v => counts[v.status]++);
  return (
    <section className="astk-panel is-flush map-wrap" aria-label="Dubai water network map">
      <div className="map-shell" ref={box} style={{ height }} onClick={real ? undefined : () => setSel(null)}>
        {real && <RealMap key={retry} ref={mapRef} items={view} selected={sel} onSelect={setSel} onHover={setHover} showRisk={showRisk} showLinks={showLinks} base={base} bigIds={bigIds} zoneTags={zoneTags} focus={!!only} mineIds={mineIds} fit={!!only} resetKey={`${page}-${role}`} onZoom={setMz} onTiles={() => setTiles('failed')} />}
        {!real && <svg width="100%" height="100%" viewBox={`${vbX} ${vbY} ${vbW} ${VH}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label="Schematic map of Dubai with sewage and irrigation assets" style={{ display: 'block' }}>
          <rect x={vbX - 4000} y={vbY - 4000} width={vbW + 8000} height={VH + 8000} style={{ fill: 'var(--app-map-land)' }} />
          <g style={{ transform: `translate(${VCX}px, ${VCY}px) scale(${z}) translate(${-cx}px, ${-cy}px)`, transition: 'transform .45s cubic-bezier(0.22,1,0.36,1)' }}>
            <polygon points={pts(SEA)} style={{ fill: 'var(--app-map-sea)' }} />
            <path d={path(COAST.slice(1, -1))} fill="none" strokeWidth="1.5" style={{ stroke: 'var(--app-map-line)' }} />
            {/* Palm Jumeirah (schematic) */}
            <g style={{ fill: 'var(--app-map-land)', stroke: 'var(--app-map-line)', strokeWidth: 1 }}>
              <ellipse cx={PALM.c[0]} cy={PALM.c[1]} rx="40" ry="34" fill="none" strokeDasharray="1 0" /><path d={`M${PALM.c[0] + 4} ${PALM.c[1] + 36} L${PALM.c[0] + 4} ${PALM.c[1] - 24}`} fill="none" strokeWidth="5" />
              <ellipse cx={PALM.c[0]} cy={PALM.c[1] - 4} rx="26" ry="22" />
            </g>
            <polyline points={pts(CREEK)} fill="none" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" style={{ stroke: 'var(--app-map-sea)' }} />
            {ROADS.map(r => <polyline key={r.n} points={pts(r.p)} fill="none" strokeWidth="1.6" strokeDasharray="0" style={{ stroke: 'var(--app-map-line)' }} />)}
            {ROADS.map(r => <text key={r.n + 't'} x={r.p[r.p.length - 1][0] + 4} y={r.p[r.p.length - 1][1] - 4} fontSize={(compact ? 12 : 9) / z} style={{ fill: 'var(--app-text-faint)' }}>{r.n}</text>)}
            {LABELS.map(([n, lo, la]) => { const [x, y] = P(lo, la); return <text key={n} x={x} y={y} fontSize={(compact ? 15 : 10.5) / z} fontWeight={700} textAnchor="middle" style={{ fill: 'var(--app-text-faint)', opacity: 0.85, pointerEvents: 'none', letterSpacing: '0.04em' }}>{n}</text>; })}
            {view.map(({ a, status, risk }) => <Marker key={a.id} a={a} z={z} status={status} risk={showRisk && risk} selected={sel === a.id} big={bigIds?.includes(a.id)} mine={mineIds?.includes(a.id)} onSelect={() => setSel(a.id)} onHover={b => setHover(b ? a.id : null)} />)}
            {zoneTags?.map(t => { const [x, y] = P(t.lon, t.lat); const txt = `${t.id} · ${Math.round(t.cover)}%`; const w = txt.length * 8.2 + 16; return (<g key={t.id} transform={`translate(${x},${y + (t.below ? 34 : -30) / z}) scale(${1 / z})`} style={{ pointerEvents: 'none' }}><rect x={-w / 2} y={-13} width={w} height={24} rx={12} style={{ fill: 'var(--app-bg-elevated)', stroke: stVar(t.status), strokeWidth: 2 }} /><text y={4} textAnchor="middle" fontSize="13" fontWeight={800} style={{ fill: 'var(--app-text)' }}>{txt}</text></g>); })}
          </g>
        </svg>}

        {!compact && <div className="map-title"><div className="map-title-name">Dubai · Sewerage and TSE network</div><div style={{ fontSize: 10.5, color: 'var(--app-text-faint)' }}>Approximate asset locations</div><div style={{ fontSize: 11.5, fontWeight: 700, marginTop: 2 }}>{view.length} of {ASSETS.length} assets{role === 1 ? ' · your cluster highlighted' : role === 2 ? ' · shift area' : ''}</div></div>}
        {compact && <div className="map-title map-title-sm"><div style={{ fontSize: 10.5, fontWeight: 700 }}>Approximate asset locations</div></div>}
        {real ? <div className="map-switch" role="group" aria-label="Base map" onClick={e => e.stopPropagation()}>{BASES.map(b => <button key={b.id} className={base === b.id ? 'on' : ''} aria-pressed={base === b.id} onClick={() => setBase(b.id)}>{b.label}</button>)}</div>
          : <div className="map-offline" role="status" onClick={e => e.stopPropagation()}>Offline: showing schematic map. <button className="link-btn" onClick={() => { setTiles('ok'); setRetry(r => r + 1); }}>Retry</button></div>}
        <div className="map-controls" onClick={e => e.stopPropagation()}>
          {!compact && <button className={`icon-btn sm ${panel ? 'active' : ''}`} aria-label="Customise layers" aria-pressed={panel} onClick={() => setPanel(!panel)}><Layers size={14} /></button>}
          <button className="icon-btn sm" aria-label="Zoom in" disabled={real ? mz >= MAX_ZOOM : zi >= ZOOMS.length - 1} onClick={() => (real ? mapRef.current?.zoomIn() : setZi(zi + 1))}><Plus size={14} /></button>
          <span className="mono" style={{ minWidth: 30, textAlign: 'center', color: 'var(--app-text-muted)' }}>{real ? `z${mz}` : `${z}×`}</span>
          <button className="icon-btn sm" aria-label="Zoom out" disabled={real ? mz <= MIN_ZOOM : zi <= 0} onClick={() => (real ? mapRef.current?.zoomOut() : setZi(zi - 1))}><Minus size={14} /></button>
        </div>

        {panel && (
          <div className="map-float map-layers" onClick={e => e.stopPropagation()}>
            <div className="lg-sub" style={{ marginTop: 0 }}>Asset types</div>
            {LAYER_DEF.map(l => <label key={l.t} className="lg-row"><input type="checkbox" checked={layers.has(l.t)} onChange={() => toggle(layers, l.t, setLayers)} /> {l.label}</label>)}
            <div className="lg-sub">Status</div>
            {(['healthy', 'warning', 'critical'] as Status[]).map(s => <label key={s} className="lg-row"><input type="checkbox" checked={stats.has(s)} onChange={() => toggle(stats, s, setStats)} /><i className="lg-dot" style={{ background: stVar(s) }} /> {stName[s]} ({counts[s]})</label>)}
            <label className="lg-row" style={{ marginTop: 4 }}><input type="checkbox" checked={showLinks} onChange={() => setShowLinks(!showLinks)} /> Connections (sewer and TSE lines)</label>
            <label className="lg-row"><input type="checkbox" checked={showRisk} onChange={() => setShowRisk(!showRisk)} /><i className="lg-ring" style={{ borderColor: 'var(--app-advisory-soft)' }} /> AI-predicted risk</label>
            <div className="lg-sub">Sector (set in the top bar)</div>
            <div style={{ fontSize: 10.5, color: 'var(--app-text-muted)' }}>{sector === 'all' ? 'All assets' : sector === 'sewer' ? 'Sewerage' : 'Recycled water & irrigation'}</div>
          </div>
        )}

        {!compact && <div className="map-float map-legend" onClick={e => e.stopPropagation()}>
          <div className="lg-sub" style={{ marginTop: 0 }}>Legend</div>
          <div className="lg-row"><svg width="14" height="14" viewBox="-12 -12 24 24"><polygon points="0,-12 10.4,-6 10.4,6 0,12 -10.4,6 -10.4,-6" style={{ fill: 'var(--app-text-faint)' }} /></svg> Sewage plant</div>
          <div className="lg-row"><i className="lg-dot" style={{ background: 'var(--app-text-faint)' }} /> Sewage pump station (S)</div>
          <div className="lg-row"><i style={{ width: 10, height: 10, borderRadius: 3, background: 'var(--app-text-faint)', display: 'inline-block' }} /> Irrigation pump station (I)</div>
          <div className="lg-row"><i className="lg-dot" style={{ background: 'var(--app-text-faint)', width: 6, height: 6 }} /> Manhole · ◆ Chamber</div>
          <div className="lg-row"><i className="lg-dot" style={{ background: 'var(--app-success)' }} /> Healthy <i className="lg-dot" style={{ background: 'var(--app-warning)', marginLeft: 6 }} /> Warning <i className="lg-dot" style={{ background: 'var(--app-danger)', marginLeft: 6 }} /> Critical</div>
          <div className="lg-row"><i className="lg-ring" style={{ borderColor: 'var(--app-advisory-soft)' }} /> AI-predicted risk</div>
          {role === 1 && !only && <div className="lg-row"><i className="lg-ring" style={{ borderColor: 'var(--app-accent)', background: 'color-mix(in srgb, var(--app-accent) 25%, transparent)', borderStyle: 'solid' }} /> Your cluster (Al Quoz, Business Bay)</div>}
          <div className="lg-row"><i className="lg-line sewer" /> Sewer line <i className="lg-line tse" style={{ marginLeft: 8 }} /> TSE line</div>
        </div>}
        {miniLegend && <div className="map-float map-legend" style={{ width: 'auto', maxWidth: 270, bottom: 10 }} onClick={e => e.stopPropagation()}>{miniLegend}</div>}
        {hovA && !sel && <div className="map-banner" style={{ color: 'var(--app-text)', borderColor: 'var(--app-border-strong)' }}>{hovA.name} · {TYPE_LABEL[hovA.type]}</div>}
        {selA && <Insight a={selA} status={statusOverride?.[selA.id] ?? selA.status} risk={riskOverride?.[selA.id] ?? selA.risk} onClose={() => setSel(null)} onOpen={openAdv} advisories={advisories} />}
      </div>
      {!compact && <div className="map-legend-strip"><span style={{ fontSize: 11, color: 'var(--app-text-muted)' }}>Colour = health status: <b style={{ color: 'var(--app-success)' }}>green healthy</b> · <b style={{ color: 'var(--app-warning)' }}>amber warning</b> · <b style={{ color: 'var(--app-danger)' }}>red critical</b>. Dashed ring = AI-predicted risk. {caption ?? 'Zoom with + and −; click an asset for its insight panel. Nearby assets group into numbered clusters at low zoom.'}</span></div>}
    </section>
  );
}

const STREET_KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY;
function Insight({ a, status, risk, onClose, onOpen, advisories }: { a: Asset; status: Status; risk: boolean; onClose: () => void; onOpen: (id: string) => void; advisories: ReturnType<typeof useStore.getState>['advisories'] }) {
  const tick = useStore(s => s.tick);
  const { readings, trend, trendLabel } = useMemo(() => assetReadings(a, tick), [a, tick]);
  const [street, setStreet] = useState(false);
  const linked = advisories.filter(x => x.assetId === a.id && x.status === 'open' && x.stage < 4).sort((p, q) => p.sev.localeCompare(q.sev))[0];
  return (
    <div className="map-float map-insight" onClick={e => e.stopPropagation()} role="dialog" aria-label={`${a.name} insight`}>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}>
        <div style={{ flex: 1, minWidth: 0 }}><div className="astk-eyebrow">{TYPE_LABEL[a.type]} · {a.id}</div><div style={{ fontFamily: 'Lexend Deca', fontWeight: 700, fontSize: 13.5, lineHeight: 1.25, marginTop: 2 }}>{a.name}</div><div style={{ fontSize: 11, color: 'var(--app-text-faint)' }}>{a.area}</div></div>
        <button className="icon-btn sm" aria-label="Close insight" onClick={onClose}><X size={14} /></button>
      </div>
      <div style={{ display: 'flex', gap: 6, margin: '8px 0', flexWrap: 'wrap' }}><Chip tone={statusTone(status)}>{stName[status]}</Chip>{risk && <Chip tone="ai"><Sparkles size={10} /> Predicted risk</Chip>}{CLUSTER_IDS.has(a.id) && useStore.getState().role === 1 && <Chip tone="accent">Your cluster</Chip>}</div>
      <div className="lg-sub" style={{ marginTop: 4 }}>Live readings</div>
      <dl className="kv" style={{ gridTemplateColumns: '1fr auto', fontSize: 11.5 }}>
        {readings.map((r: Reading) => <FragRow key={r.label} r={r} />)}
      </dl>
      <div className="lg-sub">{trendLabel}</div>
      <Spark values={trend} height={54} tone={status === 'critical' ? 'bad' : status === 'warning' ? 'warn' : undefined} />
      <div className="lg-sub">Predicted risk</div>
      <div style={{ fontSize: 11.5, color: 'var(--app-text-muted)', lineHeight: 1.45 }}>{linked ? linked.prediction : risk ? (a.riskNote ?? 'Elevated risk predicted by the model; watch trend over the next 72 h.') : 'No risk predicted in the next 72 h.'}</div>
      <div className="lg-sub">Last maintenance</div><div style={{ fontSize: 11.5 }}>{a.lastMaint}</div>
      <div className="lg-sub">Linked advisory</div>
      {linked ? <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 11.5 }}><SevChip sev={linked.sev} /><span style={{ flex: 1, minWidth: 0 }} className="mono">{linked.id}</span></div> : <div style={{ fontSize: 11.5, color: 'var(--app-text-faint)' }}>None. Asset has no open advisory.</div>}
      <button className="app-primary-btn btn-md" style={{ width: '100%', marginTop: 10 }} disabled={!linked} onClick={() => linked && onOpen(linked.id)}>Open advisory <ArrowRight size={13} /></button>
      {STREET_KEY && <button className="app-control-btn btn-md" style={{ width: '100%', marginTop: 6 }} onClick={() => setStreet(true)}>Street view</button>}
      {street && STREET_KEY && <Modal title={`Street view · ${a.name}`} size="lg" onClose={() => setStreet(false)}><iframe title={`Street view of ${a.name}`} style={{ width: '100%', height: 420, border: 0, borderRadius: 8 }} loading="lazy" referrerPolicy="no-referrer-when-downgrade" allowFullScreen src={`https://www.google.com/maps/embed/v1/streetview?key=${encodeURIComponent(STREET_KEY)}&location=${a.lat},${a.lon}&fov=90`} /><div className="kpi-note">Approximate asset location. Imagery is whatever Google has nearest to this point.</div></Modal>}
    </div>
  );
}
function FragRow({ r }: { r: Reading }) {
  return (<><dt style={{ fontWeight: 400 }}>{r.label}</dt><dd style={{ textAlign: 'right', fontWeight: 700, color: r.tone ? `var(--app-${r.tone})` : undefined }}>{r.value} <span style={{ fontWeight: 400, color: 'var(--app-text-faint)', fontSize: 10 }}>{r.unit}</span></dd></>);
}
