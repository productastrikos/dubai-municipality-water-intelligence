/** Deterministic forecast: least squares on the last min(n,14) de-seasonalised points + phase profile; 95% band ± 1.96·σ·√min(h,4). */
export interface Fc { fc: number[]; lo: number[]; hi: number[]; sigma: number }

export function forecast(y: number[], h: number, period = 4, bounds?: [number, number], int = false): Fc {
  const n = y.length;
  const m = Math.min(n, 14);
  // seasonal profile from residuals around a moving mean
  const seas = new Array(period).fill(0), cnt = new Array(period).fill(0);
  if (n >= period * 3) {
    for (let i = 0; i < n; i++) {
      const a = Math.max(0, i - period / 2), b = Math.min(n - 1, i + period / 2);
      let s = 0, c = 0; for (let j = a; j <= b; j++) { s += y[j]; c++; }
      seas[i % period] += y[i] - s / c; cnt[i % period]++;
    }
    for (let k = 0; k < period; k++) seas[k] = cnt[k] ? seas[k] / cnt[k] : 0;
    const mean = seas.reduce((p: number, c: number) => p + c, 0) / period; for (let k = 0; k < period; k++) seas[k] -= mean;
  }
  const des = y.map((v, i) => v - seas[i % period]);
  const xs = Array.from({ length: m }, (_, i) => n - m + i);
  const ys = des.slice(n - m);
  const mx = xs.reduce((p, c) => p + c, 0) / m, my = ys.reduce((p, c) => p + c, 0) / m;
  let sxx = 0, sxy = 0; xs.forEach((x, i) => { sxx += (x - mx) ** 2; sxy += (x - mx) * (ys[i] - my); });
  const slope = sxx ? sxy / sxx : 0; const icpt = my - slope * mx;
  const res = ys.map((v, i) => v - (icpt + slope * xs[i]));
  const sigma = Math.sqrt(res.reduce((p, c) => p + c * c, 0) / Math.max(1, m - 2));
  const fc: number[] = [], lo: number[] = [], hi: number[] = [];
  const clampV = (v: number) => { let r = v; if (bounds) r = Math.min(bounds[1], Math.max(bounds[0], r)); return int ? Math.round(r) : r; };
  // anchor: forecast[now] joins actual[now]; step 1 is the first forecast point
  const lastFit = icpt + slope * (n - 1) + seas[(n - 1) % period];
  const shift = y[n - 1] - lastFit;
  for (let k = 1; k <= h; k++) {
    const v = icpt + slope * (n - 1 + k) + seas[(n - 1 + k) % period] + shift;
    const w = 1.96 * sigma * Math.sqrt(Math.min(k, 4)) + 1e-9;
    fc.push(clampV(v)); lo.push(clampV(v - w)); hi.push(clampV(v + w));
  }
  return { fc, lo, hi, sigma };
}
