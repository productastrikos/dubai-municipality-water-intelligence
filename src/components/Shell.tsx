import { useEffect, type ReactNode } from 'react';
import { Droplets, LogOut, Menu, Moon, Radio, ShieldCheck, Sparkles, Sun, X } from 'lucide-react';
import { Chip, useEvery } from './ui';
import { PAGES } from '../pages/meta';
import { ROLES, roleOf, type Level, type Sector } from '../data/types';
import { fmtClock } from '../data/sim';
import { awaiting, awaitingFor, useStore } from '../store';
import { advVisible, scopeSummary } from '../lib/scope';
import logo from '../assets/astrikos-logo.png';

const SECTORS: { v: Sector; label: string }[] = [{ v: 'all', label: 'All assets' }, { v: 'sewer', label: 'Sewerage' }, { v: 'tse', label: 'Recycled water & irrigation' }];

export function Header() {
  const sector = useStore(s => s.sector); const setSector = useStore(s => s.setSector); const theme = useStore(s => s.theme); const toggleTheme = useStore(s => s.toggleTheme);
  const chatOpen = useStore(s => s.chatOpen); const toggleChat = useStore(s => s.toggleChat); const logout = useStore(s => s.logout); const setNav = useStore(s => s.setNav);
  const count = useStore(s => s.advisories.filter(a => awaiting(a) && advVisible(s.role, a)).length);
  return (
    <header className="app-header">
      <button className="icon-btn only-mobile" aria-label="Open navigation" onClick={() => setNav(true)}><Menu size={16} /></button>
      <div className="client-lockup">
        <span className="crest-tile"><Droplets size={20} /></span>
        <div className="client-lockup-text hide-mobile"><span className="client-lockup-name">Dubai Municipality</span><span className="client-lockup-sub">Water Infrastructure Intelligence</span></div>
      </div>
      <nav className="sector-tabs hide-mobile" aria-label="Sector">
        {SECTORS.map(s => <button key={s.v} className={`sector-tab ${sector === s.v ? 'is-active' : ''}`} aria-pressed={sector === s.v} onClick={() => setSector(s.v)}>{s.label}</button>)}
      </nav>
      <div className="header-spacer" />
      <button className="app-advisory-btn" aria-expanded={chatOpen} aria-label="AI Advisory" title={`AI Advisory chat. ${count} advisories awaiting a decision in your scope, across all pages and sectors.`} onClick={() => toggleChat()} data-on={chatOpen}>
        <Sparkles size={15} /><span>AI Advisory</span><span className="ai-top-count" aria-label={`${count} awaiting decision`}>{count}</span>
      </button>
      <button className="icon-btn" aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={toggleTheme}>{theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}</button>
      <button className="app-control-btn btn-md" onClick={logout}><LogOut size={14} /> <span className="hide-mobile">Log out</span></button>
    </header>
  );
}

function Clock() { useEvery(1000); return <span className="mono" style={{ fontVariantNumeric: 'tabular-nums' }}>{fmtClock(new Date())}</span>; }

export function StatusLine() {
  const role = useStore(s => s.role); const setRole = useStore(s => s.setRole); const sector = useStore(s => s.sector); const setSector = useStore(s => s.setSector);
  const r = roleOf(role);
  return (
    <div className="status-line" role="region" aria-label="Status">
      <span className="sl-item"><span className="status-dot is-live" /> SCADA link <b style={{ color: 'var(--app-success)' }}>connected</b> <Radio size={12} /></span>
      <span className="sl-sep" />
      <span className="sl-item">Clock (UTC+04) <Clock /></span>
      <span className="sl-sep" />
      <span className="sl-item role-select"><span style={{ fontWeight: 700 }}>View as</span>
        <div className="app-timeframe-control" role="tablist" aria-label="View as role">
          {ROLES.map(x => <button key={x.level} role="tab" aria-selected={x.level === role} className={`app-timeframe-btn ${x.level === role ? 'is-active' : ''}`} onClick={() => setRole(x.level as Level)} title={`${x.name} · ${x.approves}`}>{x.name} ({x.short})</button>)}
        </div></span>
      <span className="sl-spacer" />
      <span className="sl-item only-mobile"><select className="app-select select-sm" aria-label="Sector" value={sector} onChange={e => setSector(e.target.value as Sector)}>{SECTORS.map(x => <option key={x.v} value={x.v}>{x.label}</option>)}</select></span>
      <span className="sl-item hide-mobile" style={{ color: 'var(--app-text-faint)' }}>Sector: {sector === 'all' ? 'All assets' : sector === 'sewer' ? 'Sewerage' : 'Recycled water & irrigation'}</span>
      <span className="clear-bar" title={`Scope: ${r.scope}`}><span className="avatar">A</span><span>Logged in as <b>admin</b></span><Chip tone="accent"><ShieldCheck size={10} /> Clearance {r.short} · {r.name}</Chip></span>
    </div>
  );
}

export function Sidebar() {
  const page = useStore(s => s.page); const setPage = useStore(s => s.setPage); const role = useStore(s => s.role); const open = useStore(s => s.navOpen); const setNav = useStore(s => s.setNav); const advisories = useStore(s => s.advisories);
  const r = roleOf(role);
  const sector = useStore(s => s.sector); const sc = scopeSummary(role);
  const counts = (id: string) => awaitingFor(advisories, id as never, sector, role).length;
  return (
    <>
      {open && <div className="drawer-backdrop" onClick={() => setNav(false)} />}
      <aside className={`app-sidebar ${open ? 'is-open' : ''}`} aria-label="Navigation">
        {open && <button className="icon-btn sm only-mobile" style={{ position: 'absolute', top: 10, right: 10 }} aria-label="Close navigation" onClick={() => setNav(false)}><X size={14} /></button>}
        <div className="nav-section-label">Water infrastructure</div>
        <nav className="nav-list">
          {PAGES.map(p => { const Icon = p.icon; const n = counts(p.id); return (
            <button key={p.id} className={`nav-item ${page === p.id ? 'active' : ''}`} aria-current={page === p.id ? 'page' : undefined} onClick={() => setPage(p.id)}>
              <Icon size={16} /><span>{p.label}</span>{n > 0 && <span className={`nav-count ${p.id === 'hub' || p.id === 'twin' ? 'is-urgent' : ''}`} title={`${n} awaiting decision on this page (current sector)`}>{n}</span>}
            </button>); })}
        </nav>
        <div className="sidebar-spacer" />
        <div className="clearance-box" aria-label="Clearance context">
          <h4><ShieldCheck size={12} /> Clearance context</h4>
          <dl><dt>Role</dt><dd><b>{r.name} ({r.short})</b></dd><dt>Scope</dt><dd>{r.scope}</dd><dt>Pages</dt><dd>{r.pages}</dd><dt>Approves</dt><dd>{r.approves}</dd><dt>In view</dt><dd><b>{sc.assets} of {sc.total} assets</b> · {sc.text}</dd></dl>
        </div>
        <div className="powered-by" style={{ marginTop: 10 }}><span>Powered by</span><img src={logo} alt="Astrikos" /></div>
      </aside>
    </>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const page = useStore(s => s.page);
  useEffect(() => { document.querySelector('.app-main')?.scrollTo({ top: 0 }); }, [page]);
  return (
    <div className="app-shell">
      <Header />
      <StatusLine />
      <div className="app-body"><Sidebar /><main className="app-main" id="main">{children}</main></div>
    </div>
  );
}
