import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ChevronLeft, ChevronRight, Download, Sparkles, X, Pause, Radio, ArrowRight } from 'lucide-react';
import { ActionBar, Bar, Chip, Countdown, LevelChip, RoutedLine, SevChip, Stepper } from './ui';
import { openFor, useStore } from '../store';
import { fmtDT, fmtInt } from '../data/sim';
import { isMine } from '../lib/scope';
import { roleOf, type Advisory, type Level, type PageId } from '../data/types';
import type { DocSpec } from '../lib/doc';
import { ucOfAdv } from '../lib/usecases';

const REF = Date.now();
/** Ordering per role. Operator: newest first. Supervisor, Plant Manager, Director: items waiting for their own level first. */
export function roleScore(a: Advisory, role: Level): number {
  const sev = a.sev === 'S1' ? 30 : a.sev === 'S2' ? 20 : 10; const waiting = a.status === 'open' && a.stage < 2;
  let s = sev;
  if (role === 1) s = (isMine(a) ? 100000 : 0) + (a.created - REF) / 60000; // own cluster first, then newest first
  if (role === 2) s += (waiting && a.routedTo === 2 ? 1000 : 0) + (a.level <= 2 ? 50 : 0);
  if (role === 3) s += (waiting && a.routedTo === 3 ? 1000 : 0) + (a.cost ?? 0) / 2000 + (a.level === 3 ? 50 : 0);
  if (role === 4) s += (waiting && (a.routedTo === 4 || a.level === 4) ? 1000 : 0) + (a.cost ?? 0) / 3000 + (['Outcomes', 'Energy'].includes(a.category) ? 60 : 0);
  if (a.stage >= 2) s -= 500;
  return s;
}
/** Director's Attention required: Critical items and outcomes only. */
export const directorItem = (a: Advisory) => a.sev === 'S1' || ['Outcomes', 'Energy'].includes(a.category);

/* ---------- Attention required strip ---------- */
export function AttentionStrip({ page }: { page: PageId }) {
  const advisories = useStore(s => s.advisories); const sector = useStore(s => s.sector); const role = useStore(s => s.role); const openAdv = useStore(s => s.openAdv);
  const items = useMemo(() => openFor(advisories, page, sector, role).filter(a => role !== 4 || directorItem(a)).sort((a, b) => roleScore(b, role) - roleScore(a, role)).slice(0, 6), [advisories, page, sector, role]);
  const [i, setI] = useState(0); const [paused, setPaused] = useState(false); const hold = useRef(false);
  const n = items.length;
  useEffect(() => { setI(0); }, [page, sector, role]);
  useEffect(() => { if (n < 2) return; const t = setInterval(() => { if (!paused && !hold.current) setI(x => (x + 1) % n); }, 6000); return () => clearInterval(t); }, [n, paused]);
  const idx = n ? i % n : 0; const a = items[idx];
  const go = (d: number) => setI(x => (x + d + n) % n);
  if (!a) return (
    <section className="astk-panel" aria-label="Attention required"><div className="panel-head" style={{ marginBottom: 0 }}><div><div className="astk-eyebrow">Attention required</div><h3 className="panel-title">{role === 4 ? 'No Critical items or outcomes need your attention on this page' : role === 1 ? 'Nothing needs attention on this page' : 'Nothing needs attention on this page for the current filter'}</h3></div><Chip tone="success">All clear</Chip></div></section>
  );
  const tone = a.sev === 'S1' ? 'danger' : a.sev === 'S2' ? 'warning' : 'info';
  const pendingEsc = a.sev === 'S1' && a.stage < 2 && a.escalateAt && a.routedTo < 4;
  return (
    <section className={`ax-strip axt-${tone === 'info' ? 'advisory' : tone}`} aria-label="Attention required" aria-roledescription="carousel"
      onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)} onFocus={() => { hold.current = true; }} onBlur={() => { hold.current = false; }}>
      <div className="ax-strip-head">
        <span className="ax-strip-brand"><AlertTriangle size={14} /> Attention required</span>
        <span className="ax-strip-text" style={{ color: 'var(--app-text-muted)', fontSize: 12 }}>{n} item{n > 1 ? 's' : ''} · {role === 1 ? 'your cluster first, newest first' : role === 4 ? 'Critical items and outcomes' : role === 2 ? 'waiting for L2 first' : 'waiting for L3 first'} · rotates every 6 s{paused ? ' · paused' : ''}</span>
        {paused && <Pause size={12} className="tone-faint" />}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button className="icon-btn sm" aria-label="Previous item" onClick={() => go(-1)}><ChevronLeft size={14} /></button>
          <span className="mono" style={{ minWidth: 34, textAlign: 'center' }}>{idx + 1}/{n}</span>
          <button className="icon-btn sm" aria-label="Next item" onClick={() => go(1)}><ChevronRight size={14} /></button>
        </div>
      </div>
      <div role="group" aria-roledescription="slide" aria-label={`${idx + 1} of ${n}`} className="ax-slide" key={a.id} tabIndex={0}
        onClick={() => openAdv(a.id)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openAdv(a.id); } }}>
        <div className="ax-col ax-c1">
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}><SevChip sev={a.sev} /><b className="ax-asset">{a.asset}</b></div>
          <div className="ax-lbl"><Radio size={11} /> SCADA alarm{a.alarmAt ? ` · ${a.alarmAt}` : ''}</div>
          <div className="ax-alarm mono">{a.scada}</div>
        </div>
        <div className="ax-col ax-c2">
          <div className="ax-lbl"><Sparkles size={11} /> AI diagnosis</div>
          <div className="ax-txt">{a.diagnosis}</div>
          <div className="ax-lbl" style={{ marginTop: 6 }}>Solution</div>
          <div className="ax-txt" style={{ color: 'var(--app-text)', fontWeight: 700 }}>{a.solution}</div>
        </div>
        <div className="ax-col ax-c3">
          <div className="ax-conf"><span className="astk-numeric">{a.conf}%</span><small>confidence</small></div>
          <Bar value={a.conf} tone="accent" />
          <div style={{ marginTop: 8 }}><LevelChip level={a.level} /></div>
          {pendingEsc && <div style={{ fontSize: 10.5, color: 'var(--app-danger)', marginTop: 6 }}>Auto-escalates to {roleOf((a.routedTo + 1) as Level).short} in <Countdown until={a.escalateAt!} /></div>}
        </div>
        <div className="ax-foot"><Stepper stage={a.stage} compact /><span className="link-btn" style={{ fontSize: 11, display: 'inline-flex', alignItems: 'center', gap: 4 }}>Open full advisory <ArrowRight size={12} /></span></div>
      </div>
      <div className="ax-dots" role="tablist" aria-label="Choose item">{items.map((x, k) => <button key={x.id} role="tab" aria-selected={k === idx} aria-label={`${x.sev} ${x.asset}`} className={k === idx ? 'on' : ''} onClick={() => setI(k)} />)}</div>
    </section>
  );
}

