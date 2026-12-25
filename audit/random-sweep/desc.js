const { genRandom } = require('/home/user/sideout/tests/stress.js');
const ids = process.argv.slice(2).map(Number);
for (const i of ids){ const s = genRandom(1, i); console.log(s.id + ' | ' + s.desc);
  if (process.env.FULL) console.log(JSON.stringify({ ev: s.ev, cats: s.cats })); }
