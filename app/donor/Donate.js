'use client';
import { useState } from 'react';
import { sb } from '../../lib/supabase';
import { GOAL, CHANNELS, calc, fmt, today } from '../../lib/merit';
import { Modal } from '../ui';
import { NameFields, emptyName, saveName } from './NameFields';

const STEPS = ['เลือกชื่อ', 'จำนวนเงิน', 'โอนและแนบสลิป'];
const SLIP_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];

// Donate wizard: 1 choose name → 2 amount → 3 transfer + slip → 4 sent (pending until staff verify the slip).
export default function Donate({ me, bens, startBid, onClose, onSent }) {
  const [step, setStep] = useState(startBid ? 2 : 1);
  const [bid, setBid] = useState(startBid || bens[0]?.id || 'new');
  const [added, setAdded] = useState(null);
  const [nf, setNf] = useState(emptyName);
  const [amount, setAmount] = useState(0);
  const [channel, setChannel] = useState('qr');
  const [date, setDate] = useState(today());
  const [file, setFile] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);

  const ben = added?.id === bid ? added : bens.find(b => b.id === bid);
  const total = Number(ben?.total_verified || 0);

  async function next() {
    setErr('');
    if (step === 1 && bid === 'new') {
      setBusy(true);
      const r = await saveName(me.id, nf);
      setBusy(false);
      if (r.error) return setErr(r.error);
      setAdded(r.ben); setBid(r.ben.id);
    }
    if (step === 2 && !(amount >= 1)) return setErr('กรุณาระบุจำนวนเงิน');
    setStep(step + 1);
  }

  async function submit() {
    setErr('');
    if (!file) return setErr('กรุณาแนบสลิปการโอน');
    if (!SLIP_TYPES.includes(file.type)) return setErr('สลิปต้องเป็นรูปภาพ (JPG, PNG, WEBP) หรือ PDF');
    if (file.size > 5 * 1024 * 1024) return setErr('ไฟล์สลิปต้องไม่เกิน 5 MB');
    if (!date || date > today()) return setErr('วันที่โอนไม่ถูกต้อง');
    setBusy(true);
    const path = `${me.id}/${crypto.randomUUID()}.${file.name.split('.').pop().toLowerCase()}`;
    const up = await sb.storage.from('slips').upload(path, file, { contentType: file.type });
    if (up.error) { setBusy(false); return setErr('อัปโหลดสลิปไม่สำเร็จ: ' + up.error.message); }
    const { error } = await sb.from('donations').insert({ beneficiary_id: bid, amount, channel, transfer_date: date, source: 'donor', slip_path: path });
    setBusy(false);
    if (error) { await sb.storage.from('slips').remove([path]); return setErr('บันทึกไม่สำเร็จ: ' + error.message); }
    setStep(4); onSent();
  }

  const close = () => { if (added) onSent(); onClose(); };
  const c = calc(total), after = calc(total + (amount || 0));
  const opts = [[500], [1000], [2000], [5000], [10000]];
  opts.push(opts.some(o => o[0] === c.remain) ? [20000] : [c.remain, 'ครบองค์นี้พอดี']);

  if (step === 4) return (
    <Modal><div style={{ textAlign: 'center' }} className="stack">
      <div className="done-mark"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg></div>
      <div><h2>ส่งข้อมูลการโอนแล้ว</h2><p className="muted" style={{ margin: '6px 0 0' }}>{fmt(amount)} บาท ให้ “{ben.name}”</p></div>
      <div className="notice warn" style={{ textAlign: 'left' }}>เจ้าหน้าที่จะตรวจสลิปภายใน 1–2 วัน เมื่อยืนยันแล้วยอดจะเพิ่มในชื่อนี้</div>
      <div className="mfoot" style={{ justifyContent: 'center' }}><button className="btn primary" onClick={onClose}>กลับหน้าหลัก</button></div>
    </div></Modal>
  );

  return (
    <Modal>
      <h2>ร่วมบุญสร้างองค์พระประจำตัว</h2>
      <div className="wsteps">{STEPS.map((t, i) => <span key={t} className={i + 1 === step ? 'on' : i + 1 < step ? 'done' : ''}>{i + 1}. {t}</span>)}</div>

      {step === 1 && <>
        <p className="small muted" style={{ margin: '0 0 10px' }}>ยอดจะสะสมแยกตามชื่อ เมื่อชื่อใดครบ 10,000 บาท จะได้องค์พระ 1 องค์และจารึกชื่อนั้นที่ฐาน</p>
        <div className="pick" role="radiogroup">
          {bens.map(b => (
            <label key={b.id}><input type="radio" name="w-bid" checked={bid === b.id} onChange={() => setBid(b.id)} />
              <span><b>{b.name}</b><span className="small muted" style={{ display: 'block' }}>{b.relation} · สะสม {fmt(b.total_verified)} บาท</span></span>
              <span className="small muted num">อีก {fmt(b.remaining)}</span></label>
          ))}
          <label><input type="radio" name="w-bid" checked={bid === 'new'} onChange={() => setBid('new')} />
            <span><b>เพิ่มชื่อใหม่</b><span className="small muted" style={{ display: 'block' }}>ให้คนในครอบครัว หรืออุทิศแด่ผู้ล่วงลับ</span></span><span /></label>
        </div>
        {bid === 'new' && <div className="form" style={{ marginTop: 12 }}><NameFields v={nf} onChange={setNf} /></div>}
      </>}

      {step === 2 && <>
        <div className="notice gold" style={{ marginBottom: 14 }}>ร่วมบุญให้&nbsp;<b>{ben.name}</b>&nbsp;· สะสมแล้ว {fmt(total)} บาท</div>
        <div className="amounts">{opts.map(([v, l]) => (
          <button key={v} type="button" aria-pressed={amount === v} onClick={() => setAmount(v)}><span className="num">{fmt(v)}</span>{l && <small>{l}</small>}</button>
        ))}</div>
        <label className="f" style={{ marginTop: 12 }}>หรือระบุจำนวนเอง (บาท)
          <input type="number" min="1" step="1" inputMode="numeric" value={amount || ''} placeholder="เช่น 3000" onChange={e => setAmount(Math.floor(Number(e.target.value)) || 0)} /></label>
        <div className="small" style={{ marginTop: 12 }}>
          {!amount ? <span className="muted">เลือกหรือระบุจำนวนเงิน</span>
            : after.statues > c.statues ? <div className="notice ok">เมื่อเจ้าหน้าที่ยืนยันยอด ชื่อนี้จะสะสมครบองค์ที่ {c.statues + 1}{after.statues - c.statues > 1 ? `–${after.statues}` : ''}</div>
            : <span className="muted">หลังยืนยันยอด: {fmt(after.progress)} / {fmt(GOAL)} บาท · อีก {fmt(after.remain)} บาทจะครบองค์ที่ {after.statues + 1}</span>}
        </div>
      </>}

      {step === 3 && <>
        <div className="radios" role="radiogroup">{Object.entries(CHANNELS).map(([k, t]) => (
          <label key={k}><input type="radio" name="w-ch" checked={channel === k} onChange={() => setChannel(k)} />{t}</label>
        ))}</div>
        <div className="payinfo" style={{ marginTop: 12 }}>
          {/* shortcut: placeholder until the temple sends its real bank account / PromptPay number */}
          <div><div className="small muted">{channel === 'transfer' ? 'โอนเข้าบัญชี' : channel === 'promptpay' ? 'พร้อมเพย์' : 'สแกนด้วยแอปธนาคาร'}</div>
            <div><b>ธุดงคสถานพัฒนานิคม</b></div><div className="small muted">เลขบัญชี / พร้อมเพย์ / QR จริงของวัดจะแสดงที่นี่</div></div>
          <div style={{ marginLeft: 'auto', textAlign: 'right' }}><div className="small muted">ยอดที่ต้องโอน</div><div className="payamt num">{fmt(amount)}</div><div className="small muted">บาท</div></div>
        </div>
        <div className="form" style={{ marginTop: 14 }}><div className="row2">
          <label className="f">วันที่โอน<input type="date" value={date} max={today()} onChange={e => setDate(e.target.value)} /></label>
          <label className="f">แนบสลิปการโอน<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" onChange={e => setFile(e.target.files[0] || null)} /></label>
        </div></div>
      </>}

      <div className="err" role="alert" style={{ marginTop: 10 }}>{err}</div>
      <div className="mfoot">
        {step === 1 || (step === 2 && startBid) ? <button className="btn" onClick={close}>ยกเลิก</button> : <button className="btn" onClick={() => setStep(step - 1)} disabled={busy}>ย้อนกลับ</button>}
        {step < 3 ? <button className="btn primary" onClick={next} disabled={busy}>ถัดไป</button>
          : <button className="btn primary" onClick={submit} disabled={busy}>{busy ? 'กำลังส่ง…' : 'ส่งข้อมูลการโอน'}</button>}
      </div>
    </Modal>
  );
}
