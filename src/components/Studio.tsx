import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ArrowDown, ArrowUp, Check, Download, FileText, Pencil, RotateCcw, X } from 'lucide-react';
import { Segmented } from './ui';
import { roleOf } from '../data/types';
import { useStore } from '../store';
import type { DocSection, DocSpec } from '../lib/doc';
import { buildSheets, downloadCsv, downloadPdf, downloadPng, downloadXlsx, fileName } from '../lib/export';
import logo from '../assets/astrikos-logo.png';

/* Printed paper is theme independent: fixed BISG paper palette (spec §9.3). */
const PAPER = { accent: '#5B4BC4', fc: '#7466D2', ref: '#7D7A91', grid: 'rgba(53,50,72,0.08)', text: '#2F2E33', ink: '#353248', ok: '#0A8F42', warn: '#9A6512', bad: '#BE2E2E', teal: '#1F7F74' };
type Sec = DocSection & { id: number; on: boolean };
type Fmt = 'pdf' | 'xlsx' | 'csv' | 'png';
const FMT_DESC: Record<Fmt, string> = { pdf: 'Branded A4 PDF, exactly as previewed.', xlsx: 'One branded sheet per table, chart and the summary. Numbers stored as numbers.', csv: 'The sheet on screen, UTF-8 with BOM, header row included.', png: 'Each page as a PNG at 2× resolution.' };
const PAGE_H = 945, FIRST_EXTRA = 150;

function est(s: Sec): number {
  if (s.type === 'kpis') return 44 + Math.ceil(s.items.length / 4) * 76;
  if (s.type === 'chart') return 250;
  if (s.type === 'ai') return 90 + s.bullets.reduce((a, b) => a + 18 * Math.ceil(b.length / 95), 0) + 18 * Math.ceil(s.lead.length / 90);
  if (s.type === 'text') return 44 + s.text.split('\n').reduce((a, l) => a + 20 * Math.max(1, Math.ceil(l.length / 100)), 0);
  if (s.type === 'kv') return 44 + s.rows.length * 22;
  return 44 + 26 + s.rows.length * 23;
}
interface Frag { sec: Sec; from: number; to: number; cont: boolean }
function paginate(secs: Sec[]): Frag[][] {
  const pages: Frag[][] = [[]]; let used = FIRST_EXTRA;
  secs.filter(s => s.on).forEach(s => {
    const push = (f: Frag, h: number) => { if (used + h > PAGE_H && pages[pages.length - 1].length) { pages.push([]); used = 0; } pages[pages.length - 1].push(f); used += h; };
    if (s.type === 'table') {
      let from = 0;
      while (from < s.rows.length || (s.rows.length === 0 && from === 0)) {
        const room = PAGE_H - used - 70; const cap = Math.max(2, Math.floor(room / 23));
        if (room < 23 * 2 && pages[pages.length - 1].length) { pages.push([]); used = 0; continue; }
        const to = Math.min(s.rows.length, from + cap);
        push({ sec: s, from, to, cont: from > 0 }, 70 + (to - from) * 23);
        from = to; if (s.rows.length === 0) break;
        if (from < s.rows.length) { pages.push([]); used = 0; }
      }
    } else push({ sec: s, from: 0, to: 0, cont: false }, est(s) + 18);
  });
  return pages;
}

function Ed({ v, on, cls, tag: Tag = 'span', style }: { v: string; on: (s: string) => void; cls?: string; tag?: 'span' | 'div' | 'p' | 'li' | 'td' | 'h2'; style?: React.CSSProperties }) {
  const T = Tag as 'span';
  return <T className={cls} style={style} contentEditable suppressContentEditableWarning spellCheck={false} onBlur={e => { const t = e.currentTarget.innerText; if (t !== v) on(t); }}>{v}</T>;
}

