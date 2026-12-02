import { useRoute } from './lib/router';
import { AutoMatch } from './ui/AutoMatch';
import { Lobby } from './ui/Lobby';
import { Fade, HistoryPage, LocalPage, ReplayPage, RoomPage } from './ui/Pages';

export default function App() {
  const r = useRoute();
  const [p0, p1] = r.path;
  const key = r.path.join('/');
  let page: React.ReactNode;
  if (p0 === 'room' && p1) page = <RoomPage key={p1} code={p1} broker={r.query.has('b') ? Number(r.query.get('b')) : undefined} auto={r.query.get('auto') === '1'} />;
  else if (p0 === 'local' && p1) page = <LocalPage key={p1} code={p1} />;
  else if (p0 === 'history') page = <HistoryPage />;
  else if (p0 === 'replay' && p1) page = <ReplayPage id={decodeURIComponent(p1)} />;
  else if (p0 === 'menu') page = <Lobby />;
  // หน้าตัวอย่างดีไซน์ (Artifact) ต่อเซิร์ฟเวอร์ออนไลน์ไม่ได้ จึงเปิดที่เมนูเกม
  else page = import.meta.env.VITE_PREVIEW ? <Lobby /> : <AutoMatch />;
  return <Fade k={key}>{page}</Fade>;
}
