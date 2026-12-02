import { useEffect, useState } from 'react';

/** Hash router ง่าย ๆ (ทำงานบน GitHub Pages ได้โดยไม่ต้องตั้งค่าเซิร์ฟเวอร์) */
export interface Route {
  path: string[];
  query: URLSearchParams;
}

function parse(): Route {
  const h = location.hash.replace(/^#\/?/, '');
  const [p, q] = h.split('?');
  return { path: p.split('/').filter(Boolean), query: new URLSearchParams(q ?? '') };
}

export function useRoute() {
  const [r, setR] = useState(parse);
  useEffect(() => {
    const f = () => {
      setR(parse());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);
  return r;
}

export function go(path: string) {
  location.hash = '#/' + path.replace(/^\//, '');
}

/**
 * ลิงก์เชิญเข้าห้อง ใช้ ?r= แทน #/room/ เพราะแอปแชทบางตัวตัดลิงก์ตรงเครื่องหมาย #
 * ทำให้เพื่อนเปิดได้แค่หน้าแรกแล้วไปเข้าห้องอื่น
 */
export function roomLink(code: string, broker: number) {
  return `${location.origin}${location.pathname}?r=${code}&b=${broker}`;
}

/** เปิดจากลิงก์เชิญ ?r=รหัส&b=… → แปลงเป็น #/room/รหัส?b=… */
export function fromShareLink() {
  const q = new URLSearchParams(location.search);
  const r = q.get('r');
  if (!r || !/^\d{6}$/.test(r)) return;
  const b = q.get('b');
  history.replaceState(null, '', `${location.pathname}#/room/${r}${b && /^\d$/.test(b) ? `?b=${b}` : ''}`);
}
