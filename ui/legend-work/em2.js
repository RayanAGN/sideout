const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const r = await p.evaluate(() => {
    const c = document.createElement('canvas').getContext('2d');
    c.font = '700 1000px Inter';
    let s = '';
    for (let i = 32; i < 127; i++) s += String(Math.min(99, Math.ceil(c.measureText(String.fromCharCode(i)).width / 10))).padStart(2, '0');
    return { s, x: c.measureText('×').width / 10, W: c.measureText('W').width / 10, oe: c.measureText('œ').width / 10, dash: c.measureText('–').width/10, apo: c.measureText('’').width/10, mid: c.measureText('·').width/10 };
  });
  console.log(JSON.stringify(r));
  await b.close();
})();
