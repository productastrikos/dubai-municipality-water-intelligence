import { hash } from '../data/sim';

export const hourLabels = (n = 24, stepH = 1, future = 0) => {
  const now = Date.now(); const out: string[] = [];
  for (let i = -(n - 1); i <= future; i++) out.push(new Intl.DateTimeFormat('en-GB', { hour: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Dubai' }).format(new Date(now + i * stepH * 3600000)) + ':00');
  return out;
};
/** deterministic diurnal curve ending at roughly `base` now */
export function diurnal(base: number, amp: number, n: number, seed: string, noise = 0.25, stepH = 1, future = 0, drift = 0): number[] {
  const h0 = (new Date().getUTCHours() + 4) % 24; const s = hash(seed);
  return Array.from({ length: n + future }, (_, k) => {
    const i = k - (n - 1); const hr = (h0 + i * stepH + 240) % 24;
    const r = Math.sin(s + k * 12.9898) * 43758.5453; const jit = r - Math.floor(r) - 0.5;
    return base + amp * Math.sin(((hr - 9) / 24) * Math.PI * 2) + amp * 0.35 * Math.sin(((hr - 20) / 12) * Math.PI * 2) + jit * amp * noise + drift * (i / n);
  });
}
