'use client';
import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb } from '../../lib/supabase';
import { GOAL, CHANNELS, ENGRAVE, GIFT, DSTAT, fmt, thDate, phoneFmt } from '../../lib/merit';
import { Buddha, Chip, Modal, TopBar } from '../ui';
import { NameFields, emptyName, saveName } from './NameFields';
import Donate from './Donate';

// Donor portal. RLS returns only this donor's own names, donations and statues.
export default function DonorPage() {
  const router = useRouter();
  const [me, setMe] = useState(null);
  const [bens, setBens] = useState([]);
  const [statues, setStatues] = useState([]);
  const [dons, setDons] = useState([]);
  const [modal, setModal] = useState(null);

  const load = useCallback(async () => {
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return router.replace('/login');
    const [p, b, s, d] = await Promise.all([
      sb.from('profiles').select('*').eq('id', user.id).single(),
      sb.from('beneficiary_progress').select('*'),
      sb.from('statues').select('beneficiary_id, statue_no, engrave_status, gift_status').order('statue_no'),
      sb.from('donations').select('id, receipt_no, beneficiary_id, transfer_date, amount, channel, status, reject_reason').order('transfer_date', { ascending: false }).order('id', { ascending: false }),
    ]);
    if (p.data?.role !== 'donor') return router.replace('/');
    setMe(p.data);
    setBens((b.data || []).sort((x, y) => (y.relation === 'ตนเอง') - (x.relation === 'ตนเอง') || x.name.localeCompare(y.name, 'th')));
    setStatues(s.data || []);
    setDons(d.data || []);
    if (p.data.must_change_password) setModal({ kind: 'password', forced: true });
  }, [router]);
  useEffect(() => { load(); }, [load]);

  if (!me) return <><TopBar /><main><div className="wrap"><p className="muted">กำลังโหลด…</p></div></main></>;

  const logout = async () => { await sb.auth.signOut(); router.replace('/login'); };
  const benName = id => bens.find(b => b.id === id)?.name || '';
  const total = bens.reduce((s, b) => s + Number(b.total_verified), 0);
  const pending = dons.filter(x => x.status === 'pending');
  const close = () => setModal(null);

  return (
    <>
      <TopBar onLogout={logout} />
      <main><div className="wrap stack">
        <div className="hello">
          <div><p className="eyebrow">สวัสดี</p><h1>{me.full_name}</h1></div>
          <button className="btn primary big" onClick={() => setModal({ kind: 'donate' })}>ร่วมบุญ</button>
        </div>

        <section className="panel">
          <div className="sumline">
            <div><span className="small muted">ยอดร่วมบุญทุกชื่อ</span><span className="big num">{fmt(total)} <small style={{ fontSize: '.9rem' }}>บาท</small></span></div>
            <div><span className="small muted">องค์พระที่สะสมครบ</span><span className="big num">{statues.length} <small style={{ fontSize: '.9rem' }}>องค์</small></span></div>
            <div><span className="small muted">ชื่อที่ร่วมบุญ</span><span className="big num">{bens.length} <small style={{ fontSize: '.9rem' }}>ชื่อ</small></span></div>
          </div>
          {pending.length > 0 && <div className="notice warn" style={{ marginTop: 14 }}>มี {pending.length} รายการ รวม {fmt(pending.reduce((s, x) => s + Number(x.amount), 0))} บาท รอเจ้าหน้าที่ตรวจสลิป ยอดจะเพิ่มเมื่อยืนยันแล้ว</div>}
        </section>

        <section className="stack" style={{ gap: 12 }}>
          <div className="panel-h" style={{ margin: 0 }}><h2>ชื่อที่ร่วมบุญ</h2><span className="small muted">ทุก 10,000 บาทของแต่ละชื่อ = องค์พระ 1 องค์ จารึกชื่อนั้นที่ฐาน</span></div>
          <div className="bens">
            {bens.map(b => (
              <article key={b.id} className="panel ben">
                <div className="ben-top"><Buddha pct={Math.round((Number(b.progress) / GOAL) * 100)} />
                  <div style={{ minWidth: 0 }}>
                    <div className="ben-name">{b.name}</div>
                    <div className="small muted">{b.relation}{b.is_deceased ? ' · ผู้ล่วงลับ' : ''}</div>
                    <div className="num" style={{ marginTop: 6 }}><b>{fmt(b.total_verified)}</b> <span className="small muted">บาทสะสม</span></div>
                  </div></div>
                <div className="small">องค์ที่ {b.statues_earned + 1}: {fmt(b.progress)} / {fmt(GOAL)} บาท · อีก <b className="num">{fmt(b.remaining)}</b> บาท
                  {Number(b.total_pending) > 0 && <> <span className="chip c-warn">+{fmt(b.total_pending)} รอตรวจ</span></>}</div>
                {statues.filter(s => s.beneficiary_id === b.id).map(s => (
                  <div key={s.statue_no} className="statue-line"><b>องค์ที่ {s.statue_no}</b><Chip v={ENGRAVE[s.engrave_status]} /><Chip v={GIFT[s.gift_status]} /></div>
                ))}
                <button className="btn" onClick={() => setModal({ kind: 'donate', bid: b.id })}>ร่วมบุญให้ชื่อนี้</button>
              </article>
            ))}
            <button className="addcard" onClick={() => setModal({ kind: 'name' })}><b>+</b><span>เพิ่มชื่อผู้รับบุญ</span><span className="small">ให้ตนเอง คนในครอบครัว หรืออุทิศแด่ผู้ล่วงลับ</span></button>
          </div>
        </section>

        <div className="grid2">
          <section className="panel"><div className="panel-h"><h2>ประวัติการร่วมบุญ</h2><span className="small muted">{dons.length} รายการ</span></div>
            {dons.length === 0 ? <p className="muted small">ยังไม่มีรายการ</p> :
              <div className="tbl-wrap"><table><thead><tr><th>วันที่</th><th>ให้ชื่อ</th><th className="r">บาท</th><th>สถานะ</th></tr></thead><tbody>
                {dons.map(x => (
                  <tr key={x.id}>
                    <td className="num" style={{ whiteSpace: 'nowrap' }}>{thDate(x.transfer_date)}</td>
                    <td>{benName(x.beneficiary_id)}<div className="small muted">{CHANNELS[x.channel]}{x.receipt_no ? ` · ${x.receipt_no}` : ''}</div>
                      {x.reject_reason && <div className="small" style={{ color: 'var(--crit)' }}>{x.reject_reason}</div>}</td>
                    <td className="r num">{fmt(x.amount)}</td>
                    <td><Chip v={DSTAT[x.status]} /></td>
                  </tr>
                ))}
              </tbody></table></div>}
          </section>
          <section className="panel"><div className="panel-h"><h2>บัญชีของฉัน</h2></div>
            <dl className="kv small"><dt>รหัสผู้บริจาค</dt><dd className="num">{me.donor_code}</dd><dt>เบอร์โทร</dt><dd className="num">{phoneFmt(me.phone)}</dd></dl>
            <p className="small muted" style={{ margin: '12px 0 0' }}>ท่านเห็นได้เฉพาะยอดและชื่อที่ท่านร่วมบุญเท่านั้น</p>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 14 }}>
              <button className="btn small" onClick={() => setModal({ kind: 'complaint' })}>แจ้งข้อมูลไม่ถูกต้อง</button>
              <button className="btn small" onClick={() => setModal({ kind: 'password' })}>เปลี่ยนรหัสผ่าน</button>
            </div>
          </section>
        </div>
      </div></main>

      {modal?.kind === 'donate' && <Donate me={me} bens={bens} startBid={modal.bid} onClose={close} onSent={load} />}
      {modal?.kind === 'name' && <AddName me={me} onClose={close} onDone={() => { close(); load(); }} />}
      {modal?.kind === 'complaint' && <Complaint onClose={close} />}
      {modal?.kind === 'password' && <Password forced={modal.forced} onClose={close} />}
    </>
  );
}