function PaperChart({ s }: { s: Extract<DocSection, { type: 'chart' }> }) {
  const Wd = 680, Ht = 190, L = 46, B = 22, T = 8, R = 8;
  const vals = s.series.flatMap(x => x.values).filter((v): v is number => v !== null && v !== undefined && v !== ('' as unknown as number));
  let lo = Math.min(...vals), hi = Math.max(...vals); if (lo === hi) { lo -= 1; hi += 1; } const pad = (hi - lo) * 0.1; lo -= pad; hi += pad;
  const x = (i: number) => L + (i / Math.max(1, s.labels.length - 1)) * (Wd - L - R); const y = (v: number) => T + (1 - (v - lo) / (hi - lo)) * (Ht - T - B);
  const cols = [PAPER.accent, PAPER.fc, PAPER.teal, PAPER.warn];
  const ticks = [0, 1, 2, 3, 4].map(k => lo + ((hi - lo) * k) / 4);
  const dec = hi - lo > 50 ? 0 : hi - lo > 5 ? 1 : 2;
  return (
    <svg viewBox={`0 0 ${Wd} ${Ht}`} width="100%" style={{ display: 'block', background: '#FFFFFF', border: '1px solid #E8E6F2', borderRadius: 10 }}>
      {ticks.map(t => <g key={t}><line x1={L} x2={Wd - R} y1={y(t)} y2={y(t)} stroke={PAPER.grid} /><text x={L - 6} y={y(t) + 3} textAnchor="end" fontSize="9" fill={PAPER.ref}>{t.toFixed(dec)}</text></g>)}
      {s.labels.map((l, i) => (i % Math.ceil(s.labels.length / 7) === 0 ? <text key={i} x={x(i)} y={Ht - 6} textAnchor="middle" fontSize="8.5" fill={PAPER.ref}>{l}</text> : null))}
      {s.kind === 'line' ? s.series.map((se, k) => {
        const d = se.values.map((v, i) => (v === null || v === undefined || (v as unknown) === '' ? null : `${x(i).toFixed(1)} ${y(v).toFixed(1)}`)); let p = ''; let open = false;
        d.forEach(pt => { if (pt) { p += (open ? ' L' : ' M') + pt; open = true; } else open = false; });
        return <path key={se.name} d={p} fill="none" stroke={cols[k % 4]} strokeWidth="2" strokeDasharray={se.style === 'dashed' ? '5 4' : se.style === 'dotted' ? '2 3' : undefined} />;
      }) : s.series[0].values.map((v, i) => v === null ? null : <rect key={i} x={x(i) - 9} y={y(v)} width="18" height={Ht - B - y(v)} fill={PAPER.accent} rx="3" />)}
      <g transform={`translate(${L + 4},${T + 2})`}>{s.series.map((se, k) => <g key={se.name} transform={`translate(${k * 110},0)`}><line x1="0" x2="14" y1="5" y2="5" stroke={cols[k % 4]} strokeWidth="2" strokeDasharray={se.style === 'dashed' ? '4 3' : undefined} /><text x="19" y="8" fontSize="9" fill={PAPER.text}>{se.name}</text></g>)}</g>
    </svg>
  );
}

interface Meta { title: string; subtitle: string; prepFor: string; prepBy: string; date: string; cls: string }

