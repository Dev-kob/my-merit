'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from '../../lib/supabase';
import { TopBar } from '../ui';
import StaffView from './View';

// Staff + admin workspace. RLS lets staff read everything; admin-only tables (audit_log) simply come back empty for staff.
export default function StaffPage() {
  const router = useRouter();
  const [D, setD] = useState(null);
  const [toast, setToast] = useState('');

  const load = useCallback(async () => {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return router.replace('/login');
    // shortcut: loads every row at once; fine for one temple's volume, page the queries if donations pass ~10,000
    const [p, b, d, s, c, r, a] = await Promise.all([
      sb.from('profiles').select('*').order('created_at'),
      sb.from('beneficiary_progress').select('*'),
      sb.from('donations').select('*').order('id', { ascending: false }),
      sb.from('statues').select('*').order('created_at'),
      sb.from('complaints').select('*').order('created_at', { ascending: false }),
      sb.from('edit_requests').select('*').order('created_at', { ascending: false }),
      sb.from('audit_log').select('*').order('at', { ascending: false }).limit(200),
    ]);
    const profiles = p.data || [], me = profiles.find(x => x.id === user.id);
    if (!me || me.role === 'donor') return router.replace('/');
    const byId = Object.fromEntries(profiles.map(x => [x.id, x]));
    const bens = b.data || [], benById = Object.fromEntries(bens.map(x => [x.id, x]));
    setD({ me, profiles, byId, bens, benById, dons: d.data || [], statues: s.data || [], complaints: c.data || [], requests: r.data || [], audit: a.data || [] });
  }, [router]);
  useEffect(() => { load(); }, [load]);

  // Runs one write, reports it, and reloads so every tab shows the database's result (triggers may change other rows).
  const act = useCallback(async (promise, okMsg) => {
    const { error } = await promise;
    setToast(error ? 'ไม่สำเร็จ: ' + error.message : okMsg);
    setTimeout(() => setToast(''), 3400);
    if (!error) await load();
    return !error;
  }, [load]);

  if (!D) return <><TopBar /><main><div className="wrap"><p className="muted">กำลังโหลด…</p></div></main></>;
  const logout = async () => { await sb.auth.signOut(); router.replace('/login'); };
  return <>
    <StaffView D={D} act={act} onLogout={logout} />
    {toast && <div className="toast" role="status">{toast}</div>}
  </>;
}
