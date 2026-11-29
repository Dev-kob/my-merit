export const GOAL = 10000;
export const fmt = n => Number(n).toLocaleString('th-TH');
export const thDate = d => new Date(d + 'T00:00:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: 'numeric' });
export const phoneFmt = p => p.replace(/(\d{3})(\d{3})(\d{4})/, '$1-$2-$3');
export const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Asia/Bangkok' });
export const calc = total => ({ statues: Math.floor(total / GOAL), progress: total % GOAL, remain: GOAL - (total % GOAL) });

export const CHANNELS = { transfer: 'โอนธนาคาร', promptpay: 'พร้อมเพย์', qr: 'QR Code' };
export const RELATIONS = ['ตนเอง', 'บิดา', 'มารดา', 'คู่สมรส', 'บุตร', 'ญาติ', 'ครอบครัว', 'อื่น ๆ'];
export const ENGRAVE = { pending: ['รอตรวจสอบสิทธิ์', 'c-warn'], engraving: ['กำลังจารึก', 'c-gold'], done: ['จารึกชื่อแล้ว', 'c-ok'], review: ['รอตรวจสอบยอด', 'c-crit'] };
export const GIFT = { waiting: ['รอรับพระของขวัญ', 'c-neutral'], given: ['รับพระของขวัญแล้ว', 'c-ok'] };
export const DSTAT = { verified: ['ยืนยันแล้ว', 'c-ok'], pending: ['รอตรวจสลิป', 'c-warn'], rejected: ['ไม่ผ่าน', 'c-crit'] };

// "อุทิศแด่ …" is prefixed for the deceased so the statue inscription reads correctly.
export const inscriptionName = (raw, deceased) => (deceased && !raw.startsWith('อุทิศแด่') ? 'อุทิศแด่ ' + raw : raw);
