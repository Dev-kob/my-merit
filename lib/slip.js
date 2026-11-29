import { sb } from './supabase';

const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
export const SLIP_ACCEPT = TYPES.join(',');

// Uploads into the donor's folder (slips/<donor uid>/…); storage policies allow only the owner or staff.
export async function uploadSlip(folder, file) {
  if (!file) return { error: 'กรุณาแนบสลิปการโอน' };
  if (!TYPES.includes(file.type)) return { error: 'สลิปต้องเป็นรูปภาพ (JPG, PNG, WEBP) หรือ PDF' };
  if (file.size > 5 * 1024 * 1024) return { error: 'ไฟล์สลิปต้องไม่เกิน 5 MB' };
  const path = `${folder}/${crypto.randomUUID()}.${file.name.split('.').pop().toLowerCase()}`;
  const { error } = await sb.storage.from('slips').upload(path, file, { contentType: file.type });
  return error ? { error: 'อัปโหลดสลิปไม่สำเร็จ: ' + error.message } : { path };
}

// Inserts the donation; removes the uploaded slip again if the insert is refused so no orphan files pile up.
export async function insertDonation(row) {
  const { error } = await sb.from('donations').insert(row);
  if (error) await sb.storage.from('slips').remove([row.slip_path]);
  return error ? 'บันทึกไม่สำเร็จ: ' + error.message : null;
}
