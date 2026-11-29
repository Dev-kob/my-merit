'use client';
import { sb } from '../../lib/supabase';
import { RELATIONS, inscriptionName } from '../../lib/merit';

export const emptyName = { raw: '', relation: 'ตนเอง', deceased: false };

export function NameFields({ v, onChange }) {
  const set = (k, val) => onChange({ ...v, [k]: val });
  return <>
    <label className="f">ชื่อ-นามสกุลที่จะจารึก<input type="text" value={v.raw} placeholder="เช่น นางทองใบ ใจบุญ" onChange={e => set('raw', e.target.value)} /></label>
    <div className="row2">
      <label className="f">ความสัมพันธ์<select value={v.relation} onChange={e => set('relation', e.target.value)}>{RELATIONS.map(r => <option key={r}>{r}</option>)}</select></label>
      <label className="check" style={{ alignSelf: 'end', paddingBottom: 10 }}><input type="checkbox" checked={v.deceased} onChange={e => set('deceased', e.target.checked)} /> อุทิศแด่ผู้ล่วงลับ</label>
    </div>
    <p className="small muted" style={{ margin: 0 }}>ถ้าเลือกอุทิศแด่ผู้ล่วงลับ จะจารึกว่า “อุทิศแด่ …” นำหน้าชื่อ</p>
  </>;
}

export async function saveName(donorId, v) {
  const raw = v.raw.trim();
  if (raw.length < 3) return { error: 'กรุณากรอกชื่อ-นามสกุลที่จะจารึก' };
  const { data, error } = await sb.from('beneficiaries')
    .insert({ donor_id: donorId, name: inscriptionName(raw, v.deceased), relation: v.relation, is_deceased: v.deceased })
    .select().single();
  if (error) return { error: error.code === '23505' ? 'มีชื่อนี้อยู่แล้ว' : error.message };
  return { ben: { ...data, total_verified: 0, total_pending: 0, statues_earned: 0, progress: 0, remaining: 10000 } };
}
