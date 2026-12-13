import { useState } from 'react';
import { AlertCircle, Droplets, Eye, EyeOff, Info, Moon, Sun } from 'lucide-react';
import { useStore } from '../store';
import logo from '../assets/astrikos-logo.png';
import bg from '../assets/login-dubai.jpg';

export function Login() {
  const login = useStore(s => s.login); const theme = useStore(s => s.theme); const toggleTheme = useStore(s => s.toggleTheme);
  const [u, setU] = useState(''); const [p, setP] = useState(''); const [show, setShow] = useState(false); const [err, setErr] = useState('');
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!u.trim() || !p) { setErr('Enter your username and password.'); return; }
    if (!login(u, p)) setErr('Incorrect username or password. Check the credentials and try again.');
  };
  return (
    <div className="login-page">
      <img className="login-bg" src={bg} alt="" aria-hidden="true" />
      <div className="login-left astk-aurora">
        <div className="logo-plate" style={{ alignSelf: 'flex-start' }}><img src={logo} alt="Astrikos" /></div>
        <div style={{ marginTop: 22, display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="crest-tile" style={{ width: 36, height: 36 }}><Droplets size={18} /></span>
          <span className="astk-eyebrow" style={{ fontSize: 12, letterSpacing: '0.16em' }}>Dubai Municipality</span>
        </div>
        <h1 className="login-title">Water Infrastructure Intelligence</h1>
        <p className="login-lead">Sewage Management and Irrigation (TSE)</p>
        <p className="login-desc">Astrikos sits above SCADA. SCADA detects and alarms. The platform diagnoses, predicts, recommends a solution, routes it for approval, tracks execution and verifies the outcome. It is advisory only: crews and operators make every change in SCADA.</p>
        <div className="login-steps" aria-label="Platform workflow">
          {['Diagnose', 'Predict', 'Recommend', 'Approve', 'Track', 'Verify'].map(s => <span key={s}><i />{s}</span>)}
        </div>
        <div style={{ marginTop: 18, fontSize: 11.5, color: 'var(--app-text-faint)' }}>Demo environment · Powered by Astrikos</div>
      </div>
      <div className="login-right">
        <button className="icon-btn login-theme" aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} onClick={toggleTheme}>{theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}</button>
        <form className="login-panel" onSubmit={submit} noValidate>
          <h2 className="astk-h3" style={{ fontFamily: 'Lexend Deca' }}>Sign in</h2>
          <div style={{ fontSize: 12, color: 'var(--app-text-muted)', marginTop: -6 }}>Dubai Municipality · Water Infrastructure Intelligence</div>
          <div className="app-field"><label className="app-label" htmlFor="u">Username</label><input id="u" className={`app-input ${err ? 'is-invalid' : ''}`} autoComplete="username" autoFocus value={u} onChange={e => { setU(e.target.value); setErr(''); }} /></div>
          <div className="app-field"><label className="app-label" htmlFor="p">Password</label>
            <div className="pw-wrap"><input id="p" type={show ? 'text' : 'password'} className={`app-input ${err ? 'is-invalid' : ''}`} autoComplete="current-password" value={p} onChange={e => { setP(e.target.value); setErr(''); }} />
              <button type="button" className="icon-btn" aria-label={show ? 'Hide password' : 'Show password'} onClick={() => setShow(!show)}>{show ? <EyeOff size={14} /> : <Eye size={14} />}</button></div></div>
          {err && <div className="callout callout-danger" role="alert" style={{ margin: 0 }}><span className="callout-icon"><AlertCircle size={15} /></span><div className="callout-body">{err}</div></div>}
          <button className="app-primary-btn btn-lg" type="submit" style={{ height: 42 }}>Sign in</button>
          <div className="demo-cred"><Info size={14} style={{ flexShrink: 0, marginTop: 2 }} /><span>Credentials are hardcoded for this proof of concept only: username <b className="mono">admin</b>, password <b className="mono">Astrikos2026</b>.</span></div>
        </form>
      </div>
    </div>
  );
}
