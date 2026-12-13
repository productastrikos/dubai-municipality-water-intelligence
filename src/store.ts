import { create } from 'zustand';
import type { Advisory, AuditEntry, Level, PageId, Sector, WorkOrder } from './data/types';
import { ROLES, roleOf } from './data/types';
import { SEED_ADVISORIES, SEED_AUDIT, SEED_WO } from './data/advisories';
import { DEFAULT_TWIN, type TwinState } from './lib/twin';
import type { DocSpec } from './lib/doc';
import { DEFAULT_OUT } from './lib/tse';
import { BAL_ID, balanceAdv } from './lib/balance';
import { ROLE_LANDING, advVisible, isMine, scopeSummary } from './lib/scope';
export type UcId = 'balance' | 'blockage' | 'pump' | 'stp' | 'irrigation' | 'tse-anomaly';

export interface Toast { id: number; tone: 'success' | 'info' | 'warning' | 'danger'; title: string; body?: string }
export type ActKind = 'accept' | 'assign' | 'escalate' | 'reject' | 'verify';

const ls = (k: string, d: string) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const ss = (k: string) => { try { return sessionStorage.getItem(k); } catch { return null; } };

export const CREWS = ['Maintenance crew A', 'Maintenance crew B', 'Maintenance crew C', 'Network crew B', 'Network crew D', 'Process team · Warsan'];
let toastId = 1, auId = 1000, woId = 7712;

interface State {
  auth: boolean; theme: 'dark' | 'light'; role: Level; sector: Sector; page: PageId; tick: number;
  advisories: Advisory[]; audit: AuditEntry[]; workOrders: WorkOrder[]; verified: number;
  toasts: Toast[]; kpiOpen: { id: string; plant?: string } | null; advOpen: string | null; chatOpen: boolean; studio: DocSpec | null; navOpen: boolean;
  twin: TwinState; planApplied: boolean; stpPlant: 'warsan' | 'jebelali' | 'alawir';
  stpOutput: number; balAt: number; ucOpen: UcId | null; snooze: Record<string, number>; snoozeAdv: (id: string, ms: number) => void;
  login: (u: string, p: string) => boolean; logout: () => void; toggleTheme: () => void; setRole: (l: Level) => void; setSector: (s: Sector) => void; setPage: (p: PageId) => void;
  doTick: () => void; toast: (tone: Toast['tone'], title: string, body?: string) => void; dismissToast: (id: number) => void;
  openKpi: (id: string, plant?: string) => void; closeKpi: () => void; openAdv: (id: string) => void; closeAdv: () => void; toggleChat: (v?: boolean) => void;
  openStudio: (s: DocSpec) => void; closeStudio: () => void; setNav: (v: boolean) => void;
  act: (advId: string, kind: ActKind, o?: { reason?: string; crew?: string; draft?: Advisory }) => void;
  setStpOutput: (v: number) => void; recalcBalance: (why?: string) => void; syncBalance: () => void; openUc: (id: UcId) => void; closeUc: () => void;
  setTwin: (t: Partial<TwinState>) => void; setPlanApplied: (v: boolean) => void; setStpPlant: (p: State['stpPlant']) => void;
  addAdvisory: (a: Advisory) => void; logAudit: (e: Omit<AuditEntry, 'id' | 't'>) => void;
}

