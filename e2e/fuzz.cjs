// คลิกสุ่มบนกระดานทุกเกม (โหมด 2 คนจอเดียว) เพื่อหา error/ค้าง
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:4173/';
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1200, height: 900 } });
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  p.on('console', (m) => m.type() === 'error' && !/fonts|ERR_/.test(m.text()) && errs.push(m.text()));
  let seed = 7;
  const rnd = (n) => ((seed = (seed * 16807) % 2147483647), seed % n);
  for (const name of ['หมากฮอสไทย', 'หมากรุกไทย', 'หมากรุกสากล', 'หมากรุกจีน', 'หมากล้อม', 'หมากหนีบ', 'โอเทลโล่']) {
    await p.goto(BASE);
    await p.locator('article', { hasText: name }).getByRole('button', { name: '2 คนจอเดียว' }).click();
    await p.waitForTimeout(300);
    const cells = await p.locator('button[aria-label^="ช่อง "]').count();
    let clicks = 0;
    for (let k = 0; k < 900 && clicks < 900; k++) {
      if (await p.getByText(/ชนะ!|เสมอ 🤝/).count()) break;
      // คลิกสุ่ม 2 ครั้ง (เลือกตัว + ปลายทาง) ผ่าน DOM โดยตรงเพื่อความเร็ว
      await p.evaluate(([a, c]) => {
        const bs = document.querySelectorAll('button[aria-label^="ช่อง "]');
        bs[a]?.click();
        bs[c]?.click();
      }, [rnd(cells), rnd(cells)]);
      if (rnd(20) === 0) {
        const pass = p.getByRole('button', { name: 'ผ่านตา' });
        if (await pass.count()) await pass.first().click();
      }
      if (await p.getByText('เลือกหมากที่จะโปรโมต').count()) await p.getByRole('button', { name: 'ควีน' }).click();
      clicks++;
    }
    const moves = await p.locator('aside .grid button').count();
    console.log(name, 'moves recorded:', moves, 'errors:', errs.length);
  }
  console.log(errs.slice(0, 10).join('\n') || 'no errors');
  await b.close();
  process.exit(errs.length ? 1 : 0);
})();
