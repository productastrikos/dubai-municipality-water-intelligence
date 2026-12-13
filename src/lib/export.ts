import type { DocSection, DocSpec } from './doc';
import { slugify } from './doc';

export interface Sheet { name: string; cols: string[]; rows: (string | number)[][] }

export function buildSheets(doc: DocSpec, sections: DocSection[]): Sheet[] {
  const out: Sheet[] = []; const summary: (string | number)[][] = []; const notes: (string | number)[][] = [];
  sections.forEach(s => {
    if (s.type === 'kpis') s.items.forEach(i => summary.push([i.l, i.v, i.s ?? '']));
    else if (s.type === 'kv') s.rows.forEach(r => summary.push([r[0], r[1], '']));
    else if (s.type === 'chart') out.push({ name: s.title, cols: ['Period', ...s.series.map(x => x.name)], rows: s.labels.map((l, i) => [l, ...s.series.map(x => x.values[i] ?? '')]) });
    else if (s.type === 'table') out.push({ name: s.title, cols: s.cols, rows: s.rows });
    else if (s.type === 'ai') { notes.push([s.title, s.lead]); s.bullets.forEach(b => notes.push(['', b])); }
    else if (s.type === 'text') notes.push([s.title, s.text]);
  });
  return [{ name: 'Summary', cols: ['Item', 'Value', 'Note'], rows: [['Document', doc.title, doc.subtitle], ...doc.filters.map(f => [f.k, f.v, '']), ...summary] }, ...out, ...(notes.length ? [{ name: 'Notes', cols: ['Section', 'Text'], rows: notes }] : [])];
}

const today = () => new Date().toISOString().slice(0, 10);
export const fileName = (doc: DocSpec, ext: string, sheet?: string) => `${doc.slug.startsWith('dubai') ? '' : 'dubai-municipality_'}${doc.slug}${sheet ? `_${slugify(sheet)}` : ''}_${today()}.${ext}`;

function save(blob: Blob, name: string) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}
const esc = (v: string | number) => { const s = String(v); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

export function downloadCsv(sheet: Sheet, doc: DocSpec): string {
  const csv = [sheet.cols, ...sheet.rows].map(r => r.map(esc).join(',')).join('\r\n');
  const name = fileName(doc, 'csv', sheet.name); save(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), name); return name;
}
export async function downloadXlsx(sheets: Sheet[], doc: DocSpec): Promise<string> {
  const XLSX = await import('xlsx'); const wb = XLSX.utils.book_new();
  const used = new Set<string>();
  sheets.forEach(s => {
    const ws = XLSX.utils.aoa_to_sheet([s.cols, ...s.rows]);
    ws['!cols'] = s.cols.map((_, i) => ({ wch: Math.min(60, Math.max(10, ...[s.cols[i], ...s.rows.map(r => r[i])].map(v => String(v ?? '').length + 2))) }));
    let nm = s.name.replace(/[\\/?*[\]:]/g, ' ').slice(0, 28) || 'Sheet'; let k = 2; while (used.has(nm)) nm = `${nm.slice(0, 25)} ${k++}`; used.add(nm);
    XLSX.utils.book_append_sheet(wb, ws, nm);
  });
  const name = fileName(doc, 'xlsx'); XLSX.writeFile(wb, name); return name;
}
async function capture(nodes: HTMLElement[]) {
  const html2canvas = (await import('html2canvas')).default;
  return Promise.all(nodes.map(n => html2canvas(n, { scale: 2, backgroundColor: null, useCORS: true, logging: false })));
}
export async function downloadPdf(nodes: HTMLElement[], doc: DocSpec): Promise<string> {
  const { jsPDF } = await import('jspdf'); const canvases = await capture(nodes);
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  pdf.setProperties({ title: doc.title, subject: doc.subtitle, author: 'Astrikos' });
  canvases.forEach((c, i) => { if (i) pdf.addPage(); pdf.addImage(c.toDataURL('image/jpeg', 0.93), 'JPEG', 0, 0, 595.28, 841.89); });
  const name = fileName(doc, 'pdf'); pdf.save(name); return name;
}
export async function downloadPng(nodes: HTMLElement[], doc: DocSpec): Promise<string> {
  const canvases = await capture(nodes); let last = '';
  for (let i = 0; i < canvases.length; i++) {
    const blob: Blob = await new Promise(r => canvases[i].toBlob(b => r(b!), 'image/png'));
    last = fileName(doc, 'png', canvases.length > 1 ? `page-${i + 1}` : undefined); save(blob, last); await new Promise(r => setTimeout(r, 250));
  }
  return last;
}
