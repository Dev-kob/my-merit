'use client';
import { useId } from 'react';

export const Chip = ({ v: [text, cls] }) => <span className={`chip ${cls}`}>{text}</span>;

export const Wheel = ({ size = 34 }) => (
  <svg width={size} height={size} viewBox="0 0 34 34" aria-hidden="true">
    <circle cx="17" cy="17" r="14" fill="none" stroke="var(--gold)" strokeWidth="2" />
    <circle cx="17" cy="17" r="4" fill="var(--gold)" />
    {[0, 45, 90, 135].map(a => <line key={a} x1="17" y1="3" x2="17" y2="31" stroke="var(--gold)" strokeWidth="1.5" transform={`rotate(${a} 17 17)`} />)}
  </svg>
);

// Seated Buddha that fills with gold from the base up as the name's total grows toward 10,000.
const SHAPE = (
  <>
    <path d="M50 3Q54 10 50 14Q46 10 50 3Z" /><ellipse cx="50" cy="19" rx="7" ry="6" /><ellipse cx="50" cy="31" rx="11.5" ry="13" />
    <path d="M37 45Q50 40 63 45L73 76Q50 82 27 76Z" /><ellipse cx="50" cy="83" rx="35" ry="11" />
    <path d="M17 95Q50 88 83 95L78 106Q50 110 22 106Z" /><rect x="27" y="106" width="46" height="8" rx="2" />
  </>
);
export function Buddha({ pct }) {
  const id = useId(), top = 3, bottom = 114, y = bottom - ((bottom - top) * pct) / 100;
  return (
    <div className="buddha">
      <svg width="84" height="98" viewBox="0 0 100 117" role="img" aria-label={`สะสมแล้ว ${pct}%`}>
        <defs><clipPath id={id}><rect x="0" y={y} width="100" height={bottom - y} /></clipPath></defs>
        <g fill="var(--gold-track)">{SHAPE}</g>
        <g fill="var(--gold)" clipPath={`url(#${id})`}>{SHAPE}</g>
      </svg>
      <b className="num">{pct}%</b>
    </div>
  );
}

export const Modal = ({ children, wide }) => (
  <div className="overlay"><div className={`modal ${wide ? 'wide' : ''}`} role="dialog" aria-modal="true">{children}</div></div>
);

export function TopBar({ onLogout }) {
  return (
    <header className="top"><div className="wrap">
      <div className="brand"><Wheel /><div><b>บุญของฉัน</b><small>องค์พระเจดีย์พัฒนานิคม · ลพบุรี</small></div></div>
      {onLogout && <button className="btn small" onClick={onLogout}>ออกจากระบบ</button>}
    </div></header>
  );
}
