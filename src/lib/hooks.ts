import { useMemo } from 'react';
import { pendingByLevel, useStore } from '../store';
import { ALL_KPIS, KPI_CFG, resolveKpi, scopeCfg, stpCfgs, type KCtx, type KpiLive } from './kpis';
import { advVisible } from './scope';
import { planFor, runTwin, type PlanAction } from './twin';
import type { PageId, Status } from '../data/types';
import { ASSETS, IPS } from '../data/sim';
import { tseBalance, tseModel, zoneStatus } from './tse';
import { BAL_ID } from './balance';

export const isBalApplied = (adv: { id: string; status: string; stage: number }[]) => adv.some(a => a.id === BAL_ID && a.status === 'open' && a.stage >= 2);

/** Zone supply model for the next 48 h, with the STP output slider and the approved reallocation plan applied. */
export function useTse() {
  const tick = useStore(s => s.tick); const out = useStore(s => s.stpOutput); const adv = useStore(s => s.advisories);
  const applied = isBalApplied(adv);
  return useMemo(() => { const b = tseBalance(tick, out); return { out, applied, before: b.before, plan: b.plan, after: b.after, model: applied ? b.after : b.before }; }, [tick, out, applied]);
}

export function useTwin() {
  const twin = useStore(s => s.twin); const applied = useStore(s => s.planApplied);
  return useMemo(() => {
    const before = runTwin(twin); const baseline = runTwin({ rain: 0, dur: twin.dur, out: {} });
    const plan: PlanAction[] = planFor(before);
    const after = runTwin(twin, plan);
    return { before, after, plan, baseline, current: applied ? after : before, applied };
  }, [twin, applied]);
}

export function useKCtx(): KCtx {
  const tick = useStore(s => s.tick); const adv = useStore(s => s.advisories); const verified = useStore(s => s.verified); const plant = useStore(s => s.stpPlant); const role = useStore(s => s.role);
  const { current, baseline } = useTwin(); const { model } = useTse();
  return useMemo(() => ({ role, tick, twin: current, twinBase: baseline, pend: pendingByLevel(adv.filter(a => advVisible(role, a))), verified, plant, zones: model, done: adv.filter(a => a.status === 'open' && a.stage >= 2).map(a => a.id) }), [role, tick, current, baseline, adv, verified, plant, model]);
}

export function useKpiList(page: PageId): KpiLive[] {
  const ctx = useKCtx();
  return useMemo(() => (page === 'stp' ? stpCfgs(ctx.plant!) : KPI_CFG.filter(k => k.page === page)).map(c => resolveKpi(scopeCfg(c, ctx.role), ctx)), [page, ctx]);
}
export function useKpi(id: string): KpiLive | undefined {
  const ctx = useKCtx();
  return useMemo(() => { const c = ALL_KPIS(ctx.plant!).find(k => k.id === id); return c ? resolveKpi(scopeCfg(c, ctx.role), ctx) : undefined; }, [id, ctx]);
}

const worse = (a: Status, b: Status): Status => (a === 'critical' || b === 'critical' ? 'critical' : a === 'warning' || b === 'warning' ? 'warning' : 'healthy');
/** Map colours that follow the live state: approved advisories calm their asset, and TSE zone coverage colours its irrigation stations. */
export function useMapOverrides() {
  const adv = useStore(s => s.advisories); const { model } = useTse();
  return useMemo(() => {
    const status: Record<string, Status> = {}; const risk: Record<string, boolean> = {};
    adv.forEach(a => {
      if (!a.assetId || a.status !== 'open' || a.stage < 2) return;
      const b = ASSETS.find(x => x.id === a.assetId); if (!b) return;
      status[b.id] = a.stage >= 4 ? 'healthy' : b.status === 'critical' ? 'warning' : b.status; risk[b.id] = false;
    });
    model.forEach(z => {
      const zs = zoneStatus(z.cover);
      IPS.filter(i => i.zone === z.id).forEach(i => { const cur = status[i.id] ?? i.status; status[i.id] = worse(cur, zs); risk[i.id] = (risk[i.id] ?? i.risk) || z.cover < 95; });
    });
    return { status, risk };
  }, [adv, model]);
}
void tseModel;
