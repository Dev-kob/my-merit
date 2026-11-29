import { createBrowserClient } from '@supabase/ssr';

export const sb = createBrowserClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

// Login is by phone, but phone auth needs a paid SMS provider, so each account is an email "<phone>@mymerit.app" (never mailed).
export const phoneEmail = phone => `${phone}@mymerit.app`;
export const validPhone = phone => /^0[0-9]{9}$/.test(phone);

const AUTH_ERRORS = {
  'Invalid login credentials': 'เบอร์โทรหรือรหัสผ่านไม่ถูกต้อง',
  'User already registered': 'เบอร์นี้สมัครไว้แล้ว กรุณาเข้าสู่ระบบ',
  'Email not confirmed': 'บัญชียังไม่ได้รับการยืนยัน กรุณาติดต่อเจ้าหน้าที่',
  'Signups not allowed for this instance': 'ระบบปิดรับสมัครชั่วคราว กรุณาติดต่อเจ้าหน้าที่',
};
export const thaiError = e => AUTH_ERRORS[e?.message] || e?.message || 'เกิดข้อผิดพลาด กรุณาลองใหม่';
