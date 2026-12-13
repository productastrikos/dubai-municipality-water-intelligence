import { useEffect } from 'react';
import { useStore } from './store';
import { Login } from './components/Login';
import { Shell } from './components/Shell';
import { KpiDrawer } from './components/Kpi';
import { AdvisoryDrawer } from './components/Advisory';
import { ChatDrawer } from './components/Chat';
import { UseCaseDrawer } from './components/UseCases';
import { ApprovalPopup } from './components/ApprovalPopup';
import { Studio } from './components/Studio';
import { Toasts } from './components/ui';
import { Hub } from './pages/Hub';
import { Diagnostics } from './pages/Diagnostics';
import { Twin } from './pages/Twin';
import { Stp } from './pages/Stp';
import { Tse } from './pages/Tse';
import { Governance } from './pages/Governance';
import { Executive } from './pages/Executive';

export default function App() {
  const auth = useStore(s => s.auth); const page = useStore(s => s.page); const theme = useStore(s => s.theme); const doTick = useStore(s => s.doTick);
  useEffect(() => { document.body.dataset.theme = theme; }, [theme]);
  useEffect(() => { if (!auth) return; const t = setInterval(doTick, 6000); return () => clearInterval(t); }, [auth, doTick]);
  if (!auth) return <><Login /><Toasts /></>;
  return (
    <>
      <Shell>
        {page === 'hub' && <Hub />}
        {page === 'diag' && <Diagnostics />}
        {page === 'twin' && <Twin />}
        {page === 'stp' && <Stp />}
        {page === 'tse' && <Tse />}
        {page === 'gov' && <Governance />}
        {page === 'exec' && <Executive />}
      </Shell>
      <KpiDrawer /><AdvisoryDrawer /><UseCaseDrawer /><ChatDrawer /><ApprovalPopup /><Studio /><Toasts />
    </>
  );
}
