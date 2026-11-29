'use client';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from '../lib/supabase';
import { TopBar } from './ui';

// Sends each user to their own screen; the database (RLS) is what actually limits what they can see.
export default function Home() {
  const router = useRouter();
  const [staff, setStaff] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => {
    (async () => {
      const { data: { user } } = await sb.auth.getUser();
      if (!user) return router.replace('/login');
      const { data, error } = await sb.from('profiles').select('role').eq('id', user.id).single();
      if (error) return setErr(`โหลดข้อมูลผู้ใช้ไม่สำเร็จ: ${error.message}`);
      if (data.role === 'donor') router.replace('/donor'); else setStaff(true);
    })();
  }, [router]);
  const logout = async () => { await sb.auth.signOut(); router.replace('/login'); };
  return (
    <>
      <TopBar onLogout={staff || err ? logout : null} />
      <main><div className="wrap">
        {err ? <div className="notice crit">{err}</div> : staff ?<div className="panel"><h2>หน้าเจ้าหน้าที่</h2><p className="muted">กำลังพัฒนา (สัปดาห์ที่ 3)</p></div> : <p className="muted">กำลังโหลด…</p>}
      </div></main>
    </>
  );
}