function DocPage({ n, total, frags, meta, doc, setMeta, patch, first }: { n: number; total: number; frags: Frag[]; meta: Meta; doc: DocSpec; setMeta: (m: Partial<Meta>) => void; patch: (id: number, f: (s: Sec) => Sec) => void; first: boolean }) {
  return (
    <div className="doc-page">
      <div className="doc-head"><img src={logo} alt="Astrikos" className="doc-logo" /><div style={{ textAlign: 'right' }}><div className="doc-brand">ASTRIKOS</div><div className="doc-brand-sub">AI Private Limited</div></div></div>
      <div className="doc-rule" />
      <div className="doc-main">
        {first && (
          <div className="doc-titleblock">
            <div className="doc-eyebrow">{doc.product} · Dubai Municipality</div>
            <Ed tag="h2" cls="doc-title" v={meta.title} on={s => setMeta({ title: s })} />
            <Ed tag="div" cls="doc-subtitle" v={meta.subtitle} on={s => setMeta({ subtitle: s })} />
            <div className="doc-meta">
              <div><span>Date</span><Ed v={meta.date} on={s => setMeta({ date: s })} /></div><div><span>Prepared for</span><Ed v={meta.prepFor} on={s => setMeta({ prepFor: s })} /></div>
              <div><span>Prepared by</span><Ed v={meta.prepBy} on={s => setMeta({ prepBy: s })} /></div><div><span>Classification</span><Ed v={meta.cls} on={s => setMeta({ cls: s })} /></div>
            </div>
            <div className="doc-filters">{doc.filters.map(f => <span key={f.k}><b>{f.k}:</b> {f.v}</span>)}</div>
          </div>
        )}
        {frags.map(({ sec, from, to, cont }) => (
          <div className="doc-sec" key={`${sec.id}-${from}`}>
            <Ed tag="h2" cls="doc-h2" v={sec.title + (cont ? ' (continued)' : '')} on={s => patch(sec.id, x => ({ ...x, title: s.replace(' (continued)', '') }))} />
            {sec.type === 'kpis' && <div className="doc-kpis">{sec.items.map((it, i) => <div className="doc-kpi" key={i}><Ed tag="div" cls="v" v={it.v} on={s => patch(sec.id, x => x.type === 'kpis' ? { ...x, items: x.items.map((q, j) => (j === i ? { ...q, v: s } : q)) } : x)} /><Ed tag="div" cls="l" v={it.l} on={s => patch(sec.id, x => x.type === 'kpis' ? { ...x, items: x.items.map((q, j) => (j === i ? { ...q, l: s } : q)) } : x)} />{it.s && <div className="s">{it.s}</div>}</div>)}</div>}
            {sec.type === 'chart' && <PaperChart s={sec} />}
            {sec.type === 'table' && (
              <table className="doc-table"><thead><tr>{sec.cols.map(c => <th key={c} className={typeof sec.rows[0]?.[sec.cols.indexOf(c)] === 'number' ? 'num' : ''}>{c}</th>)}</tr></thead>
                <tbody>{sec.rows.slice(from, to).map((r, ri) => <tr key={from + ri}>{r.map((c, ci) => <Ed key={ci} tag="td" cls={typeof c === 'number' ? 'num' : ''} v={String(c)} on={s => patch(sec.id, x => x.type === 'table' ? { ...x, rows: x.rows.map((rr, k) => (k === from + ri ? rr.map((q, j) => (j === ci ? (typeof q === 'number' && !isNaN(Number(s)) ? Number(s) : s) : q)) : rr)) } : x)} />)}</tr>)}</tbody></table>)}
            {sec.type === 'ai' && <div className="doc-ai"><Ed tag="p" v={sec.lead} on={s => patch(sec.id, x => x.type === 'ai' ? { ...x, lead: s } : x)} /><ul>{sec.bullets.map((b, i) => <Ed key={i} tag="li" v={b} on={s => patch(sec.id, x => x.type === 'ai' ? { ...x, bullets: x.bullets.map((q, j) => (j === i ? s : q)) } : x)} />)}</ul></div>}
            {sec.type === 'text' && <Ed tag="p" cls="doc-p" v={sec.text} on={s => patch(sec.id, x => x.type === 'text' ? { ...x, text: s } : x)} />}
            {sec.type === 'kv' && <table className="doc-table"><tbody>{sec.rows.map((r, i) => <tr key={i}><td style={{ width: 160, fontWeight: 700 }}>{r[0]}</td><Ed tag="td" v={r[1]} on={s => patch(sec.id, x => x.type === 'kv' ? { ...x, rows: x.rows.map((q, j) => (j === i ? [q[0], s] : q)) as [string, string][] } : x)} /></tr>)}</tbody></table>}
          </div>
        ))}
      </div>
      <div className="doc-foot"><span>{doc.product} · {meta.title.slice(0, 48)}</span><span>www.astrikos.ai · contact@astrikos.ai</span><span>Page {n} of {total}</span></div>
    </div>
  );
}

export function Studio() {
  const spec = useStore(s => s.studio); const close = useStore(s => s.closeStudio); const role = useStore(s => s.role); const toast = useStore(s => s.toast); const logAudit = useStore(s => s.logAudit);
  if (!spec) return null;
  return createPortal(<StudioInner key={spec.title} spec={spec} close={close} role={role} toast={toast} logAudit={logAudit} />, document.body);
}

