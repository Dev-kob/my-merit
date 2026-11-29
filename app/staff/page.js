'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from '../../lib/supabase';
import { TopBar } from '../ui';
import { Verify, Record, Donors, Statues, Complaints } from './tabs';
import { Approvals, Audit, Users } from './admin';

// Staff + admin workspace. RLS lets staff read everything; admin-only tables (audit_log) simply come back empty for staff.
export default function StaffPage() {
  const router = useRouter();
  const [D, setD] = useState(null);
  const [tab, setTab] = useState('verify');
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

  const admin = D.me.role === 'admin';
  const count = {
    verify: D.dons.filter(x => x.status === 'pending').length,
    statues: D.statues.filter(x => x.engrave_status === 'pending' || x.engrave_status === 'review').length,
    complaints: D.complaints.filter(x => x.status === 'open').length,
    approvals: D.requests.filter(x => x.status === 'open').length,
  };
  const tabs = [['verify', 'ตรวจสลิป'], ['record', 'บันทึกการบริจาค'], ['donors', 'ผู้บริจาค'], ['statues', 'องค์พระ'], ['complaints', 'เรื่องแจ้ง'],
    ...(admin ? [['approvals', 'อนุมัติการแก้ไข'], ['audit', 'ประวัติการแก้ไข'], ['users', 'สิทธิ์ผู้ใช้']] : [])];
  const Body = { verify: Verify, record: Record, donors: Donors, statues: Statues, complaints: Complaints, approvals: Approvals, audit: Audit, users: Users }[tab];
  const logout = async () => { await sb.auth.signOut(); router.replace('/login'); };

  return (
    <>
      <TopBar onLogout={logout} />
      <main><div className="wrap">
        <div className="panel-h" style={{ marginBottom: 16 }}>
          <div><p className="eyebrow">{admin ? 'ผู้บริหาร' : 'เจ้าหน้าที่'}</p><h1>สวัสดี {D.me.full_name}</h1></div>
        </div>
        <div className="tabs" role="tablist">
          {tabs.map(([k, t]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>{t}{count[k] > 0 && <span className="badge">{count[k]}</span>}</button>
          ))}
        </div>
        <Body D={D} act={act} />
      </div></main>
      {toast && <div className="toast" role="status">{toast}</div>}
    </>
  );
}
