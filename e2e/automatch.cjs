// E2E: เปิดลิงก์หลัก → เข้าห้องอัตโนมัติ (จับคู่ 2 คน/ห้อง, กันชนกันเมื่อเข้าพร้อมกัน)
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:4173/';
const BROKER = process.env.BROKER || 'ws://localhost:8883';
const errors = [];
const step = (m) => console.log('✓', m);
async function open(browser, tag) {
  const c = await browser.newContext({ viewport: { width: 390, height: 800 } });
  await c.addInitScript((b) => localStorage.setItem('bh.brokers', JSON.stringify([b])), BROKER);
  const p = await c.newPage();
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|net::ERR_/.test(m.text())) errors.push(`[${tag}] ${m.text()}`); });
  p.on('pageerror', (e) => errors.push(`[${tag}] pageerror: ${e.message}`));
  return p;
}
const code = (p) => p.url().match(/room\/(\d{6})/)?.[1];
const full = (p) => p.getByText('2/2 เต็มแล้ว').waitFor({ timeout: 30000 });

(async () => {
  const browser = await chromium.launch();
  // 1) สองคนเปิดลิงก์หลัก "พร้อมกัน"
  const [A, B] = await Promise.all([open(browser, 'A'), open(browser, 'B')]);
  await Promise.all([A.goto(BASE), B.goto(BASE)]);
  await Promise.all([full(A), full(B)]);
  if (code(A) !== code(B)) errors.push(`A/B in different rooms ${code(A)} ${code(B)}`);
  step(`simultaneous A+B → same room ${code(A)} (2/2)`);

  // 2) คนที่ 3 ได้ห้องใหม่ที่รออยู่ (1/2)
  const C = await open(browser, 'C');
  await C.goto(BASE);
  await C.getByText('1/2 คน').waitFor({ timeout: 40000 }).catch(async (e) => { console.log('C url', C.url(), await C.evaluate(() => sessionStorage.getItem('bh.skip'))); throw e; });
  if (code(C) === code(A)) errors.push('C landed in full room');
  step(`C → new waiting room ${code(C)}`);

  // 3) คนที่ 4 เข้าห้องของ C
  const D = await open(browser, 'D');
  await D.goto(BASE);
  await Promise.all([full(C), full(D)]);
  if (code(C) !== code(D)) errors.push(`C/D different rooms ${code(C)} ${code(D)}`);
  step(`D → joins C's room ${code(D)} (2/2)`);

  // 4) คนที่ 5 เปิดลิงก์ห้องที่เต็มแล้วโดยตรงแบบ auto → ถูกพาไปห้องใหม่
  const E = await open(browser, 'E');
  await E.goto(`${BASE}#/room/${code(A)}?b=0&auto=1`);
  await E.getByText('1/2 คน').waitFor({ timeout: 30000 });
  if (code(E) === code(A)) errors.push('E stuck in full room');
  step(`E with full-room auto link → rematched to ${code(E)}`);

  // 5) เริ่มเกมได้จริงในห้อง A/B
  await A.getByRole('button', { name: /หมากรุกสากล/ }).first().click();
  await A.getByRole('button', { name: /เริ่มเล่นหมากรุกสากล/ }).click();
  await Promise.race([A.getByText('ตาของคุณ').waitFor({ timeout: 15000 }), B.getByText('ตาของคุณ').waitFor({ timeout: 15000 })]);
  step('A/B start chess from the room');
  await A.screenshot({ path: (process.env.OUT || '.') + '/auto-A.png' });

  await browser.close();
  if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exit(1); }
  console.log('ALL OK, 0 console errors');
})().catch((e) => { console.error(e); console.log(errors.join('\n')); process.exit(1); });
