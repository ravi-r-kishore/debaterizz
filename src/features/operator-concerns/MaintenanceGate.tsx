// Wraps the whole app (see App.tsx): shows BackSoon to everyone but staff while maintenance is on.
import { useEffect, useState, type ReactNode } from 'react';
import { getSupabase } from '../../lib/supabase';
import { isMaintenanceOn } from './api';
import { BackSoon } from './BackSoon';

// The two adults and the sign-in pages stay reachable so the switch can be turned off.
const OPEN_PATHS = ['/login', '/operator', '/verify-authenticator', '/enrol-authenticator'];

/** While the maintenance switch is on, everyone but the Operator and Deputy sees the Back soon page. */
export function MaintenanceGate({ isStaff, children }: { isStaff: boolean; children: ReactNode }) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    let live = true;
    void isMaintenanceOn(getSupabase())
      .then((v) => live && setOn(v))
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);
  const path = window.location.pathname;
  const open = isStaff || OPEN_PATHS.some((p) => path === p || path.startsWith(`${p}/`));
  return on && !open ? <BackSoon /> : <>{children}</>;
}
