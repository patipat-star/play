// E2E: หลุด/ปิดแท็บ/เน็ตดับ แล้วกลับเข้าเกมเดิม + ที่นั่งไม่ถูกคนใหม่แย่ง
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:4173/';
const BROKER = process.env.BROKER || 'ws://localhost:8883';
const errors = [];
const step = (m) => console.log('✓', m);
const idx = (n) => (8 - Number(n[1])) * 8 + (n.charCodeAt(0) - 97);
const sq = (p, n) => p.locator(`button[aria-label="ช่อง ${idx(n)}"]`);
async function context(browser) {
  const c = await browser.newContext({ viewport: { width: 390, height: 820 } });
  await c.addInitScript((b) => localStorage.setItem('bh.brokers', JSON.stringify([b])), BROKER);
  return c;
}
function watch(p, tag) {
  p.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g|net::ERR_|WebSocket/.test(m.text())) errors.push(`[${tag}] ${m.text()}`); });
  p.on('pageerror', (e) => errors.push(`[${tag}] pageerror: ${e.message}`));
}
const code = (p) => p.url().match(/room\/(\d{6})/)?.[1];
async function move(W, X, from, to) {
  await W.getByText('ตาของคุณ').waitFor({ timeout: 20000 });
  await sq(W, from).click();
  await sq(W, to).click();
  await X.getByText('ตาของคุณ').waitFor({ timeout: 20000 });
}

(async () => {
  const browser = await chromium.launch();
  const ca = await context(browser), cb = await context(browser);
  let A = await ca.newPage(); watch(A, 'A');
  let B = await cb.newPage(); watch(B, 'B');
  await A.goto(BASE);
  await A.getByText('1/2 คน').waitFor({ timeout: 20000 });
  await B.goto(BASE);
  await Promise.all([A.getByText('2/2 เต็มแล้ว').waitFor({ timeout: 20000 }), B.getByText('2/2 เต็มแล้ว').waitFor({ timeout: 20000 })]);
  const room = code(A);
  if (code(B) !== room) errors.push('A/B not in same room');
  await A.getByRole('button', { name: /หมากรุกสากล/ }).first().click();
  await A.getByRole('button', { name: 'เริ่มเล่นหมากรุกสากล' }).click();
  await Promise.race([A.getByText('ตาของคุณ').waitFor({ timeout: 15000 }), B.getByText('ตาของคุณ').waitFor({ timeout: 15000 })]);
  const aWhite = (await A.getByText('ตาของคุณ').count()) > 0;
  let W = aWhite ? A : B, X = aWhite ? B : A;
  await move(W, X, 'e2', 'e4');
  step(`room ${room}: game started, first move synced`);

  // 1) ฝ่ายผู้มาเยือน (B) ปิดแท็บ → A เห็นว่าหลุด
  const bWasWhite = !aWhite;
  await B.close();
  await A.getByText(/กำลังรอกลับมาเล่นต่อ/).waitFor({ timeout: 20000 });
  step('B closed tab → A sees "opponent disconnected, seat held"');

  // 2) คนใหม่เปิดลิงก์หลักตอน B ไม่อยู่ → ต้องไม่ได้ที่นั่งของ B
  const cc = await context(browser); const C = await cc.newPage(); watch(C, 'C');
  await C.goto(BASE);
  await C.getByText('1/2 คน').waitFor({ timeout: 20000 });
  if (code(C) === room) errors.push('new visitor took the held seat');
  step(`new visitor C got a different room ${code(C)} (B's seat kept)`);
  await cc.close();

  // 3) B เปิดลิงก์หลักอีกครั้ง → กลับเข้าเกมเดิมทันที
  B = await cb.newPage(); watch(B, 'B2');
  await B.goto(BASE);
  await B.waitForURL(new RegExp(`room/${room}`), { timeout: 15000 });
  await B.locator('button[aria-label="ช่อง 0"]').waitFor({ timeout: 20000 });
  await A.getByText(/กำลังรอกลับมาเล่นต่อ/).waitFor({ state: 'detached', timeout: 20000 });
  W = bWasWhite ? B : A; X = bWasWhite ? A : B;
  await move(X, W, 'e7', 'e5');
  step('B reopened main link → back in same game, move synced, A no longer sees "disconnected"');

  // 4) เจ้าของห้อง (A) ปิดแท็บแล้วเปิดลิงก์หลักใหม่ → กลับมาเป็นเจ้าของห้อง เกมเดินต่อ
  await A.close();
  A = await ca.newPage(); watch(A, 'A2');
  await A.goto(BASE);
  await A.waitForURL(new RegExp(`room/${room}`), { timeout: 15000 });
  await A.locator('button[aria-label="ช่อง 0"]').waitFor({ timeout: 20000 });
  W = aWhite ? A : B; X = aWhite ? B : A;
  await move(W, X, 'g1', 'f3');
  step('host A reopened main link → same game, host role resumed, move synced');

  // 5) เน็ตของ B ดับ 8 วินาที แล้วกลับมา → เดินต่อได้
  await cb.setOffline(true);
  await B.waitForTimeout(8000);
  await cb.setOffline(false);
  W = aWhite ? B : A; X = aWhite ? A : B; // ตาของฝ่ายดำ
  await move(W, X, 'b8', 'c6');
  step('B network dropped 8s → auto reconnected, move synced');

  // 6) B เดินตอนเน็ตดับ → ตาเดินถูกเก็บไว้และส่งเมื่อกลับมา
  const blackPage = aWhite ? B : A, whitePage = aWhite ? A : B;
  await move(whitePage, blackPage, 'f1', 'c4');
  const ctxBlack = aWhite ? cb : ca;
  await ctxBlack.setOffline(true);
  await sq(blackPage, 'g8').click();
  await sq(blackPage, 'f6').click();
  await blackPage.waitForTimeout(3000);
  await ctxBlack.setOffline(false);
  await whitePage.getByText('ตาของคุณ').waitFor({ timeout: 25000 });
  step('move made while offline was delivered after reconnect');

  await browser.close();
  if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exit(1); }
  console.log('ALL OK, 0 console errors');
})().catch((e) => { console.error(e.message); console.log(errors.join('\n')); process.exit(1); });
