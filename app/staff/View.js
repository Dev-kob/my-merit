'use client';
import { useState } from 'react';
import { fmt } from '../../lib/merit';
import { TopBar } from '../ui';
import { Verify, Record, Donors, Statues, Complaints } from './tabs';
import { Approvals, Audit, Users } from './admin';

// 24px line icons, one per tab.
const ICON = {
  verify: 'M9 12l2 2 4-4M7 3h7l5 5v13H7zM14 3v5h5',
  record: 'M12 5v14M5 12h14',
  donors: 'M16 19v-1a4 4 0 00-8 0v1M12 11a3 3 0 100-6 3 3 0 000 6M20 19v-1a3 3 0 00-2-2.8M4 19v-1a3 3 0 012-2.8',
  statues: 'M12 3l1.5 2.5L12 7l-1.5-1.5zM12 7a3 3 0 013 3v2H9v-2a3 3 0 013-3zM7 12h10l2 5H5zM4 17h16v3H4z',
  complaints: 'M4 5h16v11H8l-4 4zM8 9h8M8 12h5',
  approvals: 'M5 13l4 4L19 7',
  audit: 'M12 8v4l3 2M12 3a9 9 0 100 18 9 9 0 000-18',
  users: 'M12 11a3 3 0 100-6 3 3 0 000 6M6 20v-1a6 6 0 0112 0v1',
};
const Icon = ({ k, size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={ICON[k]} /></svg>
);

// Staff + admin workspace layout; data loading lives in page.js.
export default function StaffView({ D, act, onLogout }) {
  const [tab, setTab] = useState('verify');
  const admin = D.me.role === 'admin';
  const pending = D.dons.filter(x => x.status === 'pending');
  const verifiedSum = D.dons.filter(x => x.status === 'verified').reduce((s, x) => s + Number(x.amount), 0);
  const count = {
    verify: pending.length,
    statues: D.statues.filter(x => x.engrave_status === 'pending' || x.engrave_status === 'review').length,
    complaints: D.complaints.filter(x => x.status === 'open').length,
    approvals: D.requests.filter(x => x.status === 'open').length,
  };
  const tabs = [['verify', 'ตรวจสลิป'], ['record', 'บันทึกการบริจาค'], ['donors', 'ผู้บริจาค'], ['statues', 'องค์พระ'], ['complaints', 'เรื่องแจ้ง'],
    ...(admin ? [['approvals', 'อนุมัติการแก้ไข'], ['audit', 'ประวัติการแก้ไข'], ['users', 'สิทธิ์ผู้ใช้']] : [])];
  const kpis = [
    ['verify', 'สลิปรอตรวจ', count.verify, pending.length ? `รวม ${fmt(pending.reduce((s, x) => s + Number(x.amount), 0))} บาท` : 'ไม่มีงานค้าง', count.verify > 0],
    ['statues', 'องค์พระรอดำเนินการ', count.statues, `ครบแล้วทั้งหมด ${D.statues.length} องค์`, count.statues > 0],
    ['complaints', 'เรื่องแจ้งที่ยังไม่ปิด', count.complaints, `ทั้งหมด ${D.complaints.length} เรื่อง`, count.complaints > 0],
    ['donors', 'ยอดยืนยันแล้ว', fmt(verifiedSum), `บาท · ผู้บริจาค ${D.profiles.filter(p => p.role === 'donor').length} คน`, false],
  ];
  const Body = { verify: Verify, record: Record, donors: Donors, statues: Statues, complaints: Complaints, approvals: Approvals, audit: Audit, users: Users }[tab];
  const today = new Date().toLocaleDateString('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <>
      <TopBar onLogout={onLogout} />
      <main><div className="wrap stack">
        <section className="staff-hero">
          <div>
            <p className="eyebrow">{admin ? 'ผู้บริหาร' : 'เจ้าหน้าที่'} · {today}</p>
            <h1>สวัสดี {D.me.full_name}</h1>
            <p className="small" style={{ margin: '4px 0 0' }}>{count.verify ? `มีสลิปรอตรวจ ${count.verify} รายการ` : 'ไม่มีสลิปค้างตรวจ'}</p>
          </div>
          <button className="btn primary" onClick={() => setTab('record')}><Icon k="record" /> บันทึกการบริจาค</button>
        </section>

        <div className="kpis">
          {kpis.map(([k, label, value, note, hot]) => (
            <button key={k} className={`kpi kpi-btn${hot ? ' hot' : ''}`} onClick={() => setTab(k)}>
              <span className="kpi-ico"><Icon k={k} size={20} /></span>
              <span className="small muted">{label}</span>
              <b className="num">{value}</b>
              <span className="small muted">{note}</span>
            </button>
          ))}
        </div>

        <div>
          <nav className="ptabs" role="tablist">
            {tabs.map(([k, t]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)}>
                <Icon k={k} />{t}{count[k] > 0 && <span className="badge">{count[k]}</span>}
              </button>
            ))}
          </nav>
          <Body D={D} act={act} />
        </div>
      </div></main>
    </>
  );
}
