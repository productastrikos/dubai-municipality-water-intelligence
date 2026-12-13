import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef } from 'react';
import L from 'leaflet';
import 'leaflet.markercluster';
import 'leaflet/dist/leaflet.css';
import 'leaflet.markercluster/dist/MarkerCluster.css';
import { DEFAULT_ZOOM, DUBAI_BOUNDS, DUBAI_CENTER, LINKS, MAX_ZOOM, MIN_ZOOM } from '../data/geo';
import { ASSETS } from '../data/sim';
import type { Asset, Status } from '../data/types';
import { TYPE_LABEL } from '../data/sim';

export type BaseId = 'sat' | 'terrain' | 'street' | 'dark';
export const BASES: { id: BaseId; label: string; attribution: string }[] = [
  { id: 'sat', label: 'Satellite', attribution: 'Imagery © Esri, Maxar, Earthstar Geographics and the GIS User Community' },
  { id: 'terrain', label: 'Terrain', attribution: 'Tiles © Esri — Esri, DeLorme, NAVTEQ, USGS, FAO, NPS, NRCAN, GeoBase, METI' },
  { id: 'street', label: 'Street', attribution: '© OpenStreetMap contributors' },
  { id: 'dark', label: 'Dark', attribution: '© OpenStreetMap contributors © CARTO' },
];
const ESRI = 'https://server.arcgisonline.com/ArcGIS/rest/services';
function makeBase(id: BaseId, hooks: { err: () => void; ok: () => void }): L.Layer[] {
  const t = (url: string, o: L.TileLayerOptions) => { const l = L.tileLayer(url, { maxZoom: MAX_ZOOM, ...o }); l.on('tileerror', hooks.err); l.on('tileload', hooks.ok); return l; };
  const attr = BASES.find(b => b.id === id)!.attribution;
  if (id === 'sat') return [t(`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}`, { attribution: attr }), L.tileLayer(`${ESRI}/Reference/World_Boundaries_and_Places_Alternate/MapServer/tile/{z}/{y}/{x}`, { maxZoom: MAX_ZOOM, opacity: 0.8, attribution: 'Place names © Esri' })];
  if (id === 'terrain') return [t(`${ESRI}/World_Topo_Map/MapServer/tile/{z}/{y}/{x}`, { attribution: attr })];
  if (id === 'street') return [t('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { attribution: attr })];
  return [t('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { attribution: attr, subdomains: 'abcd' })];
}

/* ---------- markers: same shapes and status colours as the schematic map, with an outline that reads on imagery ---------- */
const VAR: Record<Status, string> = { healthy: 'var(--app-success)', warning: 'var(--app-warning)', critical: 'var(--app-danger)' };
const SHAPE: Record<Asset['type'], string> = {
  stp: '<polygon points="0,-12 10.4,-6 10.4,6 0,12 -10.4,6 -10.4,-6"', sps: '<circle r="8"', ips: '<rect x="-7.5" y="-7.5" width="15" height="15" rx="3"',
  manhole: '<circle r="4.3"', chamber: '<polygon points="0,-6 6,0 0,6 -6,0"',
};
const RING: Record<Asset['type'], number> = { stp: 17, sps: 14, ips: 13, manhole: 9, chamber: 9 };
const K: Record<Asset['type'], number> = { stp: 1.0, sps: 0.95, ips: 0.9, manhole: 0.8, chamber: 0.85 };
const LETTER: Partial<Record<Asset['type'], string>> = { stp: 'T', sps: 'S', ips: 'I' };
function markerIcon(a: Asset, status: Status, risk: boolean, selected: boolean, big: boolean, mine = false) {
  const k = K[a.type] * (big ? 1.7 : 1); const size = Math.round(52 * k); const R = RING[a.type];
  const html = `<svg viewBox="-26 -26 52 52" width="${size}" height="${size}" aria-hidden="true">`
    + (mine ? `<circle r="${R + 7}" class="mine-halo" style="fill:var(--app-accent);fill-opacity:.22;stroke:var(--app-accent);stroke-width:2.2"/>` : '')
    + (risk ? `<circle r="${R}" fill="none" stroke-width="1.8" stroke-dasharray="3 2.4" style="stroke:var(--app-advisory-soft)"/>` : '')
    + (selected ? `<circle r="${R + 4}" fill="none" stroke-width="2.4" style="stroke:var(--app-accent)"/>` : '')
    + `${SHAPE[a.type]} style="fill:none;stroke:rgba(8,12,20,.7);stroke-width:5.2"/>`
    + `${SHAPE[a.type]} style="fill:${VAR[status]};stroke:#fff;stroke-width:2"/>`
    + (LETTER[a.type] ? `<text y="3.4" text-anchor="middle" font-size="8.5" font-weight="900" style="fill:var(--app-on-color);pointer-events:none">${LETTER[a.type]}</text>` : '')
    + '</svg>';
  return L.divIcon({ html, className: 'mk-wrap', iconSize: [size, size], iconAnchor: [size / 2, size / 2] });
}
type CM = L.Marker & { options: L.MarkerOptions & { st?: Status; mine?: boolean } };
const rank: Record<Status, number> = { healthy: 0, warning: 1, critical: 2 };
function clusterIcon(c: L.MarkerCluster) {
  const kids = c.getAllChildMarkers() as CM[]; const worst = kids.reduce<Status>((m, k) => (rank[k.options.st ?? 'healthy'] > rank[m] ? (k.options.st ?? 'healthy') : m), 'healthy');
  const n = kids.length; const s = n > 20 ? 46 : n > 9 ? 40 : 34;
  const hasMine = kids.some(k => k.options.mine);
  return L.divIcon({ html: `<div class="mc mc-${worst}${hasMine ? ' mc-mine' : ''}" style="width:${s}px;height:${s}px" title="${n} assets, worst status ${worst}"><b>${n}</b></div>`, className: 'mc-wrap', iconSize: [s, s] });
}

export interface ZoneTag { id: string; name: string; lon: number; lat: number; cover: number; status: Status; below?: boolean }
export interface RealMapHandle { zoomIn: () => void; zoomOut: () => void }
interface Props {
  items: { a: Asset; status: Status; risk: boolean }[]; selected: string | null; onSelect: (id: string | null) => void; onHover: (id: string | null) => void;
  showRisk: boolean; showLinks: boolean; base: BaseId; bigIds?: string[]; mineIds?: string[]; zoneTags?: ZoneTag[]; focus?: boolean; fit?: boolean; resetKey?: string;
  onZoom: (z: number) => void; onTiles: (s: 'failed') => void;
}

export const RealMap = forwardRef<RealMapHandle, Props>(function RealMap(p, ref) {
  const el = useRef<HTMLDivElement>(null); const map = useRef<L.Map | null>(null);
  const markers = useRef<Map<string, L.Marker>>(new Map()); const group = useRef<L.FeatureGroup | null>(null);
  const linkLayer = useRef<L.LayerGroup | null>(null); const zoneLayer = useRef<L.LayerGroup | null>(null); const baseLayers = useRef<L.Layer[]>([]);
  const counts = useRef({ ok: 0, err: 0 }); const cb = useRef(p); cb.current = p;
  const prevSel = useRef<string | null>(null); const statusOf = useRef<Map<string, { status: Status; risk: boolean; item: Asset }>>(new Map());

  useImperativeHandle(ref, () => ({ zoomIn: () => map.current?.zoomIn(1), zoomOut: () => map.current?.zoomOut(1) }), []);

  // create the map once: still map, zoom only through the buttons
  useEffect(() => {
    if (!el.current) return;
    const m = L.map(el.current, {
      center: [DUBAI_CENTER.lat, DUBAI_CENTER.lon], zoom: DEFAULT_ZOOM, minZoom: MIN_ZOOM, maxZoom: MAX_ZOOM,
      maxBounds: L.latLngBounds(DUBAI_BOUNDS), maxBoundsViscosity: 1,
      zoomControl: false, dragging: false, scrollWheelZoom: false, doubleClickZoom: false, touchZoom: false, boxZoom: false, keyboard: false, zoomSnap: 1, attributionControl: true,
    });
    m.attributionControl.setPrefix(false);
    m.on('zoomend', () => cb.current.onZoom(m.getZoom()));
    m.on('click', () => cb.current.onSelect(null));
    map.current = m; cb.current.onZoom(m.getZoom());
    const ro = new ResizeObserver(() => m.invalidateSize()); ro.observe(el.current);
    const goOffline = () => cb.current.onTiles('failed');
    window.addEventListener('offline', goOffline);
    return () => { ro.disconnect(); window.removeEventListener('offline', goOffline); m.remove(); map.current = null; group.current = null; markers.current.clear(); baseLayers.current = []; };
  }, []);

  // base layer (with tile-failure detection)
  useEffect(() => {
    const m = map.current; if (!m) return;
    baseLayers.current.forEach(l => m.removeLayer(l)); counts.current = { ok: 0, err: 0 };
    const layers = makeBase(p.base, { ok: () => { counts.current.ok++; }, err: () => { counts.current.err++; if (counts.current.ok === 0 && counts.current.err >= 4) cb.current.onTiles('failed'); } });
    layers.forEach(l => l.addTo(m)); layers.forEach(l => (l as L.TileLayer).bringToBack?.());
    baseLayers.current = layers;
  }, [p.base]);

  // view: reset when the page changes; focus on the highlighted assets for impact maps
  const ids = useMemo(() => p.items.map(i => i.a.id).join(','), [p.items]);
  useEffect(() => {
    const m = map.current; if (!m) return;
    if ((p.fit ?? p.focus) && p.items.length) { const b = L.latLngBounds(p.items.map(i => [i.a.lat, i.a.lon] as [number, number])); m.fitBounds(b, { padding: [60, 60], maxZoom: 14, animate: false }); }
    else m.setView([DUBAI_CENTER.lat, DUBAI_CENTER.lon], DEFAULT_ZOOM, { animate: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.resetKey, p.fit, p.focus, (p.fit ?? p.focus) ? ids : '']);

  // markers (clustered at low zoom). Rebuilt only when status, risk, filters or sizes change, not on every tick.
  const sig = useMemo(() => p.items.map(i => `${i.a.id}:${i.status}:${p.showRisk && i.risk ? 1 : 0}:${p.bigIds?.includes(i.a.id) ? 1 : 0}:${p.mineIds?.includes(i.a.id) ? 1 : 0}`).join('|'), [p.items, p.showRisk, p.bigIds, p.mineIds]);
  useEffect(() => {
    const m = map.current; if (!m) return;
    if (group.current) { m.removeLayer(group.current); markers.current.clear(); }
    const g: L.FeatureGroup = p.focus ? L.featureGroup() : (L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 38, spiderfyOnMaxZoom: true, disableClusteringAtZoom: 15, iconCreateFunction: clusterIcon }) as unknown as L.FeatureGroup);
    statusOf.current.clear();
    p.items.forEach(({ a, status, risk }) => {
      const r = p.showRisk && risk; statusOf.current.set(a.id, { status, risk: r, item: a });
      const mk = L.marker([a.lat, a.lon], { icon: markerIcon(a, status, r, cb.current.selected === a.id, !!p.bigIds?.includes(a.id), !!p.mineIds?.includes(a.id)), title: `${a.name} · ${TYPE_LABEL[a.type]} · ${status}${r ? ' · predicted risk' : ''}`, keyboard: true, riseOnHover: true, st: status, mine: !!p.mineIds?.includes(a.id), zIndexOffset: p.mineIds?.includes(a.id) ? 400 : 0 } as L.MarkerOptions);
      mk.on('click', () => cb.current.onSelect(a.id)); mk.on('mouseover', () => cb.current.onHover(a.id)); mk.on('mouseout', () => cb.current.onHover(null));
      mk.on('add', () => { const e = mk.getElement(); if (e) { e.setAttribute('role', 'button'); e.setAttribute('aria-label', `${a.name}, ${TYPE_LABEL[a.type]}, ${status}${r ? ', predicted risk' : ''}${p.mineIds?.includes(a.id) ? ', your cluster' : ''}`); } });
      markers.current.set(a.id, mk); g.addLayer(mk);
    });
    g.addTo(m); group.current = g;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, p.focus]);

  // selection ring updates in place so clusters stay open
  useEffect(() => {
    const upd = (id: string | null, sel: boolean) => { if (!id) return; const mk = markers.current.get(id); const s = statusOf.current.get(id); if (mk && s) mk.setIcon(markerIcon(s.item, s.status, s.risk, sel, !!p.bigIds?.includes(id), !!p.mineIds?.includes(id))); };
    upd(prevSel.current, false); upd(p.selected, true); prevSel.current = p.selected;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.selected, sig]);

  // thin connection lines (sewer: station → plant, TSE: plant → irrigation station), only between assets that are shown
  useEffect(() => {
    const m = map.current; if (!m) return;
    if (linkLayer.current) { m.removeLayer(linkLayer.current); linkLayer.current = null; }
    if (!p.showLinks) return;
    const shown = new Set(p.items.map(i => i.a.id)); const at = (id: string) => ASSETS.find(a => a.id === id);
    const lg = L.layerGroup();
    LINKS.forEach(l => { const a = at(l.from), b = at(l.to); if (!a || !b || !shown.has(a.id) || !shown.has(b.id)) return; const pts: [number, number][] = [[a.lat, a.lon], [b.lat, b.lon]];
      L.polyline(pts, { className: 'map-link-halo', weight: 3, interactive: false }).addTo(lg); L.polyline(pts, { className: `map-link ${l.kind}`, weight: 1.4, interactive: false }).addTo(lg); });
    lg.addTo(m); linkLayer.current = lg; lg.eachLayer(l => (l as L.Path).bringToBack?.());
  }, [p.showLinks, ids, p.items]);

  // the Operator's own cluster: a shaded area around the highlighted assets
  const areaLayer = useRef<L.Circle | null>(null); const mineSig = (p.mineIds ?? []).join(',');
  useEffect(() => {
    const m = map.current; if (!m) return;
    if (areaLayer.current) { m.removeLayer(areaLayer.current); areaLayer.current = null; }
    const pts = (p.mineIds ?? []).map(id => ASSETS.find(a => a.id === id)).filter(Boolean) as Asset[]; if (!pts.length) return;
    const lat = pts.reduce((s, a) => s + a.lat, 0) / pts.length, lon = pts.reduce((s, a) => s + a.lon, 0) / pts.length;
    const r = Math.max(...pts.map(a => L.latLng(lat, lon).distanceTo([a.lat, a.lon]))) + 700;
    const c = L.circle([lat, lon], { radius: r, className: 'mine-area', weight: 2, dashArray: '8 6', interactive: false }).addTo(m); c.bringToBack(); areaLayer.current = c;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mineSig]);

  // highlighted zones (impact map): translucent area plus a coverage tag
  const zsig = (p.zoneTags ?? []).map(t => `${t.id}:${Math.round(t.cover)}:${t.status}`).join('|');
  useEffect(() => {
    const m = map.current; if (!m) return;
    if (zoneLayer.current) { m.removeLayer(zoneLayer.current); zoneLayer.current = null; }
    if (!p.zoneTags?.length) return;
    const lg = L.layerGroup();
    p.zoneTags.forEach(t => {
      L.circle([t.lat, t.lon], { radius: 3200, className: `zone-circle st-${t.status}`, weight: 2, dashArray: t.status === 'healthy' ? undefined : '6 5', interactive: false }).addTo(lg);
      const txt = `${t.id} · ${Math.round(t.cover)}%`;
      L.marker([t.lat, t.lon], { interactive: false, keyboard: false, zIndexOffset: 800, icon: L.divIcon({ className: 'zone-pill-wrap', html: `<div class="zone-pill st-${t.status}">${txt}</div>`, iconSize: [90, 24], iconAnchor: [45, t.below ? -14 : 40] }) }).addTo(lg);
    });
    lg.addTo(m); zoneLayer.current = lg;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zsig]);

  return <div ref={el} className="real-map" role="application" aria-label="Map of Dubai with sewage and irrigation assets. Approximate asset locations." />;
});
