import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowUp, Sparkles, X } from 'lucide-react';
import { Chip } from './ui';
import { roleScore } from './Advisory';
import { openFor, useStore, escalateTo, canApprove } from '../store';
import { ASSETS, assetReadings, fmtDec, fmtInt, SPS } from '../data/sim';
import { roleOf } from '../data/types';
import { pageMeta } from '../pages/meta';
import { useKCtx, useTse, useTwin } from '../lib/hooks';
import { UCS, detailOf, priorityOf } from '../lib/usecases';
import { STAGES } from './ui';
import { KPI_CFG, ALL_KPIS, FC_N, findCrossing, resolveKpi, scopeCfg, seriesFor, thresholdText } from '../lib/kpis';

interface Msg { who: 'user' | 'ai'; text: string; links?: { label: string; adv?: string; kpi?: string }[] }
const NAMES: Record<string, string> = { hub: 'Navigation Hub', diag: 'Asset Diagnostic Matrix', twin: 'Hydraulic Twin Simulator', stp: 'STP Process Optimisation', tse: 'TSE Network & Irrigation Balance', gov: 'Governance & Audit Trail', exec: 'Executive & Energy' };

export function ChatDrawer() {
  const open = useStore(s => s.chatOpen); const toggle = useStore(s => s.toggleChat);
  const page = useStore(s => s.page); const advisories = useStore(s => s.advisories); const sector = useStore(s => s.sector); const role = useStore(s => s.role);
  const openAdv = useStore(s => s.openAdv); const openKpi = useStore(s => s.openKpi); const plant = useStore(s => s.stpPlant); const audit = useStore(s => s.audit);
  const ctx = useKCtx(); const twin = useTwin(); const tse = useTse();
  const [msgs, setMsgs] = useState<Msg[]>([]); const [q, setQ] = useState(''); const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null); const input = useRef<HTMLInputElement>(null);
  const meta = pageMeta(page);
  useEffect(() => { if (open) input.current?.focus(); }, [open]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs, busy, open]);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape' && !useStore.getState().studio && !document.querySelector('.app-modal-backdrop')) toggle(false); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [open, toggle]);

  const kpis = useMemo(() => (page === 'stp' ? ALL_KPIS(plant).filter(k => k.page === 'stp') : KPI_CFG.filter(k => k.page === page)).map(c => resolveKpi(scopeCfg(c, role), ctx)), [page, ctx, plant, role]);
  const items = useMemo(() => openFor(advisories, page, sector, role).sort((a, b) => roleScore(b, role) - roleScore(a, role)), [advisories, page, sector, role]);

  const answer = (raw: string): Msg => {
    const t = raw.toLowerCase();
    const link = (a: typeof items[number]) => ({ label: `${a.sev} · ${a.id}`, adv: a.id });
    const fcLines = () => kpis.map(k => { const s = seriesFor(k.cfg, k.value); const c = findCrossing(k.cfg, s.fc, k.status); return c ? `• ${k.cfg.label}: ${k.main} ${k.unit} now, forecast ${fmtDec(s.fc[FC_N - 1], k.cfg.dec)} in 72 h, crossing ${c.level} in about ${c.hours} h.` : null; }).filter(Boolean) as string[];

    // AI use cases (same advisories, models and lifecycle as the rest of the console)
    const ucMatch = /balanc|stp output|reallocat|shortfall|short zone|plant-to-irrigation/.test(t) ? 'balance' : /blockage|blocked|dr-s-14|jetting/.test(t) ? 'blockage' : /pump failure|remaining useful|\brul\b|bearing/.test(t) ? 'pump' : /aeration|blower|dissolved oxygen|do setpoint/.test(t) ? 'stp' : /et0|et₀|evapotrans|irrigation schedul|weather-adjust/.test(t) ? 'irrigation' : /restriction|pressure anomal|ch-08|downstream pressure/.test(t) ? 'tse-anomaly' : /use case|use-case/.test(t) ? 'list' : null;
    if (ucMatch === 'list') return { who: 'ai', text: `Six AI use cases:\n${UCS.map(u => { const a = advisories.find(x => x.id === u.advId); return `${u.n}. ${u.title} · ${priorityOf(a)} · ${detailOf(u.id, twin.current, tse).headline}${a ? ` · ${a.status === 'rejected' ? 'Rejected' : a.status === 'cleared' ? 'No shortfall' : STAGES[a.stage]}` : ''}`; }).join('\n')}`, links: UCS.map(u => ({ label: u.short, adv: u.advId })) };
    if (ucMatch) {
      const u = UCS.find(x => x.id === ucMatch)!; const a = advisories.find(x => x.id === u.advId); const d = detailOf(u.id, twin.current, tse);
      const bal = u.id === 'balance' ? ` STP output is set to ${tse.out}% of nominal; ${tse.before.filter(z => z.cover < 95).length} zones are below 95% coverage (${tse.before.filter(z => z.cover < 95).map(z => `${z.id} ${Math.round(z.cover)}%`).join(', ') || 'none'}). ${tse.applied ? 'The approved reallocation is in effect.' : 'The reallocation plan has not been approved yet.'}` : '';
      return { who: 'ai', text: `${u.title}: ${d.headline}.${bal}\n${d.obs.text}\nTop cause: ${d.factors[0].name} (${d.factors[0].pct}%).${a ? `\nAdvisory ${a.id} (${priorityOf(a)}) is at ${a.status === 'rejected' ? 'Rejected' : a.status === 'cleared' ? 'No shortfall' : STAGES[a.stage]}, routed to ${roleOf(a.routedTo).name}; minimum approver ${roleOf(a.level).name}. Solution: ${a.solution}` : ''}`, links: a ? [{ label: `${a.sev} · ${a.id}`, adv: a.id }] : undefined };
    }
    // asset / station mention
    const asset = ASSETS.find(a => { const n = a.name.toLowerCase().replace(/ ps$| stp$/, ''); return n.length > 4 && t.includes(n); }) ?? ASSETS.find(a => t.includes(a.id.toLowerCase()));
    const eq = !asset && /p2|p3|p1|pump p/.test(t) ? undefined : undefined; void eq;
    if (asset) {
      const r = assetReadings(asset, ctx.tick); const adv = advisories.find(x => x.assetId === asset.id && x.status === 'open' && x.stage < 4);
      return { who: 'ai', text: `${asset.name} (${asset.id}) is ${asset.status}${asset.risk ? ' with AI-predicted risk' : ''}. Live readings: ${r.readings.slice(0, 4).map(x => `${x.label} ${x.value} ${x.unit ?? ''}`.trim()).join('; ')}.${adv ? `\n\nOpen advisory ${adv.id} (${adv.sev}, ${STAGES[adv.stage]}): ${adv.diagnosis} Recommended: ${adv.solution} Confidence ${adv.conf}%. Minimum approver: ${roleOf(adv.level).name}.` : '\n\nNo open advisory for this asset.'}`, links: adv ? [link(adv)] : undefined };
    }
    // KPI mention
    const kpi = kpis.find(k => { const w = k.cfg.label.toLowerCase().split(/[^a-z0-9]+/).filter(x => x.length > 3); return w.filter(x => t.includes(x)).length >= 2; });
    if (kpi) {
      const s = seriesFor(kpi.cfg, kpi.value); const c = findCrossing(kpi.cfg, s.fc, kpi.status);
      return { who: 'ai', text: `${kpi.cfg.label} is ${kpi.main} ${kpi.unit} (${kpi.status.toUpperCase()}). ${thresholdText(kpi.cfg)}.\nMeasures: ${kpi.cfg.measures}\nForecast in 72 h: ${fmtDec(s.fc[FC_N - 1], kpi.cfg.dec)}${c ? `, crossing ${c.level} in about ${c.hours} h` : ', staying within its current band'}.${kpi.status !== 'normal' || c ? `\nWhy: ${kpi.cfg.adv.why.join(' ')}\nRecommended: ${kpi.cfg.adv.steps.map((x, i) => `${i + 1}. ${x.text} (${roleOf(x.level).short})`).join(' ')}` : ''}`, links: [{ label: 'Open KPI detail', kpi: kpi.cfg.id }] };
    }
    if (/approv|who can|escalat|level|permission|clearance/.test(t)) {
      const top = items[0];
      return { who: 'ai', text: `You are viewing as ${roleOf(role).name} (${roleOf(role).short}). You can approve actions up to ${roleOf(role).short}; above that only escalation to the next role is enabled. Approval chain: Operator (L1) → Supervisor (L2) → Plant Manager (L3) → Director (L4). Examples: L1 routine pump rotation, L2 pre-draining a wet well, L3 tanker deployment or schedule changes, L4 network-wide or high-cost actions.${top ? `\n\nTop item on this page: ${top.id} ${top.asset} needs ${roleOf(top.level).name}. ${canApprove(role, top) ? 'You can approve it.' : `You can escalate it to ${roleOf(escalateTo(role, top) ?? 4).name}.`}` : ''}`, links: top ? [link(top)] : undefined };
    }
    if (/forecast|predict|next 48|next 72|worsen|trend/.test(t)) {
      const l = fcLines();
      return { who: 'ai', text: l.length ? `Forecast crossings on ${NAMES[page]}:\n${l.join('\n')}` : `No KPI on ${NAMES[page]} is forecast to cross a threshold in the next 72 h.` };
    }
    if (/critical|urgent|attention|priorit|worst|first|waiting|what needs|right now/.test(t)) {
      const top = items.slice(0, 3);
      return { who: 'ai', text: top.length ? `Top ${top.length} items for ${roleOf(role).name} on ${NAMES[page]}:\n${top.map((a, i) => `${i + 1}. ${a.sev} · ${a.asset}: SCADA "${a.scada}". Diagnosis: ${a.diagnosis} Solution: ${a.solution} (${a.conf}% confidence, approver ${roleOf(a.level).short}, ${STAGES[a.stage]})`).join('\n')}` : 'Nothing needs attention on this page for the current filter.', links: top.map(link) };
    }
    if (page === 'twin' && /overflow|plan|scenario|rain|storm|risk/.test(t)) {
      const b = twin.before, a = twin.after;
      return { who: 'ai', text: `Scenario: ${twin.before.rows.length} stations modelled. ${b.atRisk.length} at overflow risk${b.first ? `, first ${b.first.name} in ${fmtDec(b.firstHours ?? 0, 1)} h` : ''}: ${b.atRisk.map(r => `${r.name} ${r.risk}%`).join(', ') || 'none'}. Blockage: ${b.blockHigh} segments above 70%. Storm-ready ${b.ready}/15, spare pumping capacity ${fmtDec(b.spare, 0)}%.\nPlan (${twin.plan.length} actions) would leave ${a.atRisk.length} stations at risk. Operators carry it out in SCADA after approval.` };
    }
    if (/saving|cost|energy|aed|tariff/.test(t)) {
      return { who: 'ai', text: 'Energy cost uses a tariff of AED 0.30/kWh. AI-attributed savings count only approved and SCADA-verified advisories: avoided breakdowns (AED 85,000 each), avoided overflows (AED 180,000 each) and energy saved. Open the KPI cards on the Executive page for the breakdown.', links: [{ label: 'Open savings KPI', kpi: 'exe.savings' }] };
    }
    if (/hello|hi\b|help|what can/.test(t)) return { who: 'ai', text: `I answer questions about the data on screen (${NAMES[page]}): KPIs and their forecasts, SCADA alarms with the AI diagnosis, assets, and who can approve what. Try: ${meta.chips.slice(0, 3).join(' · ')}` };
    // default: summary
    const bad = kpis.filter(k => k.status !== 'normal');
    return { who: 'ai', text: `${NAMES[page]}: ${kpis.length} KPIs, ${kpis.length - bad.length} normal${bad.length ? `, ${bad.length} need attention: ${bad.map(k => `${k.cfg.label} ${k.main} ${k.unit} (${k.status})`).join('; ')}` : ''}. ${items.length} open advisories${items[0] ? `; first is ${items[0].sev} ${items[0].asset}: ${items[0].solution}` : ''}.\n${page === 'gov' ? `Latest audit entry: ${audit[0]?.action} · ${audit[0]?.target}.` : ''}`, links: items.slice(0, 2).map(link) };
  };

  const send = (text: string) => {
    const v = text.trim(); if (!v || busy) return;
    setMsgs(m => [...m, { who: 'user', text: v }]); setQ(''); setBusy(true);
    setTimeout(() => { setMsgs(m => [...m, answer(v)]); setBusy(false); }, 450);
  };
  void fmtInt; void SPS;
  if (!open) return null;
  return (
    <>
      <div className="app-drawer-catcher" onMouseDown={() => toggle(false)} />
      <aside className="app-drawer" role="dialog" aria-modal="true" aria-labelledby="chat-title" tabIndex={-1}>
        <div className="app-drawer-head">
          <span className="kpi-icon is-ai"><Sparkles size={16} /></span>
          <div className="app-drawer-titles"><h2 className="app-drawer-title" id="chat-title">AI Advisory</h2><div className="app-drawer-sub">Answering about: {NAMES[page]}</div></div>
          <button className="icon-btn sm" aria-label="Close" onClick={() => toggle(false)}><X size={15} /></button>
        </div>
        <div className="app-drawer-body" style={{ gap: 12 }}>
          <div className="callout callout-advisory"><span className="callout-icon"><Sparkles size={14} /></span><div className="callout-body">Rules-based assistant. It answers from the data on this page and never changes anything in SCADA. Viewing as <b>{roleOf(role).name}</b>.</div></div>
          {msgs.length === 0 && <div><div className="kpi-sec-title" style={{ marginBottom: 8 }}>Try asking</div><div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>{meta.chips.map(c => <button key={c} className="app-control-btn btn-md" style={{ justifyContent: 'flex-start' }} onClick={() => send(c)}>{c}</button>)}</div></div>}
          {msgs.map((m, i) => (
            <div key={i} style={{ alignSelf: m.who === 'user' ? 'flex-end' : 'stretch', maxWidth: m.who === 'user' ? '86%' : '100%' }}>
              {m.who === 'user' ? <div className="chat-user">{m.text}</div> : (
                <div className="kpi-advisory" style={{ padding: '10px 12px' }}>
                  <div className="kpi-advisory-eyebrow"><Sparkles size={11} /> AI Advisory<span className="kpi-advisory-engine">rules-based · from data on screen</span></div>
                  <div style={{ fontSize: 12.5, lineHeight: 1.55, whiteSpace: 'pre-wrap' }}>{m.text}</div>
                  {m.links && m.links.length > 0 && <div className="btn-row" style={{ marginTop: 8 }}>{m.links.map(l => <button key={l.label} className="app-ai-btn" onClick={() => { if (l.adv) openAdv(l.adv); else if (l.kpi) openKpi(l.kpi, plant); }}>{l.label}</button>)}</div>}
                </div>)}
            </div>))}
          {busy && <div className="kpi-note"><span className="app-spinner" style={{ verticalAlign: -4, marginRight: 6 }} />Reading the data on screen…</div>}
          <div ref={end} />
        </div>
        <form className="app-drawer-foot" style={{ flexWrap: 'nowrap' }} onSubmit={e => { e.preventDefault(); send(q); }}>
          <input ref={input} className="app-input" aria-label="Ask about the data on this page" placeholder={`Ask about ${meta.short.toLowerCase()}…`} value={q} onChange={e => setQ(e.target.value)} />
          <button className="icon-btn" type="submit" aria-label="Send" disabled={!q.trim() || busy}><ArrowUp size={15} /></button>
        </form>
        <div style={{ display: 'none' }}><Chip>x</Chip></div>
      </aside>
    </>
  );
}
