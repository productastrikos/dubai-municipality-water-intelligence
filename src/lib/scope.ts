import { ASSETS, EQUIP, IPS, SPS, availOf } from '../data/sim';
import type { Advisory, Asset, Level, PageId } from '../data/types';

/** What each role can see. Everyone reads the same shared state; scope only filters the view.
 *  The Operator sees the whole network; their own cluster (Al Quoz and Business Bay) is highlighted and listed first. */
export const CLUSTER_STATIONS = ['SPS-01', 'SPS-02'] as const; // Operator: Al Quoz and Business Bay
const NEARBY_KM = 2.8;
const km = (a: { lat: number; lon: number }, b: { lat: number; lon: number }) => {
  const R = 6371, d = Math.PI / 180, dLat = (b.lat - a.lat) * d, dLon = (b.lon - a.lon) * d;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * d) * Math.cos(b.lat * d) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
};
const hubs = CLUSTER_STATIONS.map(id => ASSETS.find(a => a.id === id)!);
/** Operator cluster: the two stations plus the sewer manholes and chambers within a few km of them. */
export const CLUSTER_IDS = new Set<string>([...CLUSTER_STATIONS, ...ASSETS.filter(a => a.sector === 'sewer' && (a.type === 'manhole' || a.type === 'chamber') && hubs.some(h => km(a, h) <= NEARBY_KM)).map(a => a.id)]);

/** True for assets in the Operator's own cluster. */
export const inCluster = (id?: string) => !!id && CLUSTER_IDS.has(id);
export const isMine = (a: Advisory) => inCluster(a.assetId);
export const assetInScope = (role: Level, a: Asset | undefined): boolean => {
  if (!a) return true;
  if (role === 1) return true; // whole network
  if (role === 2) return a.type !== 'stp'; // shift area: stations, manholes and chambers; plants are Plant Manager scope
  return true;
};
export const idInScope = (role: Level, id?: string) => (id ? assetInScope(role, ASSETS.find(a => a.id === id)) : true);
export const scopeAssets = (role: Level) => ASSETS.filter(a => assetInScope(role, a));
export const stationInScope = (_role: Level, _stationId: string) => true;

/** An advisory is visible to a role when its asset is in scope. The Operator sees every advisory. */
export function advVisible(role: Level, a: Advisory): boolean {
  if (role === 1) return true;
  if (role === 2) { if (a.assetId?.startsWith('STP') && a.sector !== 'tse') return false; return a.level <= 3; }
  return true;
}

export const ROLE_LANDING: Record<Level, PageId> = { 1: 'hub', 2: 'gov', 3: 'hub', 4: 'exec' };
export const ROLE_BANNER: Record<Level, string> = { 1: 'Operator view · whole network, your cluster highlighted', 2: 'Supervisor view · shift area, all stations', 3: 'Plant Manager view · whole network', 4: 'Director view · summary of outcomes' };

export function scopeSummary(role: Level) {
  const assets = scopeAssets(role); const stations = assets.filter(a => a.type === 'sps' || a.type === 'ips').length; const plants = assets.filter(a => a.type === 'stp').length;
  return { assets: assets.length, total: ASSETS.length, stations, plants, mine: CLUSTER_IDS.size, text: `${plants ? `${plants} plants, ` : ''}${stations} stations` };
}

/* ---------- Operator cluster figures used to scope KPIs ---------- */
const clusterSps = SPS.filter(s => (CLUSTER_STATIONS as readonly string[]).includes(s.id));
const clusterEquip = EQUIP.filter(e => (CLUSTER_STATIONS as readonly string[]).includes(e.stationId));
export const CLUSTER = {
  inflow: clusterSps.reduce((a, s) => a + s.dry, 0),
  networkInflow: 23900,
  avail: (clusterSps.reduce((a, s) => a + availOf(s), 0) / clusterSps.length),
  wetwell: clusterSps.reduce((a, s) => a + s.level0, 0) / clusterSps.length,
  degr: clusterEquip.reduce((a, e) => a + e.degr, 0) / Math.max(1, clusterEquip.length),
  failures: clusterEquip.filter(e => e.rul < 20).length,
  minRul: Math.min(...clusterEquip.map(e => e.rul)),
};
export const CLUSTER_SHARE = CLUSTER.inflow / CLUSTER.networkInflow;
void IPS;
