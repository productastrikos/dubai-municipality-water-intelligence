import { useMemo, type ReactNode } from 'react';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, LineChart, Pie, PieChart, ReferenceDot, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useStore } from '../store';

export function useTok() {
  const theme = useStore(s => s.theme);
  return useMemo(() => {
    const cs = getComputedStyle(document.body); const g = (n: string) => cs.getPropertyValue(n).trim();
    return {
      s1: g('--app-series-1'), s1f: g('--app-series-1-fill'), ref: g('--app-chart-ref'), fc: g('--app-forecast'), band: g('--app-forecast-band'), ghost: g('--app-forecast-ghost'),
      grid: g('--app-chart-grid'), tipBg: g('--app-chart-tooltip-bg'), tipBd: g('--app-chart-tooltip-border'), faint: g('--app-text-faint'), muted: g('--app-text-muted'), text: g('--app-text'),
      ok: g('--app-success'), warn: g('--app-warning'), bad: g('--app-danger'), info: g('--app-info'), teal: g('--app-teal'),
      okBar: g('--app-success-bar'), warnBar: g('--app-warning-bar'), badBar: g('--app-danger-bar'), border: g('--app-border'), surface: g('--app-surface-soft'),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [theme]);
}
export type Tok = ReturnType<typeof useTok>;
export const SERIES = (t: Tok) => [t.s1, t.teal, t.info, t.warn, t.ok, t.bad, t.faint];

const axis = (t: Tok) => ({ tick: { fontSize: 9.5, fill: t.faint, fontFamily: 'Lato' }, tickLine: false, axisLine: false } as const);

function Tip({ active, payload, label, fmt, t }: { active?: boolean; payload?: { name: string; value: number | number[]; color: string; dataKey: string }[]; label?: string; fmt: (v: number) => string; t: Tok }) {
  if (!active || !payload?.length) return null;
  const rows = payload.filter(p => p.value !== null && p.value !== undefined && p.dataKey !== 'band' && !Array.isArray(p.value));
  return (
    <div style={{ background: t.tipBg, border: `1px solid ${t.tipBd}`, borderRadius: 8, padding: '6px 9px', fontSize: 11, color: t.text, boxShadow: 'var(--app-shadow-md)' }}>
      <div style={{ color: t.faint, marginBottom: 3 }}>{label}</div>
      {rows.map(p => <div key={p.dataKey} style={{ display: 'flex', gap: 8, justifyContent: 'space-between' }}><span style={{ color: p.color }}>{p.name}</span><b>{fmt(p.value as number)}</b></div>)}
    </div>
  );
}

/* ---------- KPI trend & prediction ---------- */
export interface TrendProps {
  labels: string[]; hist: number[]; prevSeries?: number[]; fc?: number[]; lo?: number[]; hi?: number[]; fmt: (v: number) => string;
  normal: number; critical: number; dir: 'up' | 'down'; showFc: boolean; showPrev: boolean; crossing?: { idx: number; hours: number; level: 'warning' | 'critical'; value: number } | null; label: string;
}
export function TrendChart(p: TrendProps) {
  const t = useTok(); const n = p.hist.length;
  const data = p.labels.map((label, i) => {
    const fi = i - n; // forecast index
    return {
      label,
      actual: i < n ? p.hist[i] : null,
      prev: p.showPrev && p.prevSeries && i < n ? p.prevSeries[i] : null,
      fc: p.showFc && p.fc ? (i === n - 1 ? p.hist[n - 1] : fi >= 0 ? p.fc[fi] : null) : null,
      band: p.showFc && p.lo && p.hi ? (i === n - 1 ? [p.hist[n - 1], p.hist[n - 1]] : fi >= 0 ? [p.lo[fi], p.hi[fi]] : null) : null,
    };
  });
  const all = [...p.hist, ...(p.showFc ? [...(p.fc ?? []), ...(p.lo ?? []), ...(p.hi ?? [])] : []), p.normal, p.critical];
  let lo = Math.min(...all), hi = Math.max(...all); const pad = (hi - lo) * 0.12 || 1; lo -= pad; hi += pad;
  const cross = p.crossing && p.showFc ? { x: p.labels[n + p.crossing.idx], y: p.crossing.value } : null;
  return (
    <div role="img" aria-label={p.label} style={{ width: '100%', height: 220 }}>
      <ResponsiveContainer>
        <ComposedChart data={data} margin={{ top: 14, right: 8, left: -14, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={t.grid} />
          <XAxis dataKey="label" {...axis(t)} interval={5} minTickGap={16} />
          <YAxis {...axis(t)} domain={[lo, hi]} tickCount={5} tickFormatter={v => p.fmt(v)} width={52} />
          <Tooltip content={<Tip fmt={p.fmt} t={t} />} cursor={{ stroke: t.faint, strokeOpacity: 0.4 }} />
          <ReferenceLine y={p.normal} stroke={t.warn} strokeDasharray="4 3" strokeWidth={1.25} label={{ value: 'Warning', position: 'insideTopRight', fontSize: 9, fill: t.warn }} />
          <ReferenceLine y={p.critical} stroke={t.bad} strokeDasharray="4 3" strokeWidth={1.25} label={{ value: 'Critical', position: 'insideTopRight', fontSize: 9, fill: t.bad }} />
          <ReferenceLine x={p.labels[n - 1]} stroke={t.faint} strokeDasharray="2 3" label={{ value: 'NOW', position: 'insideTopLeft', fontSize: 9, fill: t.faint, fontWeight: 700 }} />
          <Area dataKey="band" name="95% range" stroke="none" fill={t.band} isAnimationActive={false} connectNulls={false} activeDot={false} />
          <Area dataKey="actual" name="Actual" type="monotone" stroke={t.s1} strokeWidth={2} fill={t.s1f} dot={false} isAnimationActive={false} activeDot={{ r: 4 }} />
          <Line dataKey="prev" name="Previous" type="monotone" stroke={t.ref} strokeWidth={1.5} strokeDasharray="2 3" dot={false} isAnimationActive={false} />
          <Line dataKey="fc" name="Forecast" type="monotone" stroke={t.fc} strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />
          {cross && <ReferenceDot x={cross.x} y={cross.y} r={4} fill={p.crossing!.level === 'critical' ? t.bad : t.warn} stroke={t.tipBg} label={{ value: `Crosses ${p.crossing!.level} in ~${p.crossing!.hours} h`, position: p.crossing!.idx > 5 ? 'insideTopRight' : 'top', offset: 8, fontSize: 9.5, fill: p.crossing!.level === 'critical' ? t.bad : t.warn, fontWeight: 700 }} />}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ---------- generic multi-series line / area ---------- */
export interface Series { name: string; values: (number | null)[]; color?: string; dashed?: boolean; area?: boolean }
export function LineBox({ labels, series, height = 200, fmt = (v: number) => String(Math.round(v * 10) / 10), refs = [], ariaLabel, interval = 3, domain }: { labels: string[]; series: Series[]; height?: number; fmt?: (v: number) => string; refs?: { y: number; label: string; tone: 'warn' | 'bad' | 'ref' }[]; ariaLabel: string; interval?: number; domain?: [number | 'auto', number | 'auto'] }) {
  const t = useTok(); const cols = SERIES(t);
  const data = labels.map((label, i) => { const r: Record<string, number | string | null> = { label }; series.forEach(s => { r[s.name] = s.values[i] ?? null; }); return r; });
  const useArea = series.length === 1 && series[0].area !== false;
  const C = useArea ? AreaChart : LineChart;
  return (
    <div role="img" aria-label={ariaLabel} style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <C data={data} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
          <CartesianGrid vertical={false} stroke={t.grid} />
          <XAxis dataKey="label" {...axis(t)} interval={interval} minTickGap={14} />
          <YAxis {...axis(t)} tickCount={5} tickFormatter={v => fmt(v)} width={52} domain={domain ?? ['auto', 'auto']} />
          <Tooltip content={<Tip fmt={fmt} t={t} />} cursor={{ stroke: t.faint, strokeOpacity: 0.4 }} />
          {refs.map(r => <ReferenceLine key={r.label} y={r.y} stroke={t[r.tone === 'ref' ? 'ref' : r.tone]} strokeDasharray="4 3" strokeWidth={1.25} label={{ value: r.label, position: 'insideTopRight', fontSize: 9, fill: t[r.tone === 'ref' ? 'ref' : r.tone] }} />)}
          {series.map((s, i) => useArea
            ? <Area key={s.name} dataKey={s.name} type="monotone" stroke={s.color ?? cols[i]} strokeWidth={2} fill={t.s1f} dot={false} isAnimationActive={false} />
            : <Line key={s.name} dataKey={s.name} type="monotone" stroke={s.color ?? cols[i]} strokeWidth={2} strokeDasharray={s.dashed ? '5 4' : undefined} dot={false} isAnimationActive={false} connectNulls />)}
        </C>
      </ResponsiveContainer>
    </div>
  );
}

/* ---------- vertical / horizontal bars with status colour ---------- */
export interface BarDatum { name: string; value: number; tone?: 'ok' | 'warn' | 'bad' | 'info' | 'accent'; value2?: number }
export function BarBox({ data, height = 220, horizontal, fmt = v => String(Math.round(v)), ariaLabel, refLine, name2, name1 = 'Value', domainMax, onClick }: { data: BarDatum[]; height?: number; horizontal?: boolean; fmt?: (v: number) => string; ariaLabel: string; refLine?: { y: number; label: string; tone: 'warn' | 'bad' }; name2?: string; name1?: string; domainMax?: number; onClick?: (d: BarDatum) => void }) {
  const t = useTok();
  const col = (d: BarDatum) => (d.tone === 'bad' ? t.badBar : d.tone === 'warn' ? t.warnBar : d.tone === 'ok' ? t.okBar : d.tone === 'info' ? t.info : t.s1);
  return (
    <div role="img" aria-label={ariaLabel} style={{ width: '100%', height }}>
      <ResponsiveContainer>
        <BarChart data={data} layout={horizontal ? 'vertical' : 'horizontal'} margin={{ top: 8, right: 12, left: horizontal ? 8 : -14, bottom: 0 }}>
          <CartesianGrid horizontal={!horizontal} vertical={!!horizontal} stroke={t.grid} />
          {horizontal
            ? (<><XAxis type="number" {...axis(t)} tickFormatter={v => fmt(v)} domain={[0, domainMax ?? 'auto']} /><YAxis type="category" dataKey="name" width={110} tick={{ fontSize: 10.5, fill: t.muted, fontWeight: 700, fontFamily: 'Lato' }} tickLine={false} axisLine={false} /></>)
            : (<><XAxis dataKey="name" {...axis(t)} interval={0} height={data.length > 6 ? 58 : 34} tick={data.length > 6 ? ({ x, y, payload }: { x: number; y: number; payload: { value: string } }) => (<text x={x} y={y + 6} transform={`rotate(-38 ${x} ${y + 6})`} textAnchor="end" fontSize="9" fill={t.faint}>{payload.value}</text>) : { fontSize: 9, fill: t.faint }} /><YAxis {...axis(t)} tickFormatter={v => fmt(v)} width={44} domain={[0, domainMax ?? 'auto']} /></>)}
          <Tooltip content={<Tip fmt={fmt} t={t} />} cursor={{ fill: t.grid }} />
          {refLine && (horizontal ? <ReferenceLine x={refLine.y} stroke={t[refLine.tone]} strokeDasharray="4 3" label={{ value: refLine.label, fontSize: 9, fill: t[refLine.tone], position: 'insideTopRight' }} /> : <ReferenceLine y={refLine.y} stroke={t[refLine.tone]} strokeDasharray="4 3" label={{ value: refLine.label, fontSize: 9, fill: t[refLine.tone], position: 'insideTopRight' }} />)}
          <Bar dataKey="value" name={name1} radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={horizontal ? 14 : 26} isAnimationActive={false} onClick={d => onClick?.(d as unknown as BarDatum)} cursor={onClick ? 'pointer' : undefined}>
            {data.map((d, i) => <Cell key={i} fill={col(d)} />)}
          </Bar>
          {name2 && <Bar dataKey="value2" name={name2} fill={t.ghost} stroke={t.fc} radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]} maxBarSize={horizontal ? 14 : 26} isAnimationActive={false} />}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function Donut({ data, height = 180, ariaLabel, center }: { data: { name: string; value: number; color: string }[]; height?: number; ariaLabel: string; center?: ReactNode }) {
  const t = useTok();
  return (
    <div role="img" aria-label={ariaLabel} style={{ width: '100%', height, position: 'relative' }}>
      <ResponsiveContainer>
        <PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="86%" stroke={t.surface} strokeWidth={2} isAnimationActive={false}>{data.map((d, i) => <Cell key={i} fill={d.color} />)}</Pie><Tooltip content={<Tip fmt={v => String(Math.round(v))} t={t} />} /></PieChart>
      </ResponsiveContainer>
      {center && <div style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', pointerEvents: 'none', textAlign: 'center' }}>{center}</div>}
    </div>
  );
}

export function Spark({ values, height = 56, tone }: { values: number[]; height?: number; tone?: 'ok' | 'warn' | 'bad' }) {
  const t = useTok(); const c = tone === 'bad' ? t.bad : tone === 'warn' ? t.warn : t.s1;
  const data = values.map((v, i) => ({ i, v }));
  return <div style={{ height, width: '100%' }} role="img" aria-label="24 hour trend"><ResponsiveContainer><AreaChart data={data} margin={{ top: 4, right: 2, left: 2, bottom: 0 }}><Area dataKey="v" stroke={c} strokeWidth={2} fill={t.s1f} dot={false} isAnimationActive={false} type="monotone" /></AreaChart></ResponsiveContainer></div>;
}

export const Legend = ({ items }: { items: { label: string; kind: 'dot' | 'line' | 'dotted' | 'dashed' | 'band'; color: string }[] }) => (
  <div className="chart-legend">{items.map(i => (
    <span key={i.label}>{i.kind === 'dot' && <i className="sw-dot" style={{ background: i.color }} />}{i.kind === 'line' && <i className="sw-line" style={{ borderColor: i.color }} />}{i.kind === 'dotted' && <i className="sw-line is-dotted" style={{ borderColor: i.color }} />}{i.kind === 'dashed' && <i className="sw-line is-dashed" style={{ borderColor: i.color }} />}{i.kind === 'band' && <i className="sw-band" style={{ background: i.color }} />}{i.label}</span>))}</div>
);
