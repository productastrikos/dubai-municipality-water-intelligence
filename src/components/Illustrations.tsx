import { useState } from 'react';
import type { UcId } from '../store';
import { ucById } from '../lib/usecases';

/* Original inline-SVG technical illustrations. Each loops silently for 6–10 s and needs no network.
   Colours come from theme tokens so they follow the dark and light themes. */
const ink = 'var(--app-border-strong)', soft = 'var(--app-surface-raised)', acc = 'var(--app-accent)', warn = 'var(--app-warning)', bad = 'var(--app-danger)', ok = 'var(--app-success)', info = 'var(--app-info)', teal = 'var(--app-teal)', mute = 'var(--app-text-faint)';
const D = (s: number) => ({ ['--d' as string]: `${s}s` } as React.CSSProperties);

function Balance() {
  return (
    <>
      <rect x="18" y="78" width="96" height="84" rx="10" fill={soft} stroke={ink} /><text x="66" y="104" textAnchor="middle" fontSize="11" fontWeight="700" fill={mute}>STP</text>
      <rect x="34" y="116" width="64" height="9" rx="4" fill={ink} /><rect className="il-shrink" style={D(8)} x="34" y="116" width="64" height="9" rx="4" fill={ok} />
      <text x="66" y="146" textAnchor="middle" fontSize="9" fill={mute}>output</text>
      <path d="M114 120 H190 M190 120 V54 H300 M190 120 H300 M190 120 V186 H300" fill="none" stroke={ink} strokeWidth="5" strokeLinecap="round" />
      <path className="il-dash" style={D(6)} d="M114 120 H190 M190 120 V54 H300 M190 120 H300 M190 120 V186 H300" fill="none" stroke={info} strokeWidth="2.4" strokeLinecap="round" />
      {[[300, 28, 'Z1', ok], [300, 96, 'Z4', bad], [300, 160, 'Z5', warn]].map(([x, y, n, c]) => (<g key={n as string}><rect x={x as number} y={y as number} width="92" height="52" rx="10" fill={soft} stroke={c as string} strokeWidth="1.6" /><text x={(x as number) + 46} y={(y as number) + 31} textAnchor="middle" fontSize="12" fontWeight="700" fill={c as string}>{n as string}</text></g>))}
      <path className="il-dash rev" style={D(6)} d="M346 80 V96 M346 148 V160" stroke={warn} strokeWidth="2.4" fill="none" strokeLinecap="round" />
      <path d="M392 54 H430 V122 H392" fill="none" stroke={acc} strokeWidth="2" strokeDasharray="4 4" /><text x="436" y="92" fontSize="9" fill={acc} transform="rotate(90 436 92)">reallocate</text>
    </>
  );
}
function Blockage() {
  return (
    <>
      <rect x="20" y="96" width="300" height="48" rx="10" fill={soft} stroke={ink} />
      <path className="il-dash slow" style={D(9)} d="M32 120 H300" stroke={info} strokeWidth="2.4" strokeLinecap="round" fill="none" />
      <ellipse className="il-grow" style={{ ...D(8), transformOrigin: '250px 134px' }} cx="250" cy="134" rx="46" ry="12" fill={warn} />
      <text x="250" y="86" textAnchor="middle" fontSize="10" fontWeight="700" fill={warn}>DR-S-14 · deposit</text>
      <rect x="352" y="40" width="90" height="150" rx="8" fill={soft} stroke={ink} /><rect className="il-fill" style={{ ...D(8), transformOrigin: '397px 190px' }} x="354" y="42" width="86" height="146" fill={bad} opacity=".55" />
      <text x="397" y="30" textAnchor="middle" fontSize="10" fontWeight="700" fill={mute}>wet well</text>
      <path d="M320 120 H352" stroke={ink} strokeWidth="5" />
      <path d="M20 190 q40 -26 80 0 t80 0 t80 0 t80 0" fill="none" stroke={mute} strokeWidth="1.4" opacity=".6" /><text x="24" y="212" fontSize="9" fill={mute}>flow ↓</text>
    </>
  );
}
function Pump() {
  return (
    <>
      <circle cx="120" cy="120" r="64" fill={soft} stroke={ink} strokeWidth="2" />
      <g className="il-spin" style={{ ...D(6), transformOrigin: '120px 120px' }}>{[0, 60, 120, 180, 240, 300].map(a => <path key={a} d="M120 120 L120 66 Q142 78 132 112 Z" fill={acc} opacity=".85" transform={`rotate(${a} 120 120)`} />)}</g>
      <circle cx="120" cy="120" r="9" fill={ink} /><rect x="184" y="104" width="64" height="32" rx="6" fill={soft} stroke={ink} />
      <g transform="translate(262 40)"><rect width="196" height="86" rx="10" fill={soft} stroke={ink} /><text x="10" y="18" fontSize="9" fontWeight="700" fill={mute}>VIBRATION mm/s</text>
        <path className="il-wave" style={D(7)} d="M10 56 q8 -26 16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0 t16 0" fill="none" stroke={bad} strokeWidth="2" /></g>
      <g transform="translate(262 140)"><rect width="196" height="64" rx="10" fill={soft} stroke={ink} /><text x="10" y="18" fontSize="9" fontWeight="700" fill={mute}>HEALTH SCORE</text><rect x="10" y="30" width="176" height="10" rx="5" fill={ink} /><rect className="il-health" style={D(8)} x="10" y="30" width="176" height="10" rx="5" fill={warn} /><text x="10" y="56" fontSize="9" fill={mute}>remaining life ≈ 16 d</text></g>
    </>
  );
}
function Stp() {
  return (
    <>
      <rect x="40" y="70" width="270" height="124" rx="12" fill={soft} stroke={ink} strokeWidth="2" /><path d="M40 108 H310" stroke={info} strokeWidth="2" opacity=".6" />
      {[70, 120, 170, 220, 270].map((x, i) => <circle key={x} className="il-bubble" style={{ ...D(6 + (i % 3)), animationDelay: `${i * 0.7}s` }} cx={x} cy="180" r="4" fill="none" stroke={teal} strokeWidth="1.6" />)}
      {[95, 195, 245].map((x, i) => <circle key={x} className="il-bubble" style={{ ...D(7 + (i % 2)), animationDelay: `${i * 1.1}s` }} cx={x} cy="186" r="3" fill="none" stroke={teal} strokeWidth="1.4" />)}
      <rect x="326" y="50" width="120" height="144" rx="10" fill={soft} stroke={ink} /><text x="338" y="70" fontSize="9" fontWeight="700" fill={mute}>DO mg/L</text>
      <path d="M338 160 H434" stroke={ok} strokeDasharray="3 3" /><text x="338" y="154" fontSize="8" fill={ok}>target 1.9</text>
      <path className="il-do" style={D(9)} d="M338 90 L360 92 L384 100 L408 128 L434 150" fill="none" stroke={warn} strokeWidth="2.4" strokeLinecap="round" />
      <text x="175" y="62" textAnchor="middle" fontSize="10" fontWeight="700" fill={mute}>aeration basin · lower in steps</text>
    </>
  );
}
function Irrigation() {
  return (
    <>
      <circle className="il-sun" style={{ ...D(10), transformOrigin: '240px 200px' }} cx="240" cy="40" r="20" fill={warn} />
      <path d="M40 200 Q240 -40 440 200" fill="none" stroke={ink} strokeDasharray="4 5" /><rect x="0" y="196" width="480" height="44" fill={soft} /><path d="M0 196 H480" stroke={ink} />
      {[110, 200, 290, 380].map((x, i) => <g key={x}><rect x={x - 5} y="176" width="10" height="22" rx="3" fill={ink} />{[-1, 0, 1].map(k => <path key={k} className="il-spray" style={{ ...D(6), animationDelay: `${i * 0.5}s` }} d={`M${x} 176 q${k * 26} -46 ${k * 40} 0`} fill="none" stroke={info} strokeWidth="2" strokeLinecap="round" />)}</g>)}
      <g transform="translate(330 38)"><rect width="130" height="46" rx="8" fill={soft} stroke={ink} /><text x="8" y="16" fontSize="9" fontWeight="700" fill={mute}>ET₀ mm/day</text><path className="il-dash" style={D(8)} d="M8 38 L28 30 L48 24 L68 18 L88 28 L108 34 L122 26" fill="none" stroke={acc} strokeWidth="2" /></g>
    </>
  );
}
function Anomaly() {
  return (
    <>
      <rect x="20" y="96" width="120" height="48" rx="10" fill={soft} stroke={ink} /><text x="80" y="124" textAnchor="middle" fontSize="11" fontWeight="700" fill={ok}>pump OK</text>
      <path d="M140 120 H300 M340 120 H460" stroke={ink} strokeWidth="6" strokeLinecap="round" /><path className="il-dash" style={D(6)} d="M140 120 H290" stroke={info} strokeWidth="2.4" fill="none" strokeLinecap="round" /><path className="il-dash slow" style={D(10)} d="M350 120 H460" stroke={info} strokeWidth="2.4" fill="none" strokeLinecap="round" opacity=".5" />
      <g transform="translate(320 120)"><path className="il-valve" style={{ ...D(8), transformOrigin: '0 0' }} d="M-8 -26 L8 -26 L0 0 Z" fill={bad} /><path d="M-8 26 L8 26 L0 0 Z" fill={bad} /><circle r="5" fill={bad} /><text y="48" textAnchor="middle" fontSize="9" fontWeight="700" fill={bad}>CH-08 restriction</text></g>
      <g transform="translate(372 36)"><circle cx="40" cy="40" r="34" fill={soft} stroke={ink} /><path className="il-needle" style={{ ...D(8), transformOrigin: '40px 40px' }} d="M40 40 L40 14" stroke={bad} strokeWidth="3" strokeLinecap="round" /><text x="40" y="76" textAnchor="middle" fontSize="9" fill={mute}>bar</text></g>
      <g transform="translate(60 36)"><circle cx="40" cy="40" r="34" fill={soft} stroke={ink} /><path d="M40 40 L58 22" stroke={ok} strokeWidth="3" strokeLinecap="round" /><text x="40" y="76" textAnchor="middle" fontSize="9" fill={mute}>discharge</text></g>
    </>
  );
}
const SCENES: Record<UcId, () => JSX.Element> = { balance: Balance, blockage: Blockage, pump: Pump, stp: Stp, irrigation: Irrigation, 'tse-anomaly': Anomaly };

export function Illustration({ id, small }: { id: UcId; small?: boolean }) {
  const S = SCENES[id];
  return <svg className={`il ${small ? 'il-sm' : ''}`} viewBox="0 0 480 240" role="img" aria-label={`${ucById(id).title} illustration`} preserveAspectRatio="xMidYMid slice"><S /></svg>;
}

/** Hero for a use case. Shows /assets/<name> when the file exists, otherwise the built-in animation. */
export function MediaSlot({ id }: { id: UcId }) {
  const m = ucById(id).media; const [img, setImg] = useState(false); const [vid, setVid] = useState(false);
  return (
    <figure className="uc-media">
      <Illustration id={id} />
      <img src={m.heroImage} alt="" className={img && !vid ? 'on' : ''} onLoad={() => setImg(true)} onError={() => setImg(false)} />
      <video src={m.video} className={vid ? 'on' : ''} autoPlay muted loop playsInline onLoadedData={() => setVid(true)} onError={() => setVid(false)} />
      {m.caption && <figcaption>{m.caption}</figcaption>}
    </figure>
  );
}
