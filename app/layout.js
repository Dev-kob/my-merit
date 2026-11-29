import './globals.css';

export const metadata = { title: 'บุญของฉัน', description: 'ระบบสะสมบุญสร้างองค์พระประจำตัว ธุดงคสถานพัฒนานิคม' };

export default function RootLayout({ children }) {
  return (
    <html lang="th">
      <head>
        <link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600&family=Noto+Serif+Thai:wght@500;700&family=Sarabun:wght@400;600&display=swap" />
      </head>
      <body>{children}</body>
    </html>
  );
}
