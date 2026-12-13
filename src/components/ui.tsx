import { useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { AlertTriangle, ArrowRight, Check, CheckCircle2, ChevronUp, Download, Info, Sparkles, X, ShieldCheck, ArrowUpRight, Clock, Lock } from 'lucide-react';
import { ROLES, roleOf, type Advisory, type KStatus, type Level, type Sev, type Status, type Tone } from '../data/types';
import { CREWS, canApprove, escalateTo, useStore } from '../store';
import { fmtDec } from '../data/sim';

/* ---------- shared timers ---------- */
const listeners = new Map<number, Set<() => void>>();
const timers = new Map<number, ReturnType<typeof setInterval>>();
export function useEvery(ms: number) {
  const [, set] = useState(0);
  useEffect(() => {
    const f = () => set(n => n + 1);
    if (!listeners.has(ms)) { listeners.set(ms, new Set()); timers.set(ms, setInterval(() => listeners.get(ms)!.forEach(x => x()), ms)); }
    listeners.get(ms)!.add(f);
    return () => { listeners.get(ms)!.delete(f); };
  }, [ms]);
}

/* ---------- chips ---------- */
export const sevTone = (s: Sev): Tone => (s === 'S1' ? 'danger' : s === 'S2' ? 'warning' : 'info');
export const statusTone = (s: Status | KStatus): Tone => (s === 'healthy' || s === 'normal' ? 'success' : s === 'warning' ? 'warning' : 'danger');
export function Chip({ tone = 'neutral', children, title }: { tone?: Tone | 'ai'; children: ReactNode; title?: string }) {
  return <span className={`status-chip status-chip-${tone}`} title={title}>{children}</span>;
}
/** One severity scale everywhere: S1 Critical, S2 High, S3 Medium. */
export const SEV_NAME: Record<Sev, string> = { S1: 'Critical', S2: 'High', S3: 'Medium' };
export const SevChip = ({ sev }: { sev: Sev }) => <Chip tone={sevTone(sev)} title={`Severity ${sev}: ${SEV_NAME[sev]}`}>{sev} · {SEV_NAME[sev]}</Chip>;
export function StatusPill({ status }: { status: KStatus }) {
  return <Chip tone={statusTone(status)}>{status === 'normal' ? 'Normal' : status === 'warning' ? 'Warning' : 'Critical'}</Chip>;
}
export function TrendBadge({ pct, good, cap, abs }: { pct: number; good: boolean | null; cap: string; abs?: boolean }) {
  const flat = good === null;
  const arrow = flat ? '→' : pct > 0 ? '↗' : '↘';
  return <span className={`trend-badge ${flat ? 'is-flat' : good ? 'is-good' : 'is-bad'}`}>{arrow} {pct > 0 ? '+' : ''}{abs ? fmtDec(pct, 0) : `${fmtDec(pct, 1)}%`} <span className="cap">{cap}</span></span>;
}
export const LevelChip = ({ level }: { level: Level }) => <Chip tone="accent" title={`Minimum approval level: ${roleOf(level).name}`}>{roleOf(level).short} · {roleOf(level).name}</Chip>;

/* ---------- layout ---------- */
export function Panel({ title, eyebrow, actions, flush, children, className = '', style }: { title?: ReactNode; eyebrow?: string; actions?: ReactNode; flush?: boolean; children: ReactNode; className?: string; style?: React.CSSProperties }) {
  return (
    <section className={`astk-panel ${flush ? 'is-flush' : ''} ${className}`} style={style}>
      {(title || actions) && (
        <div className="panel-head">
          <div>{eyebrow && <div className="astk-eyebrow">{eyebrow}</div>}{title && <h3 className="panel-title">{title}</h3>}</div>
          {actions && <div className="panel-actions">{actions}</div>}
        </div>
      )}
      <div className="panel-body">{children}</div>
    </section>
  );
}
export function PageHeader({ title, subtitle, actions }: { title: string; subtitle: ReactNode; actions?: ReactNode }) {
  return (
    <div className="page-header-block">
      <div><h1 className="page-title">{title}</h1><div className="page-subtitle">{subtitle}</div></div>
      {actions && <div className="page-actions">{actions}</div>}
    </div>
  );
}
export function Callout({ tone, title, children, icon }: { tone: 'info' | 'warning' | 'danger' | 'success' | 'advisory'; title?: string; children: ReactNode; icon?: ReactNode }) {
  const I = tone === 'success' ? CheckCircle2 : tone === 'advisory' ? Sparkles : tone === 'info' ? Info : AlertTriangle;
  return <div className={`callout callout-${tone}`}><span className="callout-icon">{icon ?? <I size={15} />}</span><div>{title && <div className="callout-title">{title}</div>}<div className="callout-body">{children}</div></div></div>;
}
export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { v: T; label: string }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div className="app-timeframe-control" role="tablist" aria-label={label}>
      {options.map(o => <button key={o.v} role="tab" aria-selected={o.v === value} className={`app-timeframe-btn ${o.v === value ? 'is-active' : ''}`} onClick={() => onChange(o.v)}>{o.label}</button>)}
    </div>
  );
}
export function Bar({ value, tone = 'accent' }: { value: number; tone?: 'success' | 'warning' | 'danger' | 'accent' | 'info' }) {
  return <div className="progress-track"><div className={`progress-fill fill-${tone}`} style={{ width: `${Math.max(0, Math.min(100, value))}%` }} /></div>;
}
export const SimFootnote = () => <div className="kpi-note" style={{ textAlign: 'center', padding: '4px 0 12px' }}>The platform is advisory only; crews and operators make changes in SCADA.</div>;

