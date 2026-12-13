import { type ReactNode } from 'react';
import { Info, Lock, Sparkles } from 'lucide-react';
import { AttentionStrip, roleScore } from '../components/Advisory';
import { KpiRow } from '../components/Kpi';
import { MapPanel } from '../components/MapPanel';
import { DownloadBtn, PageHeader, SimFootnote, Chip, Panel } from '../components/ui';
import { pageMeta } from './meta';
import { awaiting, openFor, useStore } from '../store';
import { ROLE_BANNER, advVisible, isMine, scopeSummary } from '../lib/scope';
import { fmtInt } from '../data/sim';
import { roleOf, type PageId, type Status } from '../data/types';
import { useKpi, useKpiList } from '../lib/hooks';
import { thresholdText } from '../lib/kpis';
import type { DocSpec } from '../lib/doc';

/** One banner on every page: who is looking, what they can see, and what is waiting for them. Everyone reads the same state. */
export function RoleBanner({ page }: { page: PageId }) {
  const role = useStore(s => s.role); const advisories = useStore(s => s.advisories); const sc = scopeSummary(role);
  const savings = useKpi('exe.savings'); const closed = useKpi('gov.closed');
  const mine = advisories.filter(a => awaiting(a) && advVisible(role, a)); const queue = mine.filter(a => a.routedTo === role).length;
  const clusterN = advisories.filter(a => awaiting(a) && isMine(a)).length;
  const exposure = mine.reduce((t, a) => t + (a.cost ?? 0), 0); const ro = role === 1 && (page === 'gov' || page === 'exec');
  const text: Record<number, string> = {
    1: 'The whole network, like every other role. Your cluster (Al Quoz and Business Bay) is highlighted on the map and your alarms come first. Approve L1 routine actions; escalate the rest to the Supervisor.',
    2: 'All stations in the shift area, sewage and irrigation. The approvals queue comes first. Approve up to L2 and dispatch crews; escalate L3 and L4 items.',
    3: 'The whole network. Plant and network risk, cost and impact come first. Approve up to L3; L4 items go to the Director.',
    4: 'The whole network in summary. Critical items, outcomes, KPIs and AI savings come first. You can approve every level.',
  };
  return (
    <div className={`role-banner ${role === 1 ? 'rb-op' : ''}`} role="status" aria-label={`${roleOf(role).name} view`}>
      <span className="rb-title"><Sparkles size={13} className="tone-accent" /> {ROLE_BANNER[role]}</span>
      <span className="rb-text">{text[role]}</span>
      <span className="rb-stats">
        <span className="rb-stat" title="Assets in this role's scope">{sc.assets} of {sc.total} assets</span>
        <span className="rb-stat" title="Advisories awaiting a decision in this role's scope">{mine.length} awaiting decision</span>
        {role === 1 && <span className="rb-stat" title="Awaiting a decision at Al Quoz and Business Bay">{clusterN} in your cluster</span>}
        <span className="rb-stat" title={`Awaiting decision and routed to ${roleOf(role).name}`}>{queue} routed to {roleOf(role).short}</span>
        {role === 3 && <span className="rb-stat" title="Exposure of advisories awaiting decision">Exposure AED {fmtInt(exposure)}</span>}
        {role === 4 && savings && <span className="rb-stat" title="Verified outcomes only">AI savings AED {savings.main} M</span>}
        {role === 4 && closed && <span className="rb-stat">{closed.main} closed and verified, 30 d</span>}
        {ro && <span className="lock-note"><Lock size={12} /> Read-only for your role</span>}
      </span>
    </div>
  );
}

export function usePageDoc(page: PageId) {
  const kpis = useKpiList(page); const advisories = useStore(s => s.advisories); const sector = useStore(s => s.sector); const role = useStore(s => s.role);
  const meta = pageMeta(page);
  return (): DocSpec => ({
    product: 'Water Infrastructure Intelligence', title: meta.title, slug: `dubai-municipality_${page}`, subtitle: `${kpis.length} KPIs and ${openFor(advisories, page, sector, role).length} items needing attention`,
    filters: [{ k: 'Sector', v: sector === 'all' ? 'All assets' : sector === 'sewer' ? 'Sewerage' : 'TSE & irrigation' }, { k: 'View', v: roleOf(role).name }],
    sections: [
      { type: 'kpis', title: 'Key indicators', items: kpis.slice(0, 8).map(k => ({ v: `${k.main} ${k.unit}`.trim(), l: k.cfg.label, s: k.status.toUpperCase() })) },
      { type: 'table', title: 'KPI thresholds', cols: ['KPI', 'Value', 'Unit', 'Status', 'Thresholds'], rows: kpis.map(k => [k.cfg.label, k.main, k.unit, k.status, thresholdText(k.cfg)]) },
      { type: 'table', title: 'Attention required', cols: ['Severity', 'Asset', 'SCADA alarm', 'Solution', 'Confidence %', 'Min approval'], rows: openFor(advisories, page, sector, role).sort((a, b) => roleScore(b, role) - roleScore(a, role)).map(a => [a.sev, a.asset, a.scada, a.solution, a.conf, roleOf(a.level).short]) },
    ],
  });
}

export function PageFrame({ page, kpiCols = 4, status, risk, mapCaption, belowTitle, below, children, actions, hideMap }: {
  page: PageId; kpiCols?: 4 | 8; status?: Record<string, Status>; risk?: Record<string, boolean>; mapCaption?: string; belowTitle?: string; below?: ReactNode; children?: ReactNode; actions?: ReactNode; hideMap?: boolean;
}) {
  const meta = pageMeta(page); const openStudio = useStore(s => s.openStudio); const doc = usePageDoc(page);
  return (
    <div className="page">
      <PageHeader title={meta.title} subtitle={<><span>{meta.subtitle}</span> </>}
        actions={<>{actions}<DownloadBtn label="Download page" onClick={() => openStudio(doc())} /></>} />
      <RoleBanner page={page} />
      <AttentionStrip page={page} />
      <KpiRow page={page} cols={kpiCols} />
      {page === 'hub' && !hideMap && <MapPanel page={page} statusOverride={status} riskOverride={risk} caption={mapCaption} />}
      {below && <><div className="below-map-title">{belowTitle ?? 'Related information'}</div>{below}</>}
      {children}
      <SimFootnote />
    </div>
  );
}
