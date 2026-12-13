/** Every map coordinate lives here. Approximate asset locations, illustrative and simulated; not Dubai Municipality's actual positions. */
export interface GeoPoint { lat: number; lon: number }
const p = (lat: number, lon: number): GeoPoint => ({ lat, lon });

export const DUBAI_CENTER = p(25.20, 55.27);
export const DEFAULT_ZOOM = 11, MIN_ZOOM = 10, MAX_ZOOM = 16;
/** The map is locked to the Dubai region: [south-west, north-east]. */
export const DUBAI_BOUNDS: [[number, number], [number, number]] = [[24.82, 54.88], [25.45, 55.72]];

export const GEO: Record<string, GeoPoint> = {
  // plants
  'STP-JA': p(25.00, 55.05), 'STP-WAR': p(25.17, 55.40), 'STP-AA': p(25.15, 55.52),
  // sewage pump stations (area coordinates; the five stations without a named anchor sit at their own area)
  'SPS-01': p(25.14, 55.23), // Al Quoz
  'SPS-02': p(25.19, 55.27), // Business Bay
  'SPS-03': p(25.20, 55.25), // Jumeirah 1
  'SPS-04': p(25.14, 55.20), // Umm Suqeim
  'SPS-05': p(25.11, 55.20), // Al Barsha
  'SPS-06': p(25.08, 55.14), // Dubai Marina
  'SPS-07': p(25.07, 55.155), // Jumeirah Lakes
  'SPS-08': p(25.27, 55.32), // Deira Al Rigga
  'SPS-09': p(25.28, 55.38), // Al Qusais
  'SPS-10': p(25.24, 55.44), // Al Mizhar
  'SPS-11': p(25.16, 55.31), // Nad Al Sheba
  'SPS-12': p(25.19, 55.34), // Ras Al Khor
  'SPS-13': p(25.24, 55.35), // Al Garhoud
  'SPS-14': p(25.22, 55.42), // Mirdif
  'SPS-15': p(25.02, 55.12), // Jebel Ali Village
  // irrigation pump stations: named area plus a small offset so markers do not overlap
  'IPS-01': p(25.205, 55.262), // Sheikh Zayed Rd median
  'IPS-02': p(25.092, 55.230), // Al Barsha south greenbelt
  'IPS-03': p(25.108, 55.252), // Dubai Hills corridor
  'IPS-04': p(25.196, 55.422), // Al Warqa parks
  'IPS-05': p(25.235, 55.455), // Mushrif Park
  'IPS-06': p(25.268, 55.507), // Al Khawaneej farms
  'IPS-07': p(25.212, 55.238), // Jumeirah coastal park
  'IPS-08': p(25.075, 55.330), // Emirates Rd green belt
};

/** Which plant each sewage station drains to, and which station feeds which TSE plant supply. Drawn as thin lines. */
export const SEWER_TO_PLANT: Record<string, string> = {
  'SPS-06': 'STP-JA', 'SPS-07': 'STP-JA', 'SPS-15': 'STP-JA', 'SPS-05': 'STP-JA', 'SPS-04': 'STP-JA',
  'SPS-01': 'STP-WAR', 'SPS-02': 'STP-WAR', 'SPS-03': 'STP-WAR', 'SPS-08': 'STP-WAR', 'SPS-09': 'STP-WAR', 'SPS-11': 'STP-WAR', 'SPS-12': 'STP-WAR', 'SPS-13': 'STP-WAR',
  'SPS-10': 'STP-AA', 'SPS-14': 'STP-AA',
};
export const TSE_SUPPLY: [string, string][] = [
  ['STP-JA', 'IPS-02'], ['STP-JA', 'IPS-03'], ['STP-JA', 'IPS-08'], ['STP-JA', 'IPS-01'], ['IPS-01', 'IPS-07'],
  ['STP-WAR', 'IPS-04'], ['STP-WAR', 'IPS-05'], ['STP-AA', 'IPS-06'],
];
export interface MapLink { from: string; to: string; kind: 'sewer' | 'tse' }
export const LINKS: MapLink[] = [
  ...Object.entries(SEWER_TO_PLANT).map(([from, to]) => ({ from, to, kind: 'sewer' as const })),
  ...TSE_SUPPLY.map(([from, to]) => ({ from, to, kind: 'tse' as const })),
];
