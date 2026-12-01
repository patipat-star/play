// E2E: ทดสอบหน้าเว็บจริงด้วย Chromium (Playwright)
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:4173/';
const BROKER = process.env.BROKER || 'ws://localhost:8883';
const OUT = process.env.OUT || '.';
const errors = [];
function watch(page, tag) {
  page.on('console', (m) => {
    if (m.type() === 'error' || m.type() === 'warning') {
      const t = m.text();
      if (/fonts\.g|ERR_TUNNEL|net::ERR_/.test(t)) return; // ฟอนต์ภายนอกถูกบล็อกใน sandbox นี้
      errors.push(`[${tag}] ${m.type()}: ${t}`);
    }
  });
  page.on('pageerror', (e) => errors.push(`[${tag}] pageerror: ${e.message}`));
}
async function ctx(browser, opts = {}) {
  const c = await browser.newContext(opts);
  await c.addInitScript((b) => localStorage.setItem('bh.brokers', JSON.stringify([b])), BROKER);
  return c;
}
async function overflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}
const sq = (page, i) => page.locator(`button[aria-label="ช่อง ${i}"]`);
const idx = (n) => (8 - Number(n[1])) * 8 + (n.charCodeAt(0) - 97);
const step = (msg) => console.log('✓', msg);

(async () => {
  const browser = await chromium.launch();
  // ---------- 1) หน้าแรก desktop + มือถือ 375px ----------
  const d = await (await ctx(browser, { viewport: { width: 1280, height: 860 } })).newPage();
  watch(d, 'desktop');
  await d.goto(BASE + '#/menu');
  await d.getByText('เลือกเกม แล้ว').waitFor();
  await d.screenshot({ path: `${OUT}/lobby-desktop.png`, fullPage: true });
  step('lobby desktop overflow=' + (await overflow(d)));

  const m = await (await ctx(browser, { ...devices['iPhone SE'], viewport: { width: 375, height: 700 } })).newPage();
  watch(m, 'mobile');
  await m.goto(BASE + '#/menu');
  await m.getByText('เลือกเกม แล้ว').waitFor();
  await m.screenshot({ path: `${OUT}/lobby-375.png`, fullPage: true });
  const ov = await overflow(m);
  step('lobby 375 overflow=' + ov);
  if (ov > 0) errors.push('horizontal overflow on 375px lobby: ' + ov);

  // ---------- 2) กติกา + กระดานทดลอง ทุกเกม ----------
  for (const name of ['หมากฮอสไทย', 'หมากรุกไทย', 'หมากรุกสากล', 'หมากรุกจีน', 'หมากล้อม', 'หมากหนีบ', 'โอเทลโล่']) {
    await m.getByRole('button', { name: `กติกา ${name}` }).click();
    await m.getByText('กระดานทดลอง').waitFor();
    if (name === 'หมากรุกจีน') await m.screenshot({ path: `${OUT}/rules-xiangqi-375.png` });
    await m.getByRole('button', { name: 'ปิด', exact: true }).click();
  }
  step('rules sheets open/close for 7 games');

  // ---------- 3) เล่นกับบอท (หมากรุกสากล) บนมือถือ ----------
  const card = m.locator('article', { hasText: 'หมากรุกสากล' });
  await card.getByRole('button', { name: 'เล่นกับบอท' }).click();
  await m.getByText('ตาของคุณ').waitFor();
  await sq(m, idx('e2')).click();
  await sq(m, idx('e4')).click();
  await m.getByText('ตาของคุณ').waitFor({ timeout: 10000 }); // บอทตอบ
  step('bot replied in chess');
  await m.screenshot({ path: `${OUT}/game-bot-375.png` });
  const ov2 = await overflow(m);
  if (ov2 > 0) errors.push('horizontal overflow on 375px game: ' + ov2);
  await m.getByRole('button', { name: 'ย้อน' }).click();
  await m.waitForTimeout(300);
  const moves = await m.locator('text=ยังไม่มีการเดิน').count();
  step('undo vs bot → back to start: ' + (moves > 0));
  if (!moves) errors.push('undo vs bot did not return to start');

  // ---------- 4) ออนไลน์: สร้างห้องก่อน → เพื่อนเข้า → เลือกเกม ----------
  const A = await (await ctx(browser, { viewport: { width: 1280, height: 860 } })).newPage();
  watch(A, 'A');
  await A.goto(BASE + '#/menu');
  await A.getByRole('button', { name: 'สร้างห้อง แล้วส่งลิงก์ให้เพื่อน' }).click();
  await A.getByTestId('room-link').waitFor({ timeout: 15000 });
  const link = (await A.getByTestId('room-link').innerText()).replace(/^https?:\/\/[^/]+\//, BASE);
  await A.screenshot({ path: `${OUT}/room-waiting.png` });
  step('empty room created: ' + link);

  const B = await (await ctx(browser, { ...devices['Pixel 7'] })).newPage();
  watch(B, 'B');
  await B.goto(link);
  await B.getByText('2/2 เต็มแล้ว').waitFor({ timeout: 15000 });
  await A.getByText('2/2 เต็มแล้ว').waitFor({ timeout: 15000 });
  await B.screenshot({ path: `${OUT}/room-choosing-mobile.png`, fullPage: true });
  step('friend joined by link → both in room (2/2)');

  const C = await (await ctx(browser, { viewport: { width: 390, height: 800 } })).newPage();
  watch(C, 'C');
  await C.goto(link);
  await C.getByText(/เต็มแล้ว/).first().waitFor({ timeout: 15000 });
  if (!(await C.getByText('ห้องนี้มีผู้เล่นครบ 2 คนแล้ว').count())) errors.push('third visitor did not see room-full page');
  step('third visitor sees "room full"');
  await C.close();

  await A.getByRole('button', { name: /หมากรุกสากล/ }).first().click();
  await A.getByRole('button', { name: '30 วิ' }).click();
  await A.getByRole('button', { name: 'เริ่มเล่นหมากรุกสากล' }).click();
  await Promise.race([A.getByText('ตาของคุณ').waitFor({ timeout: 15000 }), B.getByText('ตาของคุณ').waitFor({ timeout: 15000 })]);
  const aFirst = await A.getByText('ตาของคุณ').count();
  const W = aFirst ? A : B, X = aFirst ? B : A;
  step('game chosen in room and started on both (first mover: ' + (aFirst ? 'host' : 'friend') + ')');

  await sq(W, idx('e2')).click();
  await sq(W, idx('e4')).click();
  await X.getByText('ตาของคุณ').waitFor({ timeout: 10000 });
  step('move synced');
  await sq(X, idx('e7')).click();
  await sq(X, idx('e5')).click();
  await W.getByText('ตาของคุณ').waitFor({ timeout: 10000 });
  step('reply synced');

  // ขอย้อน: X ขอ → W อนุญาต
  await X.getByRole('button', { name: 'ขอย้อน' }).first().click();
  await W.getByText(/ ขอเดินย้อน$/).waitFor({ timeout: 10000 });
  await W.getByRole('button', { name: 'ตกลง' }).click();
  await X.getByText('ตาของคุณ').waitFor({ timeout: 10000 });
  step('undo request accepted and synced');

  // แชท
  await A.getByRole('button', { name: '👋 สวัสดี' }).first().click();
  await B.getByRole('button', { name: 'แชท' }).click();
  await B.locator('span.break-words:visible', { hasText: 'สวัสดี' }).first().waitFor({ timeout: 10000 });
  await B.getByRole('button', { name: 'ปิด', exact: true }).click();
  step('chat delivered');

  // รีเฟรชทั้งสองฝั่ง (auto-reconnect)
  await X.reload();
  await X.getByText('ตาของคุณ').waitFor({ timeout: 15000 });
  await W.reload();
  await W.getByText(/รอ .* เดิน/).waitFor({ timeout: 15000 });
  await sq(X, idx('d7')).click();
  await sq(X, idx('d5')).click();
  await W.getByText('ตาของคุณ').waitFor({ timeout: 10000 });
  step('both refreshed, reconnected, game continued');

  // หมดเวลา: W ไม่เดิน 30 วินาที → X ชนะ
  await X.getByText('คุณชนะ').waitFor({ timeout: 40000 });
  await W.getByText('คุณแพ้').waitFor({ timeout: 5000 });
  step('timeout detected on both');
  await A.screenshot({ path: `${OUT}/online-over-desktop.png` });

  // เปลี่ยนเกมในห้องเดิม
  await W.getByRole('button', { name: /เปลี่ยนเกม/ }).click();
  await X.getByRole('button', { name: /เริ่มเล่น/ }).waitFor({ timeout: 10000 });
  await X.getByRole('button', { name: /โอเทลโล่/ }).first().click();
  await X.getByRole('button', { name: 'เริ่มเล่นโอเทลโล่' }).click();
  await Promise.race([A.getByText('ตาของคุณ').waitFor({ timeout: 15000 }), B.getByText('ตาของคุณ').waitFor({ timeout: 15000 })]);
  step('switched game to Othello in the same room');

  // ประวัติ
  await A.goto(BASE + '#/history');
  await A.getByText(/ชนะ|แพ้/).first().waitFor();
  step('history saved');

  console.log('\nERRORS:', errors.length ? '\n' + errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error('FAILED:', e.message);
  console.log('\nERRORS so far:', errors.join('\n') || 'none');
  process.exit(2);
});
