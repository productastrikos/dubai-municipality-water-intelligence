import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, BellRing, Clock, Minimize2, Sparkles, X } from 'lucide-react';
import { ActionBar, Bar, Chip, Countdown, SevChip, useEvery } from './ui';
import { approverOf, awaiting, useStore } from '../store';
import { advVisible, isMine } from '../lib/scope';
import { ROLES, roleOf, type Advisory, type Level } from '../data/types';
import { ucOfAdv } from '../lib/usecases';
import { fmtInt } from '../data/sim';

const SNOOZE_MS = 10 * 60 * 1000;
const sevRank = { S1: 0, S2: 1, S3: 2 } as const;

/** Who is interrupted: the role that must decide now (minimum approval level, or the level it was escalated to),
 *  within that role's scope. The Director is only interrupted for Critical and L4 items. */
export const needsRole = (role: Level, a: Advisory) =>
  awaiting(a) && approverOf(a) === role && advVisible(role, a) && (role !== 4 || a.sev === 'S1' || a.level === 4) && (role !== 1 || isMine(a)); // the Operator is only interrupted for their own cluster

const firstSentence = (t: string) => t.split(/(?<=[.!?])\s/)[0];

export function ApprovalPopup() {
  const role = useStore(s => s.role); const advisories = useStore(s => s.advisories); const snooze = useStore(s => s.snooze); const page = useStore(s => s.page);
  const snoozeAdv = useStore(s => s.snoozeAdv); const toast = useStore(s => s.toast); const openAdv = useStore(s => s.openAdv); const openUc = useStore(s => s.openUc);
  const studio = useStore(s => s.studio);
  useEvery(15000);
  const bucket = Math.floor(Date.now() / 15000);
  const queue = useMemo(() => advisories.filter(a => needsRole(role, a) && !(snooze[a.id] > Date.now()))
    .sort((a, b) => sevRank[a.sev] - sevRank[b.sev] || (b.cost ?? 0) - (a.cost ?? 0) || b.created - a.created), [advisories, role, snooze, bucket]); // eslint-disable-line react-hooks/exhaustive-deps
  const [open, setOpen] = useState(false); const [notice, setNotice] = useState(false); const [focusId, setFocusId] = useState<string | null>(null);
  const prev = useRef<Set<string>>(new Set()); const roleRef = useRef(role); const box = useRef<HTMLDivElement>(null);

  // a notification appears on entering the console, on switching to the role, and whenever a new or escalated item arrives; clicking it opens the approval dialog
  useEffect(() => {
    if (roleRef.current !== role) { roleRef.current = role; prev.current = new Set(); }
    const hasNew = queue.some(a => !prev.current.has(a.id)); prev.current = new Set(queue.map(a => a.id));
    if (!queue.length) { setOpen(false); setNotice(false); } else if (hasNew) { setOpen(false); setNotice(true); }
  }, [queue, role]);
  useEffect(() => { if (!notice) return; const t = setTimeout(() => setNotice(false), 20000); return () => clearTimeout(t); }, [notice, queue.length]);

  const top = queue.find(a => a.id === focusId) ?? queue[0];
  const critical = !!top && top.sev === 'S1';
  const hidden = role === 1 && (page === 'gov' || page === 'exec'); // read-only pages for the Operator
  useEffect(() => { if (open && critical) box.current?.focus(); }, [open, critical, top?.id]);
  useEffect(() => {
    if (!open || !critical) return;
    const k = (e: KeyboardEvent) => { const s = useStore.getState(); if (e.key === 'Escape' && !document.querySelector('.app-modal-backdrop') && !s.kpiOpen && !s.advOpen && !s.ucOpen && !s.studio) setOpen(false); };
    window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
  }, [open, critical]);

  if (!top || hidden || studio) return null;
  const n = queue.length; const next = top.routedTo < 4 ? roleOf((top.routedTo + 1) as Level) : null;
  const uc = ucOfAdv(top.id);
  const viewFull = () => { setOpen(false); if (uc) openUc(uc.id); else openAdv(top.id); };
  const remind = () => { snoozeAdv(top.id, SNOOZE_MS); toast('info', `${top.id}: reminder in 10 minutes`, 'It returns to your queue then, or sooner if it is escalated.'); };

  if (!open && notice) {
    return (
      <div className={`ap-notice ${critical ? 'is-critical' : ''}`} role="alert">
        <button className="ap-notice-main" onClick={() => { setNotice(false); setOpen(true); }} aria-label={`${n} approvals waiting for ${roleOf(role).name}. Click to review`}>
          <span className="ap-bell"><BellRing size={15} /></span>
          <span className="ap-notice-text"><b>{n} approval{n > 1 ? 's' : ''} waiting for you · {roleOf(role).name} ({roleOf(role).short})</b>
            <span><SevChip sev={top.sev} /> <span className="mono">{top.id}</span> {top.asset}</span></span>
          <span className="ap-notice-cta">Click to review <ArrowRight size={12} /></span>
        </button>
        <button className="icon-btn sm" aria-label="Dismiss notification" onClick={() => setNotice(false)}><X size={14} /></button>
      </div>
    );
  }
  if (!open) {
    const anyCritical = queue.some(a => a.sev === 'S1');
    return <button className={`ap-pill ${anyCritical ? 'is-critical' : ''}`} onClick={() => setOpen(true)} aria-label={`${n} approvals waiting. Open`}><BellRing size={14} /> {n} approval{n > 1 ? 's' : ''} waiting</button>;
  }

  const card = (
    <div ref={box} tabIndex={-1} className={`ap-card ${critical ? 'ap-modal' : 'ap-corner'}`} role="dialog" aria-modal={critical} aria-label={`Approval needed: ${top.id}`}>
      <div className="ap-head">
        <span className="ap-bell"><BellRing size={14} /></span>
        <div className="ap-count"><b>{n} approval{n > 1 ? 's' : ''} waiting</b><span>for {roleOf(role).name} ({roleOf(role).short})</span></div>
        <button className="icon-btn sm" aria-label="Minimise" title="Minimise" onClick={() => setOpen(false)}><Minimize2 size={14} /></button>
      </div>

      <div className="ap-body">
        <div className="ap-title-row"><SevChip sev={top.sev} /><span className="mono ap-id">{top.id}</span><b className="ap-title">{top.asset}</b></div>
        <div className="ap-reason"><Sparkles size={12} className="tone-accent" /> <span>{firstSentence(top.diagnosis)}</span></div>
        <div className="ap-conf"><b className="astk-numeric">{top.conf}%</b><span>confidence</span><span style={{ flex: 1 }}><Bar value={top.conf} tone="accent" /></span></div>

        <div className="ap-sec">Recommended action</div>
        <ol className="kpi-recs ap-steps">{top.steps.map(s => <li key={s.text} className="kpi-rec"><div className="kpi-rec-text">{s.text}<div className="kpi-rec-meta"><span>Owner: {s.owner}</span><Chip tone="accent">{roleOf(s.level).short}</Chip></div></div></li>)}</ol>

        <div className="ap-sec">Expected impact</div>
        <div className="ap-impact">{top.impact}{top.cost && !top.impact.includes('AED') ? ` Exposure AED ${fmtInt(top.cost)}.` : ''}</div>

        <div className="ap-timer">
          <Clock size={12} />
          {top.sev === 'S1' && top.escalateAt && next ? <span>Auto-escalates to <b>{next.name}</b> in <Countdown until={top.escalateAt} /></span> : <span>No auto-escalation for this item.</span>}
        </div>
        <div className="ap-chain" aria-label="Approval chain">
          {ROLES.map((r, i) => (<span key={r.level} className="ap-chain-item">
            <span className={`ap-chain-chip ${r.level === role ? 'is-current' : ''} ${r.level === top.level ? 'is-min' : ''}`}>{r.short} {r.name}{r.level === top.level ? ' · min' : ''}</span>{i < 3 && <ArrowRight size={10} className="tone-faint" />}</span>))}
        </div>

        {n > 1 && (
          <div className="ap-queue" role="list" aria-label="Other approvals waiting">
            <div className="ap-sec" style={{ marginTop: 0 }}>Queue, most severe first</div>
            {queue.map((a, i) => (<button key={a.id} role="listitem" className={`ap-q-item ${a.id === top.id ? 'is-on' : ''}`} onClick={() => setFocusId(a.id)} aria-current={a.id === top.id}>
              <span className="ap-q-n">{i + 1}</span><SevChip sev={a.sev} /><span className="mono">{a.id}</span><span className="ap-q-t">{a.asset}</span></button>))}
          </div>
        )}

        <div className="ap-actions"><ActionBar adv={top} compact /></div>
        <div className="ap-foot">
          <button className="app-control-btn btn-sm" onClick={remind}><Clock size={13} /> Remind me later</button>
          <button className="app-ai-btn" onClick={viewFull}>View full analysis <ArrowRight size={12} /></button>
        </div>
      </div>
    </div>
  );
  return critical ? <div className="ap-backdrop">{card}</div> : card;
}