function StudioInner({ spec, close, role, toast, logAudit }: { spec: DocSpec; close: () => void; role: 1 | 2 | 3 | 4; toast: ReturnType<typeof useStore.getState>['toast']; logAudit: ReturnType<typeof useStore.getState>['logAudit'] }) {
  const init = (): Sec[] => spec.sections.map((s, i) => ({ ...s, id: i, on: true }) as Sec);
  const initMeta: Meta = { title: spec.title, subtitle: spec.subtitle, prepFor: 'Dubai Municipality · Water Infrastructure', prepBy: `admin · ${roleOf(role).name}`, date: new Intl.DateTimeFormat('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }).format(new Date()), cls: 'Internal' };
  const [secs, setSecs] = useState<Sec[]>(init); const [meta, setMetaS] = useState<Meta>(initMeta); const [notes, setNotes] = useState('');
  const [fmt, setFmt] = useState<Fmt>('pdf'); const [view, setView] = useState<'pages' | 'sheets'>('pages'); const [sheetIdx, setSheetIdx] = useState(0); const [busy, setBusy] = useState(false);
  const [scale, setScale] = useState(0.8); const prev = useRef<HTMLDivElement>(null); const exp = useRef<HTMLDivElement>(null); const opener = useRef<HTMLElement | null>(document.activeElement as HTMLElement);
  const patch = (id: number, f: (s: Sec) => Sec) => setSecs(a => a.map(s => (s.id === id ? f(s) : s)));
  const setMeta = (m: Partial<Meta>) => setMetaS(x => ({ ...x, ...m }));
  const all = useMemo(() => [...secs, ...(notes.trim() ? [{ type: 'text', title: 'Analyst notes', text: notes, id: 999, on: true } as Sec] : [])], [secs, notes]);
  const pages = useMemo(() => paginate(all), [all]);
  const doc: DocSpec = { ...spec, title: meta.title, subtitle: meta.subtitle };
  const sheets = useMemo(() => buildSheets(doc, all.filter(s => s.on)), [all, meta.title, meta.subtitle]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }; window.addEventListener('keydown', k, true); return () => { window.removeEventListener('keydown', k, true); opener.current?.focus?.(); }; }, [close]);
  useEffect(() => { const el = prev.current; if (!el) return; const f = () => setScale(Math.min(1, (el.clientWidth - 48) / 794)); f(); const ro = new ResizeObserver(f); ro.observe(el); return () => ro.disconnect(); }, [view]);
  useEffect(() => { if (fmt === 'csv' || fmt === 'xlsx') setView('sheets'); else setView('pages'); }, [fmt]);
  const move = (i: number, d: number) => setSecs(a => { const b = [...a]; const j = i + d; if (j < 0 || j >= b.length) return a; [b[i], b[j]] = [b[j], b[i]]; return b; });
  const sheet = sheets[Math.min(sheetIdx, sheets.length - 1)];

  const run = async () => {
    setBusy(true);
    try {
      let name = '';
      if (fmt === 'csv') name = downloadCsv(sheet, doc);
      else if (fmt === 'xlsx') name = await downloadXlsx(sheets, doc);
      else { const nodes = Array.from(exp.current!.querySelectorAll<HTMLElement>('.doc-page')); name = fmt === 'pdf' ? await downloadPdf(nodes, doc) : await downloadPng(nodes, doc); }
      logAudit({ role: roleOf(role).name, level: role, action: 'Exported document', target: meta.title, reason: `${fmt.toUpperCase()} · ${name}` });
      toast('success', 'Downloaded', name);
    } catch (e) { toast('danger', 'Could not prepare the file', `${(e as Error).message}. Try another format.`); }
    setBusy(false);
  };
  const stepOn = (n: number) => (n <= (fmt ? 3 : 1) ? 'on' : '');
  const renderPages = (zoom: number, editable: boolean) => pages.map((fr, i) => (
    <div key={i} style={{ width: 794 * zoom, height: 1123 * zoom, margin: '0 auto 20px', flexShrink: 0 }}>
      <div style={{ transform: `scale(${zoom})`, transformOrigin: 'top left', width: 794, pointerEvents: editable ? 'auto' : 'none' }}>
        <DocPage n={i + 1} total={pages.length} frags={fr} meta={meta} doc={spec} setMeta={setMeta} patch={patch} first={i === 0} />
      </div>
    </div>));
  const hiddenPages: ReactNode = pages.map((fr, i) => <DocPage key={i} n={i + 1} total={pages.length} frags={fr} meta={meta} doc={spec} setMeta={() => undefined} patch={() => undefined} first={i === 0} />);

  return (
    <>
      <div className="app-studio-catcher" />
      <div className="app-studio" role="dialog" aria-modal="true" aria-labelledby="studio-title">
        <div className="studio-bar">
          <span className="kpi-icon"><FileText size={16} /></span>
          <div><div className="studio-title" id="studio-title">Document studio</div><div style={{ fontSize: 11, color: 'var(--app-text-faint)' }}>Branded to the Astrikos letter guide · {pages.length} page{pages.length > 1 ? 's' : ''} · {sheets.length} data sheets</div></div>
          <div className="studio-steps"><span className={stepOn(1)}><Check size={12} /> 1 · View</span><i className="sep" /><span className={stepOn(2)}><Pencil size={12} /> 2 · Edit</span><i className="sep" /><span className={stepOn(3)}><Download size={12} /> 3 · Download</span></div>
          <span style={{ flex: 1 }} />
          <button className="icon-btn sm" aria-label="Close studio" onClick={close}><X size={15} /></button>
        </div>
        <div className="studio-body">
          <div className="studio-preview" ref={prev}>
            <div className="studio-toolbar">
              <Segmented label="Preview" value={view} onChange={setView} options={[{ v: 'pages', label: 'Pages' }, { v: 'sheets', label: 'Sheets' }]} />
              <span className="studio-hint"><Pencil size={12} /> Click any heading, figure, paragraph or table cell to edit. Edits flow into every format.</span>
            </div>
            {view === 'pages' ? renderPages(scale, true) : (
              <div className="sheet-view">
                <div className="sheet-scroll"><table className="sheet-grid"><thead><tr><th className="rn" />{sheet.cols.map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
                  <tbody>{sheet.rows.map((r, i) => <tr key={i}><td className="rn">{i + 1}</td>{r.map((c, j) => <td key={j} className={typeof c === 'number' ? 'num' : ''}>{String(c)}</td>)}</tr>)}</tbody></table></div>
                <div className="sheet-tabs">{sheets.map((s, i) => <button key={s.name} className={i === sheetIdx ? 'on' : ''} onClick={() => setSheetIdx(i)}>{s.name}</button>)}</div>
              </div>)}
          </div>
          <aside className="studio-side">
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}><span className="kpi-sec-title">Document</span><button className="app-ghost-btn btn-sm" onClick={() => { setSecs(init()); setMetaS(initMeta); setNotes(''); }}><RotateCcw size={11} /> Reset edits</button></div>
            <div className="app-field"><label className="app-label" htmlFor="sd-t">Title</label><input id="sd-t" className="app-input" value={meta.title} onChange={e => setMeta({ title: e.target.value })} /></div>
            <div className="app-field"><label className="app-label" htmlFor="sd-s">Subtitle</label><input id="sd-s" className="app-input" value={meta.subtitle} onChange={e => setMeta({ subtitle: e.target.value })} /></div>
            <div className="app-field"><label className="app-label" htmlFor="sd-f">Prepared for</label><input id="sd-f" className="app-input" value={meta.prepFor} onChange={e => setMeta({ prepFor: e.target.value })} /></div>
            <div className="kpi-sec-title" style={{ marginTop: 6 }}>Sections</div>
            {secs.map((s, i) => (
              <div key={s.id} className="studio-sec-row" style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '6px 8px' }}>
                <input type="checkbox" checked={s.on} aria-label={`Include ${s.title}`} onChange={() => patch(s.id, x => ({ ...x, on: !x.on }))} />
                <span className="studio-sec-name" title={s.title}>{s.title}</span><span style={{ fontSize: 9.5, color: 'var(--app-text-faint)', textTransform: 'uppercase' }}>{s.type}</span>
                <button className="studio-sec-mini" disabled={i === 0} aria-label="Move up" onClick={() => move(i, -1)}><ArrowUp size={12} /></button>
                <button className="studio-sec-mini" disabled={i === secs.length - 1} aria-label="Move down" onClick={() => move(i, 1)}><ArrowDown size={12} /></button>
              </div>))}
            <div className="app-field"><label className="app-label" htmlFor="sd-n">Analyst notes</label><textarea id="sd-n" className="app-textarea" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Added as a text section at the end" /></div>
            <div className="kpi-sec-title" style={{ marginTop: 6 }}>Format</div>
            <Segmented label="Format" value={fmt} onChange={setFmt} options={[{ v: 'pdf', label: 'PDF' }, { v: 'xlsx', label: 'Excel' }, { v: 'csv', label: 'CSV' }, { v: 'png', label: 'PNG' }]} />
            <div className="kpi-note" style={{ margin: 0 }}>{FMT_DESC[fmt]} File: <span className="mono">{fileName(doc, fmt, fmt === 'csv' ? sheet?.name : undefined)}</span></div>
            <button className="app-primary-btn btn-lg" disabled={busy} onClick={run} style={{ width: '100%' }}>{busy ? <><span className="app-spinner" /> Preparing {fmt.toUpperCase()}…</> : <><Download size={15} /> Download {fmt === 'xlsx' ? 'Excel' : fmt.toUpperCase()}</>}</button>
            <div className="kpi-note" style={{ margin: 0 }}><Check size={10} style={{ verticalAlign: -1 }} /> Logged to the audit trail when downloaded.</div>
          </aside>
        </div>
      </div>
      <div ref={exp} aria-hidden="true" style={{ position: 'fixed', left: -12000, top: 0, width: 794 }}>{hiddenPages}</div>
    </>
  );
}
