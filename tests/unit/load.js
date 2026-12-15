/* Sideout · tests/unit/load.js — runs the app's plain scripts in Node, for the unit tests (tests/unit/<file>.test.js).

   The app has no build step and no modules: index.html loads plain scripts, in an order, and they share their top-level names. A
   unit test gets the same thing: load('js/sched/calendar.js') runs every script index.html lists up to and including that one, in
   that order, in a fresh context. A test therefore breaks when the load order does, or when a file starts to need a file that comes
   after it.

   const { load, tournament, same } = require('./load.js');
   const app = load('js/sched/pools-model.js');      one fresh context per call
   app.poolMatches(d, p)                              any top-level name of the scripts loaded (a function, a constant)
   app.run('S.matches.length')                        or any expression, evaluated in that context
   const ev = tournament(app, { courts: 4, cats: [{ type: '4x4', n: 8 }] })      a small tournament made by hand, fictional teams
   same(got, expected)                                deep equality on the values (see below)

   Stubs: only what the generator really touches outside the language itself. `window`, because build.js reads window.SCHED_DEBUG
   (the bench's switch), and `performance`, because build.js times its steps. Nothing of the page (document, localStorage): a script
   that starts to need one at load time, or a generator function that starts to draw, fails here, on purpose. */
'use strict';
const fs = require('fs'),
  path = require('path'),
  vm = require('vm'),
  assert = require('node:assert/strict');
const ROOT = path.resolve(__dirname, '..', '..');

/* The scripts of the app, in the order index.html loads them. */
const scripts = () => [...fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8').matchAll(/<script src="(js\/[^"?]+)/g)].map(m => m[1]);

function load(last) {
  const all = scripts(),
    n = all.indexOf(last);
  if (n < 0) throw new Error(last + ' is not a script of index.html');
  const ctx = vm.createContext({ console, performance });
  ctx.window = ctx;
  for (const f of all.slice(0, n + 1)) vm.runInContext(fs.readFileSync(path.join(ROOT, f), 'utf8'), ctx, { filename: f });
  const run = code => vm.runInContext(code, ctx);
  /* app.name reads the name in the context: `const` and `let` of a script are not properties of its global object */
  return new Proxy({}, { get: (_, k) => (k === 'run' ? run : typeof k === 'string' ? run(k) : undefined) });
}

/* Fictional team names (the app's own test names, js/model.js TESTN, are drawn with the clock: here the k-th team always has the same). */
const NAMES = ['Hiboux', 'Castors', 'Orignaux', 'Huards', 'Renards', 'Ratons', 'Bernaches', 'Carcajous', 'Lynx', 'Marmottes', 'Faucons'];
NAMES.push('Bélugas', 'Wapitis', 'Grizzlis', 'Pics', 'Loups', 'Hérons', 'Bisons', 'Moufettes', 'Cerfs', 'Aigles', 'Phoques', 'Truites');

/* Runs inside the context (its text is evaluated there), so that every object it makes belongs to the app's side. */
function makeInApp(json, names) {
  const E = JSON.parse(json);
  S = { me: 'u1', lang: 'en', users: {}, teams: {}, events: [], matches: [], notes: [], ann: [], orgs: [], templates: [], favs: {} };
  LANG = 'en';
  const day = { start: E.start || '09:00', end: E.end || '18:00', courts: E.courts || 4 };
  const ev = { id: 'ev1', kind: 'tournament', name: 'Tournoi fictif', date: new Date(2027, 0, 9).getTime(), slot: E.slot || 30 };
  Object.assign(ev, { days: E.days || 1, poDay: 0, minGames: 0, rules: Object.assign({}, DEF_RULES, E.rules || {}), divs: [] });
  ev.dayCfg = Array.from({ length: ev.days }, (_, i) => Object.assign({}, day, (E.dayCfg || [])[i] || {}));
  Object.assign(ev, E.set || {});
  /* The days and the courts are worked out by syncDays (model.js), which needs calendar.js: a test of a file loaded before it gets a
     tournament with no court and no hour, which is all such a file knows. */
  if (typeof fitDayToCourts === 'function') syncDays(ev);
  S.events.push(ev);
  (E.cats || []).forEach((c, i) => {
    const base = { id: 'c' + (i + 1), gender: c.gender || 'Coed', type: c.type || '4x4', level: 'Intermediate', fmt: 'f2-21', advAll: 4 };
    const d = normDiv(Object.assign(base, { name: base.gender + ' ' + base.type, max: 40, price: 0 }, c.set || {}));
    ev.divs.push(d);
    for (let k = 0; k < c.n; k++) {
      const id = d.id + 't' + (k + 1);
      const name = names[k % names.length] + ' ' + (i + 1);
      S.teams[id] = { id, name, ev: ev.id, div: d.id, captain: 'u1', players: [], strength: 0.5, paid: true, at: 1 };
      d.teams.push(id);
    }
    if (c.plan) d.plan = c.plan.map(r => Object.assign({ size: 0, cross: false, games: 0 }, r));
    if (c.pools) d.pools = c.pools.map((l, k) => ({ id: LET[k], teams: l.map(x => d.teams[x - 1]) }));
  });
  return ev;
}

/* A small tournament made by hand, in the app's own data (S), and returned. Every setting not given is the plainest one: one day
   09:00-18:00, 4 courts, 30-minute matches, no promise of matches, 4 teams to the playoffs, the app's default referee rules.
   spec: { courts, start, end, slot, days, dayCfg: [per-day overrides], rules, set: {fields written on the tournament},
           cats: [{ gender, type, n, set: {fields written on the category}, plan: [rows], pools: [[team number from 1, ...]] }] }
   Team ids read c<category>t<team>, both from 1 (c1t3: third team of the first category). Each call starts from empty data. */
const tournament = (app, spec) => app.run('(' + makeInApp + ')')(JSON.stringify(spec || {}), NAMES);

/* Deep equality on the values. A value made by the app's scripts lives in another context than the test's, so its arrays and
   objects have other prototypes and assert.deepStrictEqual would call them different: both sides are compared as JSON. */
const same = (got, expected, msg) => assert.deepStrictEqual(JSON.parse(JSON.stringify(got)), JSON.parse(JSON.stringify(expected)), msg);

module.exports = { load, tournament, same, scripts };
