'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { sb, phoneEmail, validPhone, thaiError } from '../../lib/supabase';
import { TopBar } from '../ui';

export default function Login() {
  const router = useRouter();
  const [mode, setMode] = useState('login');
  const [f, setF] = useState({ name: '', phone: '', pass: '', pass2: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const set = k => e => setF({ ...f, [k]: e.target.value });
  const signup = mode === 'signup';

  async function submit(e) {
    e.preventDefault();
    const phone = f.phone.replace(/\D/g, '');
    if (!validPhone(phone)) return setErr('กรุณากรอกเบอร์โทร 10 หลัก ขึ้นต้นด้วย 0');
    if (signup) {
      if (f.name.trim().length < 3) return setErr('กรุณากรอกชื่อ-นามสกุล');
      if (f.pass.length < 6) return setErr('รหัสผ่านต้องมีอย่างน้อย 6 ตัวอักษร');
      if (f.pass !== f.pass2) return setErr('รหัสผ่านทั้งสองช่องไม่ตรงกัน');
    }
    setBusy(true); setErr('');
    const { error } = signup
      ? await sb.auth.signUp({ email: phoneEmail(phone), password: f.pass, options: { data: { full_name: f.name.trim(), phone } } })
      : await sb.auth.signInWithPassword({ email: phoneEmail(phone), password: f.pass });
    setBusy(false);
    if (error) return setErr(thaiError(error));
    router.replace('/');
  }

  return (
    <>
      <TopBar />
      <main><div className="wrap"><div className="login"><div className="panel stack">
        <div>
          <p className="eyebrow">ระบบสะสมบุญสร้างองค์พระประจำตัว</p>
          <h1>{signup ? 'สมัครสมาชิก' : 'เข้าสู่ระบบ'}</h1>
          <p className="muted small" style={{ margin: '4px 0 0' }}>{signup ? 'ใช้เบอร์โทรศัพท์ของท่านเป็นชื่อผู้ใช้' : 'ใช้เบอร์โทรศัพท์ที่สมัครไว้'}</p>
        </div>
        <form className="form" onSubmit={submit}>
          {signup && <label className="f">ชื่อ-นามสกุล<input type="text" value={f.name} onChange={set('name')} placeholder="เช่น นายสมชาย ใจบุญ" autoComplete="name" /></label>}
          <label className="f">เบอร์โทรศัพท์<input type="tel" inputMode="numeric" maxLength={10} value={f.phone} onChange={set('phone')} placeholder="0812345678" autoComplete="username" /></label>
          <label className="f">รหัสผ่าน<input type="password" value={f.pass} onChange={set('pass')} autoComplete={signup ? 'new-password' : 'current-password'} placeholder={signup ? 'อย่างน้อย 6 ตัวอักษร' : ''} /></label>
          {signup && <label className="f">ยืนยันรหัสผ่าน<input type="password" value={f.pass2} onChange={set('pass2')} autoComplete="new-password" /></label>}
          <div className="err" role="alert">{err}</div>
          <button className="btn primary" disabled={busy}>{busy ? 'กำลังดำเนินการ…' : signup ? 'สมัครสมาชิก' : 'เข้าสู่ระบบ'}</button>
        </form>
        <button className="btn ghost" onClick={() => { setMode(signup ? 'login' : 'signup'); setErr(''); }}>
          {signup ? 'มีบัญชีแล้ว? เข้าสู่ระบบ' : 'ยังไม่มีบัญชี? สมัครสมาชิก'}
        </button>
        {!signup && <p className="small muted" style={{ margin: 0, textAlign: 'center' }}>ลืมรหัสผ่าน ติดต่อเจ้าหน้าที่วัดเพื่อตั้งรหัสใหม่</p>}
      </div></div></div></main>
    </>
  );
}
