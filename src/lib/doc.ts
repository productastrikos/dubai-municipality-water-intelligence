export type DocSection =
  | { type: 'kpis'; title: string; items: { v: string; l: string; s?: string }[] }
  | { type: 'chart'; title: string; kind: 'line' | 'bar'; labels: string[]; series: { name: string; values: (number | null)[]; style?: 'solid' | 'dashed' | 'dotted' }[] }
  | { type: 'table'; title: string; cols: string[]; rows: (string | number)[][] }
  | { type: 'ai'; title: string; lead: string; bullets: string[] }
  | { type: 'text'; title: string; text: string }
  | { type: 'kv'; title: string; rows: [string, string][] };

export interface DocSpec {
  product: string; title: string; subtitle: string; slug: string;
  filters: { k: string; v: string }[];
  sections: DocSection[];
}
export const slugify = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