/* ---------- Full advisory drawer ---------- */
export function AdvisoryDrawer() {
  const id = useStore(s => s.advOpen); const close = useStore(s => s.closeAdv);
  const a = useStore(s => s.advisories.find(x => x.id === s.advOpen));
  const audit = useStore(s => s.audit); const openStudio = useStore(s => s.openStudio); const openUc = useStore(s => s.openUc);
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    if (!id) return; titleRef.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !useStore.getState().studio && !document.querySelector('.app-modal-backdrop')) close(); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [id, close]);
  if (!id || !a) return null;
  const log = audit.filter(e => e.advId === a.id);
  const download = () => {
    const spec: DocSpec = {
      product: 'Water Infrastructure Intelligence', title: `${a.id} · ${a.asset}`, slug: `dubai-municipality_${a.id}`, subtitle: a.solution,
      filters: [{ k: 'Severity', v: a.sev }, { k: 'Min approval', v: roleOf(a.level).short }],
      sections: [
        { type: 'kpis', title: 'Summary', items: [{ v: a.sev, l: 'Severity' }, { v: `${a.conf}%`, l: 'Confidence' }, { v: roleOf(a.level).short, l: 'Minimum approval' }, { v: a.status === 'rejected' ? 'Rejected' : ['Detected', 'Solution ready', 'Approved', 'In progress', 'Verified'][a.stage], l: 'Lifecycle' }] },
        { type: 'kv', title: 'SCADA alarm', rows: [['Alarm', a.scada], ['Time', a.alarmAt || '—'], ['Asset', a.asset]] },
        { type: 'ai', title: 'AI advisory', lead: a.diagnosis, bullets: [`Prediction: ${a.prediction}`, ...a.evidence.map(e => `Evidence: ${e}`), `Impact if no action: ${a.impact}`, ...a.steps.map((s, i) => `Step ${i + 1}: ${s.text} (${s.owner}; min approval ${roleOf(s.level).short})`)] },
        { type: 'table', title: 'Audit trail', cols: ['Time', 'Role', 'Action', 'Reason'], rows: log.map(e => [fmtDT(e.t), e.role, e.action, e.reason]) },
      ],
    };
    openStudio(spec);
  };
  return (
    <>
      <div className="app-drawer-catcher" onMouseDown={close} />
      <aside className="app-drawer kpi-drawer" role="dialog" aria-modal="true" aria-labelledby="adv-title" tabIndex={-1}>
        <div className="app-drawer-head">
          <SevChip sev={a.sev} />
          <div className="app-drawer-titles"><h2 className="app-drawer-title" id="adv-title" tabIndex={-1} ref={titleRef}>{a.asset}</h2><div className="app-drawer-sub"><span className="mono">{a.id}</span> · {a.category}</div></div>
          {ucOfAdv(a.id) && <button className="app-ai-btn" onClick={() => openUc(ucOfAdv(a.id)!.id)}>Use-case view <ArrowRight size={11} /></button>}
          <button className="app-control-btn btn-sm" onClick={download}><Download size={13} /> Download</button>
          <button className="icon-btn sm" aria-label="Close" onClick={close}><X size={15} /></button>
        </div>
        <div className="app-drawer-body">
          <Stepper stage={a.stage} rejected={a.status === 'rejected'} />
          <RoutedLine a={a} />
          <div className="kpi-well"><h4 className="kpi-sec-title" style={{ display: 'flex', gap: 6, alignItems: 'center' }}><Radio size={11} /> SCADA alarm {a.alarmAt && `· ${a.alarmAt}`}</h4><div className="mono" style={{ marginTop: 6, color: 'var(--app-text)' }}>{a.scada}</div><div className="kpi-note">Detected and alarmed by SCADA. The platform does not control plant; it diagnoses and advises.</div></div>
          <div className="kpi-advisory">
            <div className="kpi-advisory-eyebrow"><Sparkles size={12} /> AI advisory<span className="kpi-advisory-engine">{a.engine}</span></div>
            <h4 className="kpi-sec-title" style={{ marginTop: 0 }}>Diagnosis</h4>
            <p className="kpi-advisory-headline">{a.diagnosis}</p>
            <h4 className="kpi-sec-title">Prediction</h4>
            <p style={{ margin: 0, fontSize: 12.5, lineHeight: 1.5 }}>{a.prediction}</p>
            <h4 className="kpi-sec-title">Why (evidence)</h4>
            <ul className="kpi-drivers">{a.evidence.map(e => <li key={e}>{e}</li>)}</ul>
            <h4 className="kpi-sec-title">Confidence</h4>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}><b className="astk-numeric" style={{ fontFamily: 'Lexend Deca' }}>{a.conf}%</b><div style={{ flex: 1 }}><Bar value={a.conf} tone="accent" /></div></div>
            <h4 className="kpi-sec-title">Impact if no action is taken</h4>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--app-text-muted)', lineHeight: 1.5 }}>{a.impact}{a.cost && !a.impact.includes('AED') ? ` Exposure: AED ${fmtInt(a.cost)}.` : ''}</p>
            <h4 className="kpi-sec-title">Recommended solution</h4>
            <p style={{ margin: '0 0 8px', fontSize: 12.5, fontWeight: 700 }}>{a.solution}</p>
            <ol className="kpi-recs">{a.steps.map(s => <li key={s.text} className="kpi-rec"><div className="kpi-rec-text">{s.text}<div className="kpi-rec-meta"><span>Owner: {s.owner}</span><LevelChip level={s.level} /></div></div></li>)}</ol>
          </div>
          <div><h4 className="kpi-sec-title" style={{ marginBottom: 8 }}>Decision</h4><ActionBar adv={a} /></div>
          <div><h4 className="kpi-sec-title" style={{ marginBottom: 6 }}>Audit trail for this advisory</h4>
            {log.length === 0 ? <div className="kpi-note">No decisions yet. Every approval, escalation and rejection is logged here.</div> :
              <ul className="timeline" style={{ padding: '4px 0', maxHeight: 220 }}>{log.map(e => <li key={e.id}><span className="tl-dot" /><div><div className="tl-text"><b>{e.action}</b> · {e.role}</div><div className="tl-meta">{fmtDT(e.t)} · {e.reason}</div></div></li>)}</ul>}</div>
          <div className="kpi-note">A person decides; approved changes are made by crews and operators in SCADA and verified here.</div>
        </div>
      </aside>
    </>
  );
}