/* ---------- freshness / countdown / clock ---------- */
export function Freshness({ seed }: { seed: string }) {
  useEvery(1000);
  let h = 0; for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  const age = ((Math.floor(Date.now() / 1000) + h) % 30) + 1;
  return <span>Last · {age}s ago</span>;
}
export function Countdown({ until }: { until: number }) {
  useEvery(1000);
  const s = Math.max(0, Math.round((until - Date.now()) / 1000));
  return <span className="mono" style={{ fontVariantNumeric: 'tabular-nums' }}>{String(Math.floor(s / 60)).padStart(2, '0')}:{String(s % 60).padStart(2, '0')}</span>;
}

/* ---------- lifecycle ---------- */
export const STAGES = ['Detected', 'Solution', 'Approved', 'In progress', 'Verified'];
export function Stepper({ stage, compact, rejected }: { stage: number; compact?: boolean; rejected?: boolean }) {
  return (
    <div className="wo-steps" role="list" aria-label="Issue lifecycle" style={compact ? { gap: 4, flexWrap: 'nowrap' } : undefined}>
      {STAGES.map((s, i) => (
        <span key={s} role="listitem" className={rejected ? '' : i < stage ? 'done' : i === stage ? 'now' : ''} style={compact ? { padding: '2px 6px', fontSize: 10, whiteSpace: 'nowrap' } : undefined}>
          {i < stage && !rejected ? <Check size={9} style={{ marginRight: 3, verticalAlign: -1 }} /> : null}{s}
        </span>
      ))}
    </div>
  );
}

/* ---------- toasts ---------- */
export function Toasts() {
  const toasts = useStore(s => s.toasts); const dismiss = useStore(s => s.dismissToast);
  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map(t => (
        <div key={t.id} className={`toast toast-${t.tone}`} role="status">
          <div><div className="toast-title">{t.title}</div>{t.body && <div className="toast-body">{t.body}</div>}</div>
          <button className="icon-btn sm" aria-label="Dismiss" onClick={() => dismiss(t.id)}><X size={12} /></button>
        </div>
      ))}
    </div>
  );
}

/* ---------- modal ---------- */
export function Modal({ title, onClose, children, footer, size }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; size?: 'sm' | 'lg' }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const prev = document.activeElement as HTMLElement | null;
    ref.current?.focus();
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } };
    window.addEventListener('keydown', k, true);
    return () => { window.removeEventListener('keydown', k, true); prev?.focus?.(); };
  }, [onClose]);
  return createPortal(
    <div className="app-modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className={`app-modal ${size ? `modal-${size}` : ''}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <div className="app-modal-header"><div className="app-modal-title">{title}</div><button className="icon-btn sm" aria-label="Close" onClick={onClose}><X size={15} /></button></div>
        <div className="app-modal-body">{children}</div>
        {footer && <div className="app-modal-footer">{footer}</div>}
      </div>
    </div>, document.body);
}

