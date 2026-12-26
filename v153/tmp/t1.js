const { load, tournament } = require('/home/user/sideout-rest/tests/unit/load.js');
const app = load('js/sched/objective.js');
const ev = tournament(app, { courts: 2, end: '12:00', rules: { maxPlay: 3 }, cats: [{ type: '2x2', n: 4, pools: [[1, 2, 3, 4]] }] });
const d = ev.divs[0];
const games = JSON.parse(process.argv[2]);
const made = games.map(([h, a, hm, court, ref]) => ({ ev: ev.id, div: d.id, pool: 'A', stage: 'pool', home: d.teams[h - 1], away: d.teams[a - 1], court: 'Court ' + court, start: app.at(app.dayTs(ev, 0), hm), ref: ref ? d.teams[ref - 1] : null }));
const ms = app.run('(function (j) { const l = JSON.parse(j).map(mkMatch); S.matches.push(...l); return l; })')(JSON.stringify(made));
console.log(app.schedViolations(ev, ms).map(v => v.rule + ' ' + JSON.stringify(v.x || v.more || '')).join('\n'));
