import { useState } from 'react';
import { Check, ShieldCheck, Sparkles, X } from 'lucide-react';
import { Bar, Chip } from './ui';
import type { Advisory } from '../data/types';
import type { AiMeta } from '../lib/aimeta';

const verdictTone = { Recommended: 'success', Rejected: 'neutral', Baseline: 'info' } as const;

/** "How the AI reached this advisory": model, confidence build-up, options compared, a what-if control and guardrails. */
export function AiReasoning({ meta, adv }: { meta: AiMeta; adv?: Advisory }) {
  const w = meta.whatIf; const [v, setV] = useState(w?.start ?? 0); const res = w ? w.out(v) : null;
  const rec = meta.model.record; const pct = Math.round((rec.ok / rec.n) * 100); const conf = adv?.conf ?? 0;
  return (
    <section className="uc-sec ai-sec" aria-label="How the AI reached this advisory">
      <div className="uc-sec-head"><span className="ai-badge"><Sparkles size={13} /></span><h3 className="uc-sec-title">How the AI reached this advisory</h3><span style={{ flex: 1 }} /><Chip tone="ai">Advisory only</Chip></div>

      <div className="uc-grid2">
        <div className="ai-card">
          <div className="ai-h">Model</div>
          <div className="ai-model-name">{meta.model.name}</div>
          <div className="ai-sub">{meta.model.kind}</div>
          <div className="ai-h" style={{ marginTop: 8 }}>Inputs read live</div>
          <ul className="ai-inputs">{meta.model.inputs.map(i => <li key={i}><Check size={11} /> {i}</li>)}</ul>
          <div className="ai-h" style={{ marginTop: 8 }}>Track record</div>
          <div className="ai-record"><b className="astk-numeric">{pct}%</b><span>{rec.ok} of {rec.n} {rec.family.toLowerCase()} predictions confirmed by verified outcomes · refreshed {meta.model.refresh}</span></div>
          <Bar value={pct} tone={pct >= 85 ? 'success' : 'warning'} />
        </div>

        <div className="ai-card">
          <div className="ai-h">How the {conf}% confidence is built</div>
          <div className="ai-conf">{meta.confidence.map(c => (
            <div key={c.name} className="ai-conf-row"><div><b>{c.name}</b><span>{c.note}</span></div><b className="astk-numeric">{c.v}%</b><Bar value={c.v} tone="accent" /></div>))}</div>
          <div className="ai-conf-total"><span>Combined confidence (mean of the four)</span><b className="astk-numeric">{conf}%</b></div>
        </div>
      </div>

      <div className="ai-h" style={{ marginTop: 4 }}>Options the AI compared</div>
      <div className="table-wrap"><table className="app-table compact ai-opts">
        <thead><tr><th>Option</th><th>Expected outcome</th><th>Risk</th><th>Cost</th><th>Verdict</th></tr></thead>
        <tbody>{meta.options.map(o => (
          <tr key={o.name} className={o.verdict === 'Recommended' ? 'is-rec' : ''}>
            <td><b>{o.name}</b><div className="cell-sub">{o.why}</div></td><td>{o.outcome}</td><td>{o.risk}</td><td>{o.cost}</td>
            <td><Chip tone={verdictTone[o.verdict]}>{o.verdict === 'Recommended' ? <Check size={10} /> : o.verdict === 'Rejected' ? <X size={10} /> : null} {o.verdict}</Chip></td></tr>))}</tbody></table></div>

      <div className="uc-grid2">
        <div className="ai-card">
          <div className="ai-h">What if…</div>
          {w && res ? (<>
            <label htmlFor={`wi-${meta.model.name}`} className="ai-wi-label">{w.label} <b className="astk-numeric">{w.step < 1 ? v.toFixed(1) : v} {w.unit}</b></label>
            <input id={`wi-${meta.model.name}`} className="uc-slider" type="range" min={w.min} max={w.max} step={w.step} value={v} onChange={e => setV(Number(e.target.value))} aria-valuetext={`${v} ${w.unit}`} />
            <div className="ai-wi-out" role="status" aria-live="polite"><b>{res.head}</b><span>{res.sub}</span></div>
            <Bar value={res.risk} tone={res.risk >= 50 ? 'danger' : res.risk >= 20 ? 'warning' : 'success'} />
          </>) : <p className="ai-sub" style={{ margin: 0 }}>{meta.whatIfNote}</p>}
        </div>
        <div className="ai-card">
          <div className="ai-h"><ShieldCheck size={12} style={{ verticalAlign: -2 }} /> Guardrails</div>
          <ul className="ai-guard">{meta.guard.map(g => <li key={g}>{g}</li>)}</ul>
        </div>
      </div>
    </section>
  );
}
