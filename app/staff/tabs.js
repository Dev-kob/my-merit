'use client';
import { useEffect, useMemo, useState } from 'react';
import { sb } from '../../lib/supabase';
import { GOAL, CHANNELS, ENGRAVE, GIFT, DSTAT, calc, fmt, thDate, phoneFmt, today } from '../../lib/merit';
import { uploadSlip, insertDonation, SLIP_ACCEPT } from '../../lib/slip';
import { Chip, Modal } from '../ui';

const donorOfBen = (D, bid) => D.byId[D.benById[bid]?.donor_id];
const thTime = t => new Date(t).toLocaleString('th-TH', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/* ---------- ตรวจสลิป: donor-reported transfers count only after staff verify the slip ---------- */
export function Verify({ D, act }) {
  const list = D.dons.filter(x => x.status === 'pending').sort((a, b) => a.id - b.id);
  const [urls, setUrls] = useState({});
  const [open, setOpen] = useState(null);
  const key = list.map(x => x.id).join();
  useEffect(() => {
    const paths = list.map(x => x.slip_path).filter(Boolean);
    if (paths.length) sb.storage.from('slips').createSignedUrls(paths, 600)
      .then(({ data }) => setUrls(Object.fromEntries((data || []).map(u => [u.path, u.signedUrl]))));
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps

  const verify = x => act(sb.from('donations').update({ status: 'verified' }).eq('id', x.id), 'ยืนยันยอดแล้ว ออกเลขใบอนุโมทนาแล้ว');
  const reject = x => {
    const r = window.prompt('เหตุผลที่สลิปไม่ถูกต้อง (ผู้บริจาคจะเห็นข้อความนี้)');
    if (r?.trim()) act(sb.from('donations').update({ status: 'rejected', reject_reason: r.trim() }).eq('id', x.id), 'บันทึกว่าสลิปไม่ถูกต้องแล้ว');
  };

  if (!list.length) return <section className="panel"><p className="muted" style={{ margin: 0 }}>ไม่มีสลิปรอตรวจ ทุกรายการที่ผู้บริจาคแจ้งโอนจะมาอยู่ที่นี่</p></section>;
  // A decided slip drops out of the list, so the same index then shows the next one.
  const i = open === null ? null : Math.min(open, list.length - 1);
  return <div className="stack">
    {list.map((x, n) => (
      <section key={x.id} className="panel slipcard">
        <button className="slip" onClick={() => setOpen(n)} aria-label="ดูสลิปขนาดใหญ่">
          <SlipMedia x={x} url={urls[x.slip_path]} thumb />
        </button>
        <div className="stack" style={{ gap: 12 }}><SlipDetails D={D} x={x} verify={verify} reject={reject} /></div>
      </section>
    ))}
    {i !== null && <SlipViewer D={D} list={list} i={i} urls={urls} onIndex={setOpen} onClose={() => setOpen(null)} verify={verify} reject={reject} />}
  </div>;
}

function SlipMedia({ x, url, thumb, zoom, onZoom }) {
  if (!url) return <span>กำลังโหลดสลิป…</span>;
  if (x.slip_path.endsWith('.pdf')) return thumb ? <span>สลิป PDF<br />กดเพื่อเปิด</span> : <iframe src={url} title="สลิปการโอน (PDF)" />;
  return <img src={url} alt="สลิปการโอน" className={zoom ? 'zoomed' : ''} onClick={onZoom} />;
}

function SlipDetails({ D, x, verify, reject }) {
  const b = D.benById[x.beneficiary_id], d = donorOfBen(D, x.beneficiary_id), t = Number(b.total_verified), amt = Number(x.amount);
  const done = calc(t + amt).statues > calc(t).statues;
  return <>
    <div className="panel-h" style={{ margin: 0 }}><h2 className="num">{fmt(amt)} บาท</h2><Chip v={DSTAT.pending} /></div>
    <dl className="kv small">
      <dt>ผู้บริจาค</dt><dd>{d.full_name} · <span className="num">{phoneFmt(d.phone)}</span></dd>
      <dt>ให้ชื่อ</dt><dd><b>{b.name}</b></dd>
      <dt>ช่องทาง</dt><dd>{CHANNELS[x.channel]} · โอนวันที่ {thDate(x.transfer_date)}</dd>
      <dt>ส่งเมื่อ</dt><dd>{thTime(x.created_at)}</dd>
    </dl>
    <div className="small">ยอดชื่อนี้ <span className="num">{fmt(t)} → <b>{fmt(t + amt)}</b></span> บาท {done && <Chip v={[`ยืนยันแล้วจะครบองค์ที่ ${calc(t + amt).statues}`, 'c-ok']} />}</div>
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
      <button className="btn danger" onClick={() => reject(x)}>สลิปไม่ถูกต้อง</button>
      <button className="btn primary" onClick={() => verify(x)}>ยืนยันยอด</button>
    </div>
  </>;
}

// Full-size slip over the page (no new tab): check and decide in one place, then move on with ‹ ›.
function SlipViewer({ D, list, i, urls, onIndex, onClose, verify, reject }) {
  const x = list[i];
  const [zoom, setZoom] = useState(false);
  useEffect(() => setZoom(false), [x.id]);
  useEffect(() => {
    const key = e => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight' && i < list.length - 1) onIndex(i + 1);
      if (e.key === 'ArrowLeft' && i > 0) onIndex(i - 1);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [i, list.length, onClose, onIndex]);
  return (
    <div className="overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="slipview" role="dialog" aria-modal="true" aria-label="ตรวจสลิป">
        <div className={`slipview-media${zoom ? ' zoom' : ''}`}><SlipMedia x={x} url={urls[x.slip_path]} zoom={zoom} onZoom={() => setZoom(!zoom)} /></div>
        <div className="slipview-side">
          <div className="slipview-nav">
            <button className="btn small" onClick={() => onIndex(i - 1)} disabled={i === 0} aria-label="สลิปก่อนหน้า">‹</button>
            <span className="small muted num">สลิป {i + 1} / {list.length}</span>
            <button className="btn small" onClick={() => onIndex(i + 1)} disabled={i === list.length - 1} aria-label="สลิปถัดไป">›</button>
            <button className="btn small ghost" style={{ marginLeft: 'auto' }} onClick={onClose} aria-label="ปิด">✕</button>
          </div>
          <SlipDetails D={D} x={x} verify={verify} reject={reject} />
          <p className="small muted" style={{ margin: 0 }}>กดที่รูปเพื่อซูม · ปุ่มลูกศรซ้าย/ขวาเพื่อเลื่อน · Esc เพื่อปิด</p>
        </div>
      </div>
    </div>
  );
}

/* ---------- บันทึกการบริจาค: money received at the temple, recorded as verified straight away ---------- */
export function Record({ D, act }) {
  const donors = D.profiles.filter(p => p.role === 'donor');
  const [donor, setDonor] = useState(donors[0]?.id || '');
  const bens = D.bens.filter(b => b.donor_id === donor);
  const [bid, setBid] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(today());
  const [channel, setChannel] = useState('transfer');
  const [file, setFile] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const ben = bens.find(b => b.id === bid) || bens[0];
  const amt = Math.max(0, Math.floor(Number(amount) || 0));

  async function save(e) {
    e.preventDefault(); setErr('');
    if (!ben) return setErr('ผู้บริจาคนี้ยังไม่มีชื่อผู้รับบุญ');
    if (amt < 1) return setErr('กรุณาระบุจำนวนเงิน');
    if (!date || date > today()) return setErr('วันที่ไม่ถูกต้อง');
    setBusy(true);
    const up = await uploadSlip(donor, file);
    const error = up.error || await insertDonation({ beneficiary_id: ben.id, amount: amt, transfer_date: date, channel, source: 'staff', status: 'verified', slip_path: up.path });
    setBusy(false);
    if (error) return setErr(error);
    await act(Promise.resolve({}), `บันทึก ${fmt(amt)} บาท ให้ “${ben.name}” แล้ว`);
    setAmount(''); setFile(null); setFormKey(k => k + 1);
  }

  if (!donors.length) return <section className="panel"><p className="muted" style={{ margin: 0 }}>ยังไม่มีผู้บริจาคในระบบ</p></section>;
  const before = Number(ben?.total_verified || 0), cb = calc(before), ca = calc(before + amt), n = ca.statues - cb.statues;
  return (
    <div className="grid2">
      <section className="panel"><div className="panel-h"><h2>บันทึกการบริจาค (รับที่วัด)</h2></div>
        <form className="form" onSubmit={save} key={formKey}>
          <label className="f">ผู้บริจาค<select value={donor} onChange={e => { setDonor(e.target.value); setBid(''); }}>
            {donors.map(d => <option key={d.id} value={d.id}>{d.donor_code} · {d.full_name} · {phoneFmt(d.phone)}</option>)}</select></label>
          <label className="f">ให้ชื่อ<select value={ben?.id || ''} onChange={e => setBid(e.target.value)}>
            {bens.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}</select></label>
          <div className="row2">
            <label className="f">จำนวนเงิน (บาท)<input type="number" min="1" step="1" inputMode="numeric" value={amount} onChange={e => setAmount(e.target.value)} placeholder="เช่น 2500" /></label>
            <label className="f">วันที่รับบริจาค<input type="date" value={date} max={today()} onChange={e => setDate(e.target.value)} /></label>
          </div>
          <div className="f">ช่องทาง<div className="radios">{Object.entries(CHANNELS).map(([k, t]) => (
            <label key={k}><input type="radio" name="rc-ch" checked={channel === k} onChange={() => setChannel(k)} />{t}</label>))}</div></div>
          <label className="f">สลิป / หลักฐานการโอน (บังคับ)<input type="file" accept={SLIP_ACCEPT} onChange={e => setFile(e.target.files[0] || null)} /></label>
          <div className="err" role="alert">{err}</div>
          <button className="btn primary" disabled={busy}>{busy ? 'กำลังบันทึก…' : 'บันทึกรายการ'}</button>
        </form>
      </section>
      <section className="panel" aria-live="polite"><div className="panel-h"><h2>ตรวจสอบก่อนบันทึก</h2></div>
        {!ben ? <p className="muted small">ผู้บริจาคนี้ยังไม่มีชื่อผู้รับบุญ</p> : <div className="stack" style={{ gap: 14 }}>
          <div><div className="small muted">ชื่อที่จะจารึก</div><div style={{ fontWeight: 600 }}>{ben.name}</div></div>
          <dl className="kv num"><dt>ยอดสะสมเดิม</dt><dd>{fmt(before)} บาท</dd><dt>รายการนี้</dt><dd>+ {fmt(amt)} บาท</dd>
            <dt style={{ color: 'var(--ink)', fontWeight: 600 }}>ยอดสะสมใหม่</dt><dd style={{ fontWeight: 600 }}>{fmt(before + amt)} บาท</dd></dl>
          <div><div className="small muted" style={{ marginBottom: 6 }}>องค์ที่ {ca.statues + 1}: {fmt(ca.progress)} / {fmt(GOAL)}</div><div className="bar"><i style={{ width: `${(ca.progress / GOAL) * 100}%` }} /></div></div>
          {n > 0 ? <div className="notice ok">รายการนี้ทำให้สะสมครบ {n} องค์ ระบบจะส่งเข้าคิว “รอตรวจสอบสิทธิ์”</div>
            : <div className="small muted">อีก {fmt(ca.remain)} บาท จะครบองค์ที่ {ca.statues + 1}</div>}
        </div>}
      </section>
    </div>
  );
}

/* ---------- ผู้บริจาค ---------- */
export function Donors({ D, act }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const donors = D.profiles.filter(p => p.role === 'donor');
  const bensOf = id => D.bens.filter(b => b.donor_id === id);
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase().replace(/-/g, '');
    return donors.filter(d => !s || [d.donor_code, d.full_name, d.phone, ...bensOf(d.id).map(b => b.name)].some(v => v.toLowerCase().includes(s)));
  }, [q, D]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <section className="panel">
      <div className="panel-h"><h2>ผู้บริจาค</h2><span className="small muted">{donors.length} คน</span>
        <input type="search" placeholder="ค้นหาชื่อ เบอร์โทร หรือรหัส" value={q} onChange={e => setQ(e.target.value)} style={{ maxWidth: 280 }} /></div>
      {!rows.length ? <p className="muted small">ไม่พบผู้บริจาคที่ตรงกับ “{q}”</p> :
        <div className="tbl-wrap"><table><thead><tr><th>รหัส</th><th>ผู้บริจาค</th><th>ชื่อที่ร่วมบุญ (ยอดสะสม)</th><th className="r">ยอดรวม</th><th className="r">องค์ครบ</th><th /></tr></thead><tbody>
          {rows.map(d => {
            const bs = bensOf(d.id);
            return <tr key={d.id}>
              <td className="num">{d.donor_code}</td>
              <td>{d.full_name}<div className="small muted num">{phoneFmt(d.phone)}</div></td>
              <td>{bs.map(b => <div key={b.id} className="small">{b.name} <span className="muted num">· {fmt(b.total_verified)}</span></div>)}</td>
              <td className="r num">{fmt(bs.reduce((s, b) => s + Number(b.total_verified), 0))}</td>
              <td className="r num">{bs.reduce((s, b) => s + b.statues_earned, 0)}</td>
              <td className="r"><button className="btn small" onClick={() => setOpen(d)}>รายการ</button></td>
            </tr>;
          })}
        </tbody></table></div>}
      {open && <DonorHistory D={D} act={act} donor={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

// A verified amount can't be edited directly; staff file a request and an admin approves it.
function DonorHistory({ D, act, donor, onClose }) {
  const [req, setReq] = useState(null);
  const dons = D.dons.filter(x => D.benById[x.beneficiary_id]?.donor_id === donor.id);
  const asked = new Set(D.requests.filter(r => r.status === 'open').map(r => r.donation_id));
  async function sendReq() {
    const a = Math.floor(Number(req.amount));
    if (!(a >= 1) || req.reason.trim().length < 5) return setReq({ ...req, err: 'กรุณาระบุยอดใหม่และเหตุผลอย่างน้อย 5 ตัวอักษร' });
    if (await act(sb.from('edit_requests').insert({ donation_id: req.id, new_amount: a, reason: req.reason.trim() }), 'ส่งคำขอแก้ไขให้ผู้บริหารแล้ว')) setReq(null);
  }
  return (
    <Modal wide>
      <h2>{donor.full_name}</h2>
      <p className="small muted" style={{ margin: '4px 0 12px' }}>{donor.donor_code} · {phoneFmt(donor.phone)}</p>
      {!dons.length ? <p className="muted small">ยังไม่มีรายการ</p> :
        <div className="tbl-wrap"><table><thead><tr><th>วันที่</th><th>ให้ชื่อ</th><th className="r">บาท</th><th>สถานะ</th><th /></tr></thead><tbody>
          {dons.map(x => <tr key={x.id}>
            <td className="num" style={{ whiteSpace: 'nowrap' }}>{thDate(x.transfer_date)}</td>
            <td>{D.benById[x.beneficiary_id].name}<div className="small muted">{CHANNELS[x.channel]}{x.receipt_no ? ` · ${x.receipt_no}` : ''}</div></td>
            <td className="r num">{fmt(x.amount)}</td>
            <td><Chip v={DSTAT[x.status]} /></td>
            <td className="r">{x.status === 'verified' && (asked.has(x.id) ? <span className="small muted">รออนุมัติแก้ไข</span>
              : <button className="btn small" onClick={() => setReq({ id: x.id, amount: '', reason: '' })}>ขอแก้ยอด</button>)}</td>
          </tr>)}
        </tbody></table></div>}
      {req && <div className="form panel" style={{ marginTop: 14 }}>
        <h3>ขอแก้ไขยอด (ต้องให้ผู้บริหารอนุมัติ)</h3>
        <div className="row2">
          <label className="f">ยอดที่ถูกต้อง (บาท)<input type="number" min="1" value={req.amount} onChange={e => setReq({ ...req, amount: e.target.value })} /></label>
          <label className="f">เหตุผล<input type="text" value={req.reason} onChange={e => setReq({ ...req, reason: e.target.value })} placeholder="เช่น ตรวจสลิปซ้ำ ยอดจริง 8,000" /></label>
        </div>
        <div className="err" role="alert">{req.err}</div>
        <div className="mfoot" style={{ marginTop: 0 }}><button className="btn" onClick={() => setReq(null)}>ยกเลิก</button><button className="btn primary" onClick={sendReq}>ส่งคำขอ</button></div>
      </div>}
      <div className="mfoot"><button className="btn" onClick={onClose}>ปิด</button></div>
    </Modal>
  );
}

/* ---------- องค์พระ ---------- */
const ORDER = { review: 0, pending: 1, engraving: 2, done: 3 };
export function Statues({ D, act }) {
  const rows = [...D.statues].sort((a, b) => ORDER[a.engrave_status] - ORDER[b.engrave_status] || a.id - b.id);
  const upd = (s, patch, msg) => act(sb.from('statues').update(patch).eq('id', s.id), msg);
  const rename = s => { const v = window.prompt('ชื่อที่จารึก', s.inscription); if (v?.trim() && v.trim() !== s.inscription) upd(s, { inscription: v.trim() }, 'แก้ชื่อที่จารึกแล้ว'); };
  if (!rows.length) return <section className="panel"><p className="muted" style={{ margin: 0 }}>ยังไม่มีองค์พระที่สะสมครบ เมื่อชื่อใดครบ 10,000 บาท ระบบจะเพิ่มให้อัตโนมัติ</p></section>;
  return (
    <section className="panel"><div className="panel-h"><h2>องค์พระที่สะสมครบ</h2><span className="small muted">{rows.length} องค์</span></div>
      <div className="tbl-wrap"><table><thead><tr><th>ชื่อที่จารึก</th><th>องค์ที่</th><th>ผู้บริจาค</th><th>การจารึก</th><th>พระของขวัญ</th><th /></tr></thead><tbody>
        {rows.map(s => {
          const e = s.engrave_status;
          return <tr key={s.id}>
            <td>{s.inscription} <button className="btn small ghost" onClick={() => rename(s)}>แก้</button></td>
            <td className="num">{s.statue_no}</td>
            <td>{donorOfBen(D, s.beneficiary_id)?.full_name}</td>
            <td><Chip v={ENGRAVE[e]} /></td>
            <td><Chip v={GIFT[s.gift_status]} /></td>
            <td className="r" style={{ whiteSpace: 'nowrap' }}>
              {e === 'pending' && <button className="btn small primary" onClick={() => upd(s, { engrave_status: 'engraving' }, 'ยืนยันสิทธิ์ เริ่มจารึกแล้ว')}>ยืนยันสิทธิ์ เริ่มจารึก</button>}
              {e === 'engraving' && <button className="btn small" onClick={() => upd(s, { engrave_status: 'done' }, 'บันทึกว่าจารึกแล้ว')}>บันทึกว่าจารึกแล้ว</button>}
              {e === 'review' && <span className="small muted">ยอดไม่ครบ รอผู้บริหาร</span>}
              {' '}{s.gift_status === 'waiting' && (e === 'engraving' || e === 'done') && <button className="btn small" onClick={() => upd(s, { gift_status: 'given' }, 'บันทึกส่งมอบพระของขวัญแล้ว')}>บันทึกส่งมอบ</button>}
            </td>
          </tr>;
        })}
      </tbody></table></div>
    </section>
  );
}

/* ---------- เรื่องแจ้ง ---------- */
export function Complaints({ D, act }) {
  if (!D.complaints.length) return <section className="panel"><p className="muted" style={{ margin: 0 }}>ยังไม่มีเรื่องแจ้งจากผู้บริจาค</p></section>;
  return (
    <section className="panel"><div className="panel-h"><h2>เรื่องแจ้งจากผู้บริจาค</h2></div>
      {D.complaints.map(c => {
        const d = D.byId[c.donor_id];
        return <div key={c.id} className="statue-line" style={{ justifyContent: 'space-between', paddingBlock: 12 }}>
          <div style={{ minWidth: 0, flex: 1 }}>
            <div style={{ fontWeight: 600 }}>{d?.full_name} <span className="small muted num">· {d && phoneFmt(d.phone)} · {thTime(c.created_at)}</span></div>
            <div>{c.message}</div>
          </div>
          {c.status === 'open'
            ? <button className="btn small" onClick={() => act(sb.from('complaints').update({ status: 'done', resolved_by: D.me.id, resolved_at: new Date().toISOString() }).eq('id', c.id), 'ปิดเรื่องแล้ว')}>ปิดเรื่อง</button>
            : <Chip v={['ดำเนินการแล้ว', 'c-ok']} />}
        </div>;
      })}
    </section>
  );
}
