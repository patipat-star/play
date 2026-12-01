const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:4173/';
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await p.goto(BASE);
  for (const [name, file] of [['หมากรุกจีน', 'xq'], ['หมากรุกไทย', 'mk'], ['หมากฮอสไทย', 'ck'], ['หมากล้อม', 'go']]) {
    await p.locator('article', { hasText: name }).getByRole('button', { name: '2 คนจอเดียว' }).click();
    await p.waitForTimeout(900);
    await p.screenshot({ path: `${process.env.OUT}/${file}.png` });
    await p.goto(BASE);
  }
  await p.locator('article', { hasText: 'หมากล้อม' }).getByRole('button', { name: 'ตั้งค่าก่อนเล่น' }).click();
  await p.getByRole('button', { name: 'บอท', exact: true }).click();
  await p.getByRole('button', { name: '19×19' }).click();
  await p.getByRole('button', { name: 'เริ่มเลย' }).click();
  await p.waitForTimeout(900);
  await p.screenshot({ path: `${process.env.OUT}/go19.png` });
  await b.close();
})();
