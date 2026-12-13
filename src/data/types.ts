export type PageId = 'hub' | 'diag' | 'twin' | 'stp' | 'tse' | 'gov' | 'exec';
export type Sector = 'all' | 'sewer' | 'tse';
export type Status = 'healthy' | 'warning' | 'critical';
export type KStatus = 'normal' | 'warning' | 'critical';
export type Level = 1 | 2 | 3 | 4;
export type AssetType = 'stp' | 'sps' | 'ips' | 'manhole' | 'chamber';
export type Sev = 'S1' | 'S2' | 'S3';
export type Tone = 'accent' | 'info' | 'success' | 'warning' | 'danger' | 'neutral';

export const ROLES: { level: Level; name: string; short: string; focus: string; scope: string; pages: string; approves: string }[] = [
  { level: 1, name: 'Operator', short: 'L1', focus: 'Live alarms for your station cluster', scope: 'Whole network · your cluster: Al Quoz & Business Bay (highlighted)', pages: 'All pages · Governance and Executive read-only', approves: 'L1 · routine actions (e.g. duty pump rotation)' },
  { level: 2, name: 'Supervisor', short: 'L2', focus: 'Shift-wide approvals and crew dispatch', scope: 'Shift-wide · all 15 sewage + 8 irrigation stations', pages: 'All pages', approves: 'L1–L2 · e.g. pre-draining a wet well, planned pump pull-out' },
  { level: 3, name: 'Plant Manager', short: 'L3', focus: 'Plant and network risk, cost and schedule changes', scope: 'Network-wide · 3 plants, 15 + 8 stations, 6 TSE zones', pages: 'All pages', approves: 'L1–L3 · e.g. tanker deployment, schedule and setpoint changes' },
  { level: 4, name: 'Director', short: 'L4', focus: 'KPIs, savings and outcomes', scope: 'Whole Water Infrastructure portfolio', pages: 'All pages', approves: 'L1–L4 · network-wide or high-cost actions' },
];
export const roleOf = (l: Level) => ROLES[l - 1];

export interface Asset {
  id: string; name: string; type: AssetType; lon: number; lat: number; sector: 'sewer' | 'tse';
  area: string; status: Status; risk: boolean; lastMaint: string; riskNote?: string;
}

export interface Step { text: string; owner: string; level: Level }
export interface Advisory {
  id: string; sev: Sev; pages: PageId[]; sector: 'sewer' | 'tse' | 'both'; assetId?: string; asset: string;
  scada: string; alarmAt: string; diagnosis: string; prediction: string; solution: string;
  conf: number; evidence: string[]; steps: Step[]; impact: string; level: Level;
  routedTo: Level; stage: number; status: 'open' | 'rejected' | 'cleared'; cost?: number; category: string;
  engine: string; source: 'seed' | 'kpi' | 'twin' | 'model'; kpiId?: string; created: number; escalateAt?: number;
  wo?: string;
}

export interface AuditEntry { id: string; t: number; role: string; level: Level; action: string; target: string; reason: string; advId?: string }
export interface WorkOrder { id: string; advId: string; title: string; asset: string; crew: string; created: number; status: 'Assigned' | 'In progress' | 'Done - awaiting verification' | 'Verified'; }
export interface Alarm { id: string; t: string; assetId: string; asset: string; text: string; sev: Sev; scada: 'Active' | 'Acknowledged in SCADA'; advId?: string; sector: 'sewer' | 'tse' }