export const useStore = create<State>((set, get) => ({
  auth: ss('dm-auth') === '1', theme: (ls('dm-theme', 'dark') as 'dark' | 'light'), role: 3, sector: 'all', page: 'hub', tick: 1,
  advisories: SEED_ADVISORIES, audit: SEED_AUDIT, workOrders: SEED_WO, verified: 0,
  toasts: [], kpiOpen: null, advOpen: null, chatOpen: false, studio: null, navOpen: false,
  twin: DEFAULT_TWIN, planApplied: false, stpPlant: 'warsan', stpOutput: DEFAULT_OUT, balAt: Date.now(), ucOpen: null, snooze: {},

  login: (u, p) => { const ok = u.trim() === 'admin' && p === 'Astrikos2026'; if (ok) { try { sessionStorage.setItem('dm-auth', '1'); } catch { /* */ } set({ auth: true }); } return ok; },
  logout: () => { try { sessionStorage.removeItem('dm-auth'); } catch { /* */ } set({ auth: false, kpiOpen: null, advOpen: null, ucOpen: null, chatOpen: false, studio: null, page: 'hub' }); },
  toggleTheme: () => { const t = get().theme === 'dark' ? 'light' : 'dark'; try { localStorage.setItem('dm-theme', t); } catch { /* */ } set({ theme: t }); },
  setRole: l => {
    const s = get(); if (s.role === l) return;
    const r = roleOf(l); const sc = scopeSummary(l); const n = s.advisories.filter(a => awaiting(a) && advVisible(l, a)).length;
    const entry: AuditEntry = { id: `AU-${auId++}`, t: Date.now(), role: r.name, level: l, action: 'Switched view', target: `View as ${r.name} (${r.short})`, reason: `Scope: ${sc.text}, ${sc.assets} of ${sc.total} assets, ${n} advisories awaiting decision` };
    set({ role: l, page: ROLE_LANDING[l], kpiOpen: null, advOpen: null, ucOpen: null, navOpen: false, audit: [entry, ...s.audit] });
    const mineN = s.advisories.filter(a => awaiting(a) && isMine(a)).length;
    get().toast('info', `Now viewing as ${r.name} (${r.short}): ${sc.text}, ${n} open advisories`, l === 1 ? `Your cluster (Al Quoz and Business Bay) is highlighted: ${mineN} awaiting a decision. ${r.approves}` : `${sc.assets} of ${sc.total} assets in view. ${r.approves}`);
  },
  setSector: s => set({ sector: s }),
  setPage: p => set({ page: p, kpiOpen: null, advOpen: null, ucOpen: null, navOpen: false }),
  setNav: v => set({ navOpen: v }),

  doTick: () => {
    if (Date.now() >= get().balAt + 30 * 60000) get().recalcBalance('Scheduled 30-minute recalculation'); else get().syncBalance();
    const now = Date.now(); const s = get();
    let advisories = s.advisories, audit = s.audit, changed = false;
    advisories = advisories.map(a => {
      if (a.status === 'open' && a.stage < 2 && a.escalateAt && now >= a.escalateAt && a.routedTo < 4) {
        changed = true; const to = (a.routedTo + 1) as Level;
        audit = [{ id: `AU-${auId++}`, t: now, role: 'Platform', level: a.routedTo, action: `Auto-escalated to ${roleOf(to).name}`, target: `${a.id} · ${a.asset}`, reason: 'No decision within the auto-escalation window', advId: a.id }, ...audit];
        return { ...a, routedTo: to, escalateAt: to < 4 ? now + 12 * 60000 : undefined };
      }
      return a;
    });
    set(changed ? { tick: s.tick + 1, advisories, audit } : { tick: s.tick + 1 });
  },
  toast: (tone, title, body) => { const id = toastId++; set(s => ({ toasts: [...s.toasts, { id, tone, title, body }] })); if (tone !== 'danger') setTimeout(() => get().dismissToast(id), tone === 'warning' ? 8000 : 5000); },
  dismissToast: id => set(s => ({ toasts: s.toasts.filter(t => t.id !== id) })),
  openKpi: (id, plant) => set({ kpiOpen: { id, plant }, advOpen: null, ucOpen: null }),
  closeKpi: () => set({ kpiOpen: null }),
  openAdv: id => set({ advOpen: id, kpiOpen: null, ucOpen: null, chatOpen: false }),
  closeAdv: () => set({ advOpen: null }),
  toggleChat: v => set(s => ({ chatOpen: v ?? !s.chatOpen, kpiOpen: null, advOpen: null, ucOpen: null })),
  openUc: id => set({ ucOpen: id, kpiOpen: null, advOpen: null, chatOpen: false }),
  closeUc: () => set({ ucOpen: null }),
  openStudio: spec => set({ studio: spec }),
  closeStudio: () => set({ studio: null }),
  addAdvisory: a => set(s => ({ advisories: s.advisories.some(x => x.id === a.id) ? s.advisories : [a, ...s.advisories] })),
  logAudit: e => set(s => ({ audit: [{ ...e, id: `AU-${auId++}`, t: Date.now() }, ...s.audit] })),

  act: (advId, kind, o = {}) => {
    const s = get(); const role = roleOf(s.role); const now = Date.now();
    let list = s.advisories;
    if (!list.some(a => a.id === advId) && o.draft) list = [o.draft, ...list];
    const a = list.find(x => x.id === advId); if (!a) return;
    let up: Advisory = { ...a }; let action = ''; let wos = s.workOrders; let verified = s.verified;
    const reason = o.reason?.trim() || (kind === 'accept' ? 'Accepted as recommended' : kind === 'assign' ? 'Accepted; crew assigned' : kind === 'verify' ? 'SCADA read-back confirms outcome' : '—');
    if (kind === 'accept') { up.stage = Math.max(up.stage, 2); action = 'Approved'; }
    if (kind === 'assign') {
      up.stage = 3; const id = `WO-${woId++}`; up.wo = id; action = 'Approved and crew assigned';
      wos = [{ id, advId: a.id, title: a.solution, asset: a.asset, crew: o.crew ?? CREWS[0], created: now, status: 'Assigned' }, ...wos];
    }
    if (kind === 'escalate') { const to = (s.role === 1 ? Math.max(a.routedTo, 2) : Math.min(4, Math.max(a.routedTo, s.role) + 1)) as Level; up.routedTo = to; up.escalateAt = to < 4 && a.sev === 'S1' ? now + 12 * 60000 : a.escalateAt; action = `Escalated to ${roleOf(to).name}`; }
    if (kind === 'reject') { up.status = 'rejected'; action = 'Rejected'; }
    if (kind === 'verify') { up.stage = 4; action = 'Verified'; verified += 1; wos = wos.map(w => (w.id === a.wo ? { ...w, status: 'Verified' as const } : w)); }
    const entry: AuditEntry = { id: `AU-${auId++}`, t: now, role: role.name, level: s.role, action, target: `${a.id} · ${a.asset}`, reason: kind === 'assign' ? `${reason}${o.crew ? ` · ${o.crew}` : ''}` : reason, advId: a.id };
    list = list.map(x => (x.id === advId ? up : x));
    set({ advisories: list, audit: [entry, ...s.audit], workOrders: wos, verified });
    const msg: Record<ActKind, string> = { accept: `${a.id} approved.`, assign: `${a.id} approved. Crew assigned.`, escalate: `${a.id} escalated to ${roleOf(up.routedTo).name}.`, reject: `${a.id} rejected.`, verify: `${a.id} verified.` };
    s.toast(kind === 'reject' ? 'warning' : 'success', msg[kind], kind === 'assign' ? `${up.wo} · ${o.crew}. The crew carries out the change in SCADA; the platform tracks and verifies it.` : `Logged to the audit trail as ${role.name}.`);
  },
  snoozeAdv: (id, ms) => set(s => ({ snooze: { ...s.snooze, [id]: Date.now() + ms } })),
  setStpOutput: v => set(s => {
    const out = Math.round(v); const prev = s.advisories.find(a => a.id === BAL_ID);
    const next = balanceAdv(out, prev, s.tick);
    return { stpOutput: out, advisories: prev ? s.advisories.map(a => (a.id === BAL_ID ? next : a)) : [next, ...s.advisories] };
  }),
  syncBalance: () => set(s => {
    const prev = s.advisories.find(a => a.id === BAL_ID); if (!prev) return {};
    const next = balanceAdv(s.stpOutput, prev, s.tick);
    return prev.diagnosis === next.diagnosis && prev.solution === next.solution && prev.sev === next.sev && prev.status === next.status ? {} : { advisories: s.advisories.map(a => (a.id === BAL_ID ? next : a)) };
  }),
  recalcBalance: why => set(s => {
    const prev = s.advisories.find(a => a.id === BAL_ID); const next = balanceAdv(s.stpOutput, prev, s.tick);
    return { balAt: Date.now(), advisories: prev ? s.advisories.map(a => (a.id === BAL_ID ? next : a)) : s.advisories, audit: why ? [{ id: `AU-${auId++}`, t: Date.now(), role: 'Platform', level: 1 as Level, action: 'Balance recalculated', target: `${BAL_ID} · Plant-to-irrigation balance`, reason: why, advId: BAL_ID }, ...s.audit] : s.audit };
  }),
  setTwin: t => set(s => ({ twin: { ...s.twin, ...t }, planApplied: false })),
  setPlanApplied: v => set({ planApplied: v }),
  setStpPlant: p => set({ stpPlant: p }),
}));

