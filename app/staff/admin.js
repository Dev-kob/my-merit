'use client';
import { useState } from 'react';
import { sb } from '../../lib/supabase';
import { calc, fmt, phoneFmt } from '../../lib/merit';
import { Chip } from '../ui';

const REQ = { open: ['รออนุมัติ', 'c-warn'], approved: ['อนุมัติแล้ว', 'c-ok'], rejected: ['ไม่อนุมัติ', 'c-neutral'] };
const thTime = t => new Date(t).toLocaleString('th-TH', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/* ---------- อนุมัติการแก้ไขยอด (decide_edit_request is admin-only in the database too) ---------- */
export function Approvals({ D, act }) {
  if (!D.requests.length) return <section className="panel"><p className="muted" style={{ margin: 0 }}>ยังไม่มีคำขอแก้ไขยอด</p></section>;
  return <div className="stack">{D.requests.map(r => {
    const x = D.dons.find(d => d.id === r.donation_id), b = D.benById[x.beneficiary_id], d = D.byId[b.donor_id];
    const after = Number(b.total_verified) - Number(x.amount) + Number(r.new_amount);
    const made = D.statues.filter(s => s.beneficiary_id === b.id).length;
    const drops = r.status === 'open' && calc(after).statues < made;
    const decide = ok => act(sb.rpc('decide_edit_request', { p_id: r.id, p_approve: ok }), ok ? 'อนุมัติการแก้ไขแล้ว' : 'ไม่อนุมัติการแก้ไข');
    return (
      <section key={r.id} className="panel stack" style={{ gap: 12 }}>
        <div className="panel-h" style={{ margin: 0 }}><h2>ขอแก้ไขยอด {x.receipt_no}</h2><Chip v={REQ[r.status]} /></div>
        <dl className="kv small">
          <dt>ผู้บริจาค</dt><dd>{d.full_name}</dd><dt>ชื่อที่ร่วมบุญ</dt><dd>{b.name}</dd>
          <dt>จำนวนเงิน</dt><dd className="num"><s>{fmt(x.amount)}</s> → <b>{fmt(r.new_amount)}</b> บาท</dd>
          <dt>ผู้ขอ</dt><dd>{D.byId[r.requested_by]?.full_name} · {thTime(r.created_at)}</dd><dt>เหตุผล</dt><dd>{r.reason}</dd>
        </dl>
        {drops && <div className="notice warn">หากอนุมัติ ยอดชื่อนี้จะเหลือ {fmt(after)} บาท และองค์ที่ {made} จะเปลี่ยนเป็น “รอตรวจสอบยอด” (ระบบไม่ลบองค์พระเอง)</div>}
        {r.status === 'open' && <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button className="btn" onClick={() => decide(false)}>ไม่อนุมัติ</button>
          <button className="btn primary" onClick={() => decide(true)}>อนุมัติการแก้ไข</button></div>}
      </section>
    );
  })}</div>;
}

/* ---------- ประวัติการแก้ไข (append-only audit_log) ---------- */
const TABLES = { profiles: 'บัญชีผู้ใช้', beneficiaries: 'ชื่อผู้รับบุญ', donations: 'การบริจาค', statues: 'องค์พระ', edit_requests: 'คำขอแก้ไข', complaints: 'เรื่องแจ้ง' };
const ACTIONS = { INSERT: 'เพิ่ม', UPDATE: 'แก้ไข', DELETE: 'ลบ' };
function detail(a) {
  const n = a.new_data || {}, o = a.old_data || {};
  const changed = Object.keys(n).filter(k => !['updated_at', 'verified_at', 'engraved_at', 'gifted_at'].includes(k) && JSON.stringify(n[k]) !== JSON.stringify(o[k]));
  if (a.action === 'INSERT') return n.name || n.inscription || n.full_name || (n.amount && `${fmt(n.amount)} บาท`) || n.message || '';
  return changed.map(k => `${k}: ${o[k] ?? '—'} → ${n[k] ?? '—'}`).join(' · ');
}
export function Audit({ D }) {
  return (
    <section className="panel"><div className="panel-h"><h2>ประวัติการบันทึกและแก้ไข</h2><span className="small muted">200 รายการล่าสุด · ลบหรือแก้ไม่ได้</span></div>
      <div className="tbl-wrap"><table><thead><tr><th>เวลา</th><th>ผู้ทำรายการ</th><th>รายการ</th><th>รายละเอียด</th></tr></thead><tbody>
        {D.audit.map(a => <tr key={a.id}>
          <td className="num small" style={{ whiteSpace: 'nowrap' }}>{thTime(a.at)}</td>
          <td>{a.actor ? D.byId[a.actor]?.full_name || '—' : 'ระบบ'}</td>
          <td>{ACTIONS[a.action] || a.action}{TABLES[a.table_name] || a.table_name} <span className="small muted">#{a.row_id.slice(0, 8)}</span></td>
          <td className="small muted" style={{ wordBreak: 'break-word' }}>{detail(a)}</td>
        </tr>)}
      </tbody></table></div>
    </section>
  );
}

/* ---------- สิทธิ์ผู้ใช้: the profiles_guard trigger also blocks role changes by non-admins ---------- */
const ROLES = { donor: 'ผู้บริจาค', staff: 'เจ้าหน้าที่', admin: 'ผู้บริหาร' };
export function Users({ D, act }) {
  const [q, setQ] = useState('');
  const s = q.trim().replace(/-/g, '');
  const rows = D.profiles.filter(p => s ? p.full_name.includes(s) || p.phone.includes(s) : p.role !== 'donor');
  const setRole = (p, role) => {
    if (p.id === D.me.id && role !== 'admin' && !window.confirm('ลดสิทธิ์ตัวเอง จะเข้าหน้าผู้บริหารไม่ได้อีก ยืนยัน?')) return;
    act(sb.from('profiles').update({ role }).eq('id', p.id), `เปลี่ยนสิทธิ์ ${p.full_name} เป็น${ROLES[role]}แล้ว`);
  };
  return (
    <section className="panel">
      <div className="panel-h"><h2>สิทธิ์ผู้ใช้งาน</h2>
        <input type="search" placeholder="ค้นหาชื่อหรือเบอร์โทร เพื่อตั้งเป็นเจ้าหน้าที่" value={q} onChange={e => setQ(e.target.value)} style={{ maxWidth: 320 }} /></div>
      <p className="small muted" style={{ margin: '0 0 10px' }}>{s ? 'ผลการค้นหา' : 'เจ้าหน้าที่และผู้บริหารทั้งหมด · ค้นหาเพื่อตั้งผู้บริจาคเป็นเจ้าหน้าที่'}</p>
      <div className="tbl-wrap"><table><thead><tr><th>ชื่อ</th><th>เบอร์โทร</th><th>สิทธิ์</th></tr></thead><tbody>
        {rows.map(p => <tr key={p.id}>
          <td>{p.full_name}</td><td className="num">{phoneFmt(p.phone)}</td>
          <td><select value={p.role} onChange={e => setRole(p, e.target.value)} style={{ maxWidth: 180 }}>
            {Object.entries(ROLES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}</select></td>
        </tr>)}
      </tbody></table></div>
    </section>
  );
}
