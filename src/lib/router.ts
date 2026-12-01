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

export function roomLink(code: string, broker: number) {
  return `${location.origin}${location.pathname}#/room/${code}?b=${broker}`;
}