/* ---------- selectors / permissions ---------- */
export const canApprove = (role: Level, a: Advisory) => role >= a.level;
/** Where this role can escalate to. The Operator always escalates to the Supervisor (L2), unless the item is already there or higher. */
export const escalateTo = (role: Level, a: Advisory): Level | null => (role >= 4 ? null : role === 1 ? (a.routedTo >= 2 ? null : 2) : (Math.min(4, Math.max(a.routedTo, role) + 1) as Level));
export const pendingByLevel = (list: Advisory[]): [number, number, number, number] => {
  const r: [number, number, number, number] = [0, 0, 0, 0];
  list.filter(a => a.status === 'open' && a.stage <= 1).forEach(a => { r[a.routedTo - 1]++; });
  return r;
};
/** An advisory is "awaiting decision" until someone accepts it (stage 2). Every count in the console uses this one definition. */
export const awaiting = (a: Advisory) => a.status === 'open' && a.stage < 2;
export const awaitingFor = (list: Advisory[], page: PageId, sector: Sector, role: Level) => list.filter(a => awaiting(a) && advVisible(role, a) && a.pages.includes(page) && (sector === 'all' || a.sector === 'both' || a.sector === sector));
/** The role that must decide now: the higher of the minimum approval level and where the advisory is currently routed. */
export const approverOf = (a: Advisory): Level => Math.max(a.level, a.routedTo) as Level;
export const openFor = (list: Advisory[], page: PageId, sector: Sector, role: Level) =>
  list.filter(a => a.status === 'open' && a.stage < 4 && advVisible(role, a) && a.pages.includes(page) && (sector === 'all' || a.sector === 'both' || a.sector === sector));
export { ROLES };
