const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch(); const p = await b.newPage();
  const r = await p.evaluate(() => {
    const c = document.createElement('canvas').getContext('2d');
    const out = {};
    for (const w of [600, 700]) {
      c.font = `${w} 100px Inter`;
      const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 .×x-–·\'’éèêàçÉ/()&+,:';
      out[w] = Object.fromEntries([...chars].map(ch => [ch, Math.round(c.measureText(ch).width) / 100]));
      out[w + 'check'] = document.fonts.check(`${w} 100px Inter`);
      out[w + 'words'] = ['Masculin 4×4 Intermédiaire', 'Masc. 4×4 Int.', 'Masc.', 'Mixte', 'Fém.', 'Féminin 6×6 Intermédiaire', 'Mixte 6×6 Récréatif', 'WWW MMM', 'illi'].map(s => [s, c.measureText(s).width / 100]);
    }
    c.font = '700 100px monospace'; out.mono = c.measureText('a').width;
    return out;
  });
  console.log(JSON.stringify(r));
  await b.close();
})();