function AddName({ me, onClose, onDone }) {
  const [v, setV] = useState(emptyName);
  const [err, setErr] = useState('');
  const save = async () => { const r = await saveName(me.id, v); r.error ? setErr(r.error) : onDone(); };
  return <Modal><h2>เพิ่มชื่อผู้รับบุญ</h2>
    <div className="form" style={{ marginTop: 14 }}><NameFields v={v} onChange={setV} /></div>
    <div className="err" role="alert" style={{ marginTop: 10 }}>{err}</div>
    <div className="mfoot"><button className="btn" onClick={onClose}>ยกเลิก</button><button className="btn primary" onClick={save}>บันทึก</button></div>
  </Modal>;
}

function Complaint({ onClose }) {
  const [msg, setMsg] = useState('');
  const [state, setState] = useState('');
  const send = async () => {
    if (msg.trim().length < 5) return setState('กรุณาอธิบายรายละเอียด');
    const { error } = await sb.from('complaints').insert({ message: msg.trim() });
    setState(error ? error.message : 'sent');
  };
  return <Modal><h2>แจ้งข้อมูลไม่ถูกต้อง</h2>
    {state === 'sent' ? <><div className="notice ok" style={{ marginTop: 14 }}>ส่งเรื่องให้เจ้าหน้าที่แล้ว</div><div className="mfoot"><button className="btn primary" onClick={onClose}>ปิด</button></div></> : <>
      <label className="f" style={{ marginTop: 14 }}>รายละเอียด<textarea value={msg} onChange={e => setMsg(e.target.value)} placeholder="เช่น โอนไป 5,000 บาท เมื่อ 1 พ.ย. แต่ยอดยังไม่ขึ้น" /></label>
      <div className="err" role="alert" style={{ marginTop: 10 }}>{state}</div>
      <div className="mfoot"><button className="btn" onClick={onClose}>ยกเลิก</button><button className="btn primary" onClick={send}>ส่ง</button></div>
    </>}
  </Modal>;
}

// Staff-created accounts start with a default password, so they are forced through this once.
function Password({ forced, onClose }) {
  const [p, setP] = useState({ a: '', b: '' });
  const [err, setErr] = useState('');
  const save = async () => {
    if (p.a.length < 6) return setErr('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
    if (p.a !== p.b) return setErr('รหัสผ่านทั้งสองช่องไม่ตรงกัน');
    const { error } = await sb.auth.updateUser({ password: p.a });
    if (error) return setErr(error.message);
    await sb.rpc('mark_password_changed');
    onClose();
  };
  return <Modal><h2>{forced ? 'ตั้งรหัสผ่านใหม่ก่อนใช้งาน' : 'เปลี่ยนรหัสผ่าน'}</h2>
    <div className="form" style={{ marginTop: 14 }}>
      <label className="f">รหัสผ่านใหม่<input type="password" autoComplete="new-password" value={p.a} onChange={e => setP({ ...p, a: e.target.value })} /></label>
      <label className="f">ยืนยันรหัสผ่านใหม่<input type="password" autoComplete="new-password" value={p.b} onChange={e => setP({ ...p, b: e.target.value })} /></label>
    </div>
    <div className="err" role="alert" style={{ marginTop: 10 }}>{err}</div>
    <div className="mfoot">{!forced && <button className="btn" onClick={onClose}>ยกเลิก</button>}<button className="btn primary" onClick={save}>บันทึก</button></div>
  </Modal>;
}