export function DownloadBtn({ onClick, label, icon }: { onClick: () => void; label?: string; icon?: boolean }) {
  if (icon) return <button className="icon-btn sm" aria-label={`Download ${label ?? ''}`} title={`Download ${label ?? ''}`} onClick={onClick}><Download size={13} /></button>;
  return <button className="app-control-btn btn-md" onClick={onClick}><Download size={14} /> {label ?? 'Download'}</button>;
}

/* ---------- approval actions (shared by advisory drawer, KPI drawer, queues) ---------- */
type Kind = 'accept' | 'assign' | 'escalate' | 'reject';
export function ActionBar({ adv, draft, compact }: { adv?: Advisory; draft?: () => Advisory; compact?: boolean }) {
  const role = useStore(s => s.role); const act = useStore(s => s.act); const page = useStore(s => s.page);
  const [modal, setModal] = useState<Kind | null>(null);
  const [reason, setReason] = useState(''); const [crew, setCrew] = useState(CREWS[0]); const [tried, setTried] = useState(false);
  const a = adv ?? draft?.();
  if (!a) return null;
  const open = a.status === 'open';
  const pre = open && a.stage < 2;
  const can = canApprove(role, a);
  const next = escalateTo(role, a);
  const nextName = next ? `${roleOf(next).name} (${roleOf(next).short})` : '';
  const run = (k: Kind) => {
    if ((k === 'reject' || k === 'escalate') && !reason.trim()) { setTried(true); return; }
    act(a.id, k, { reason, crew, draft: adv ? undefined : draft?.() }); setModal(null); setReason(''); setTried(false);
  };
  const close = () => { setModal(null); setReason(''); setTried(false); };
  const sz = compact ? 'btn-sm' : 'btn-md';

  if (role === 1 && (page === 'gov' || page === 'exec')) return <div className="btn-row"><span className="lock-note"><Lock size={12} /> Read-only for your role</span><span className="kpi-note" style={{ margin: 0 }}>Operators view this page; decisions are made from the Hub, Diagnostics and Twin pages.</span></div>;
  if (!open) return <Callout tone="warning" title="Rejected">This recommendation was rejected and logged in the audit trail. No action will be tracked.</Callout>;
  if (a.stage >= 4) return <Callout tone="success" title="Verified">Outcome confirmed from SCADA read-back. Closed.</Callout>;
  if (a.stage >= 2) return (
    <div className="btn-row" style={{ justifyContent: 'space-between' }}>
      <Chip tone="success"><Check size={10} /> {a.stage === 2 ? 'Approved' : 'In progress'}{a.wo ? ` · ${a.wo}` : ''}</Chip>
      {a.stage === 3 && <button className={`app-control-btn ${sz}`} onClick={() => act(a.id, 'verify', { reason: 'SCADA read-back confirms outcome' })}><ShieldCheck size={13} /> Verify outcome (SCADA read-back)</button>}
      {a.stage === 2 && <button className={`app-control-btn ${sz}`} onClick={() => setModal('assign')}>Assign crew</button>}
      {modal === 'assign' && <ActionModal kind="assign" a={a} reason={reason} setReason={setReason} crew={crew} setCrew={setCrew} tried={tried} onRun={() => run('assign')} onClose={close} nextName={nextName} />}
    </div>
  );
  return (
    <>
      <div className="btn-row">
        {can && <button className={`app-primary-btn ${sz}`} onClick={() => setModal('accept')}><Check size={14} /> Accept</button>}
        {can && <button className={`app-control-btn ${sz}`} onClick={() => setModal('assign')}>Accept and assign crew</button>}
        <button className={`app-control-btn ${sz}`} disabled={!next} title={next ? '' : role === 1 ? 'Already routed to the Supervisor (L2) or above' : 'Director is the top level'} onClick={() => setModal('escalate')}><ArrowUpRight size={13} /> {next ? `Escalate to ${nextName}` : role === 1 ? 'Escalate to Supervisor (L2)' : 'Escalate'}</button>
        {can && <button className={`app-danger-btn ${sz}`} onClick={() => setModal('reject')}>Reject</button>}
        {!can && <span className="lock-note" title={`Minimum approval level: ${roleOf(a.level).name}`}><Lock size={12} /> Needs {roleOf(a.level).short}</span>}
      </div>
      {!can && <div className="kpi-note" style={{ marginTop: 6 }}>Needs <b>{roleOf(a.level).name} ({roleOf(a.level).short})</b> to approve. You are viewing as {roleOf(role).name}: only escalation is available.</div>}
      {modal && <ActionModal kind={modal} a={a} reason={reason} setReason={setReason} crew={crew} setCrew={setCrew} tried={tried} onRun={() => run(modal)} onClose={close} nextName={nextName} />}
    </>
  );
}
function ActionModal({ kind, a, reason, setReason, crew, setCrew, tried, onRun, onClose, nextName }: { kind: Kind; a: Advisory; reason: string; setReason: (s: string) => void; crew: string; setCrew: (s: string) => void; tried: boolean; onRun: () => void; onClose: () => void; nextName: string }) {
  const titles: Record<Kind, string> = { accept: 'Accept recommendation', assign: 'Accept and assign crew', escalate: `Escalate to ${nextName}`, reject: 'Reject recommendation' };
  const need = kind === 'reject' || kind === 'escalate';
  return (
    <Modal title={titles[kind]} onClose={onClose} size="sm" footer={<><button className="app-control-btn btn-md" onClick={onClose}>Cancel</button>
      {kind === 'reject' ? <button className="app-danger-btn btn-md" onClick={onRun}>Reject</button> : <button className="app-primary-btn btn-md" onClick={onRun}>{kind === 'escalate' ? 'Escalate' : 'Confirm'} <ArrowRight size={13} /></button>}</>}>
      <p><b style={{ color: 'var(--app-text)' }}>{a.id}</b> · {a.asset}</p>
      <p>{a.solution}</p>
      {kind === 'assign' && <div className="app-field"><label className="app-label" htmlFor="crew">Crew</label><select id="crew" className="app-select" value={crew} onChange={e => setCrew(e.target.value)}>{CREWS.map(c => <option key={c}>{c}</option>)}</select><span className="app-help">The crew carries out the change in SCADA. The platform tracks execution and verifies the result.</span></div>}
      <div className="app-field"><label className="app-label" htmlFor="why">{need ? 'Reason (required)' : 'Note (optional)'}</label>
        <textarea id="why" className={`app-textarea ${need && tried && !reason.trim() ? 'is-invalid' : ''}`} value={reason} onChange={e => setReason(e.target.value)} placeholder={kind === 'reject' ? 'Why is this not being actioned?' : kind === 'escalate' ? 'What do you need the next level to decide?' : 'Add context for the audit trail'} />
        {need && tried && !reason.trim() && <span className="app-error">A reason is needed for the audit trail.</span>}</div>
      <div className="kpi-note">Logged as {roleOf(useStore.getState().role).name} ({roleOf(useStore.getState().role).short}). Approval levels: {ROLES.map(r => r.short).join(' → ')}.</div>
    </Modal>
  );
}

export function RoutedLine({ a }: { a: Advisory }) {
  const pending = a.status === 'open' && a.stage < 2;
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap', fontSize: 11, color: 'var(--app-text-muted)' }}>
      {ROLES.map((r, i) => (
        <span key={r.level} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <Chip tone={r.level === a.routedTo && pending ? 'accent' : r.level >= a.level ? 'neutral' : 'neutral'}>
            {r.short}{r.level === a.level ? ' · min approver' : ''}{r.level === a.routedTo && pending ? ' · routed here' : ''}
          </Chip>
          {i < 3 && <ChevronUp size={11} style={{ transform: 'rotate(90deg)' }} />}
        </span>
      ))}
      {pending && a.sev === 'S1' && a.escalateAt && a.routedTo < 4 && <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, color: 'var(--app-danger)' }}><Clock size={11} /> auto-escalates to {roleOf((a.routedTo + 1) as Level).short} in <Countdown until={a.escalateAt} /></span>}
    </div>
  );
}
