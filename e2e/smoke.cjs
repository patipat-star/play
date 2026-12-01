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
  await d.goto(BASE);
  await d.getByText('เลือกเกม แล้ว').waitFor();
  await d.screenshot({ path: `${OUT}/lobby-desktop.png`, fullPage: true });
  step('lobby desktop overflow=' + (await overflow(d)));

  const m = await (await ctx(browser, { ...devices['iPhone SE'], viewport: { width: 375, height: 700 } })).newPage();
  watch(m, 'mobile');
  await m.goto(BASE);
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

  // ---------- 4) ออนไลน์ 2 เครื่อง ----------
  const A = await (await ctx(browser, { viewport: { width: 1280, height: 860 } })).newPage();
  watch(A, 'A');
  await A.goto(BASE);
  const ccard = A.locator('article', { hasText: 'หมากรุกสากล' });
  await ccard.getByRole('button', { name: 'ตั้งค่าก่อนเล่น' }).click();
  await A.getByRole('button', { name: 'เดินก่อน' }).click();
  await A.getByRole('button', { name: '30 วิ' }).click();
  await A.getByRole('button', { name: 'เริ่มเลย' }).click();
  await A.getByText('ส่งลิงก์ให้เพื่อนกดเข้าห้อง').waitFor({ timeout: 15000 });
  const link = await A.locator('.break-all').innerText();
  await A.screenshot({ path: `${OUT}/waiting-room.png` });
  step('room created: ' + link);

  const Bctx = await ctx(browser, { ...devices['Pixel 7'] });
  const B = await Bctx.newPage();
  watch(B, 'B');
  await B.goto(link.replace(/^https?:\/\/[^/]+\//, BASE));
  await B.getByText(/รอ .* เดิน/).waitFor({ timeout: 15000 });
  await A.getByText('ตาของคุณ').waitFor({ timeout: 15000 });
  step('guest joined, game started on both');

  // race: B พยายามเดินตอนไม่ใช่ตา (ไม่มีปุ่มให้กด) / A เดิน
  await sq(A, idx('e2')).click();
  await sq(A, idx('e4')).click();
  await B.getByText('ตาของคุณ').waitFor({ timeout: 10000 });
  step('A move synced to B');
  await sq(B, idx('e7')).click();
  await sq(B, idx('e5')).click();
  await A.getByText('ตาของคุณ').waitFor({ timeout: 10000 });
  step('B move synced to A');

  // ขอย้อน: B ขอ → A อนุญาต
  await B.getByRole('button', { name: 'ขอย้อน' }).click();
  await A.getByText(/ ขอเดินย้อน$/).waitFor({ timeout: 10000 });
  await A.getByRole('button', { name: 'ตกลง' }).click();
  await B.getByText('ตาของคุณ').waitFor({ timeout: 10000 });
  step('undo request accepted and synced');

  // แชท
  await A.getByRole('button', { name: '👋 สวัสดี' }).click();
  await B.getByRole('button', { name: 'แชท' }).click();
  await B.locator('span.break-words:visible', { hasText: 'สวัสดี' }).first().waitFor({ timeout: 10000 });
  await B.getByRole('button', { name: 'ปิด', exact: true }).click();
  step('chat delivered');

  // รีเฟรช B (auto-reconnect) แล้วเดินต่อ
  await B.reload();
  await B.getByText('ตาของคุณ').waitFor({ timeout: 15000 });
  await sq(B, idx('d7')).click();
  await sq(B, idx('d5')).click();
  await A.getByText('ตาของคุณ').waitFor({ timeout: 10000 });
  step('B refreshed, reconnected and moved');

  // รีเฟรช host A แล้วเกมยังเดินต่อได้
  await A.reload();
  await A.getByText('ตาของคุณ').waitFor({ timeout: 15000 });
  await sq(A, idx('e4')).click();
  await sq(A, idx('d5')).click();
  await B.getByText('ตาของคุณ').waitFor({ timeout: 10000 });
  step('host refreshed and continued');

  // นาฬิกา: เทียบเวลาที่เหลือสองเครื่อง
  const clockA = await A.locator('.font-mono.tabular-nums').allInnerTexts();
  const clockB = await B.locator('.font-mono.tabular-nums').allInnerTexts();
  step('clocks A=' + clockA.join(',') + ' B=' + clockB.join(','));

  // หมดเวลา: B ไม่เดิน 30 วินาที → A ชนะ
  await A.getByText('คุณชนะ').waitFor({ timeout: 40000 });
  await B.getByText('คุณแพ้').waitFor({ timeout: 5000 });
  step('timeout detected on both');
  await A.screenshot({ path: `${OUT}/online-over-desktop.png` });
  await B.screenshot({ path: `${OUT}/online-over-mobile.png` });

  // แมตช์ใหม่
  await A.getByRole('button', { name: 'เล่นอีกรอบ' }).click();
  await B.getByRole('button', { name: 'เล่นอีกรอบ' }).click();
  await B.getByText('ตาของคุณ').waitFor({ timeout: 10000 }); // สลับฝ่าย B เดินก่อน
  step('rematch started with swapped sides');

  // ประวัติ
  await A.goto(BASE + '#/history');
  await A.getByText('ชนะ').first().waitFor();
  step('history saved');

  console.log('\nERRORS:', errors.length ? '\n' + errors.join('\n') : 'none');
  await browser.close();
  process.exit(errors.length ? 1 : 0);
})().catch((e) => {
  console.error('FAILED:', e.message);
  console.log('\nERRORS so far:', errors.join('\n') || 'none');
  process.exit(2);
});
