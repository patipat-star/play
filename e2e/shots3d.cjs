// ภาพหน้าจอกระดาน 3 มิติ ทุกเกม (desktop + มือถือ)
const { chromium, devices } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:4173/';
const OUT = process.env.OUT || '.';
const GAMES = ['หมากฮอสไทย', 'หมากรุกไทย', 'หมากรุกสากล', 'หมากรุกจีน', 'หมากล้อม', 'หมากหนีบ', 'โอเทลโล่'];
(async () => {
  const b = await chromium.launch();
  const errors = [];
  for (const [tag, opts] of [['desk', { viewport: { width: 1366, height: 860 } }], ['m375', { ...devices['iPhone SE'], viewport: { width: 375, height: 740 } }]]) {
    const c = await b.newContext(opts);
    await c.addInitScript(() => localStorage.setItem('bh.brokers', JSON.stringify(['ws://localhost:8883'])));
    const p = await c.newPage();
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => m.type() === 'error' && !/net::ERR_|fonts/.test(m.text()) && errors.push(m.text()));
    for (const [n, name] of GAMES.entries()) {
      if (tag === 'm375' && ![0, 2, 4, 6].includes(n)) continue;
      await p.goto(BASE + '#/menu');
      await p.locator('article', { hasText: name }).getByRole('button', { name: '2 คนจอเดียว' }).click();
      await p.locator('button[aria-label="ช่อง 0"]').waitFor();
      // เลือกหมากหนึ่งตัวเพื่อดูการยก
      const first = p.locator('.cursor-pointer[aria-label^="ช่อง"]').first();
      if (await first.count()) await first.click();
      await p.waitForTimeout(700);
      await p.screenshot({ path: `${OUT}/${tag}-${n}.png` });
      const ov = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
      if (ov > 0) errors.push(`${tag} ${name} overflow ${ov}`);
    }
  }
  await b.close();
  console.log(errors.length ? 'ERRORS\n' + errors.join('\n') : 'shots ok');
})();
