#!/usr/bin/env node
/* Sideout · tests/stress.js — stress bench of the schedule generator (buildEvent in js/sched/build.js).

   TZ=America/Toronto node tests/stress.js [--n 300] [--seed 1] [--only <id,...|/regex/>] [--grid] [--label base]
                                           [--workers 4] [--named-only] [--table] [--timeout 180] [--validate]
   TZ=America/Toronto node tests/stress.js --compare a.json b.json [--same]
   TZ=America/Toronto node tests/stress.js --update-baseline            (on purpose only, as tests/regression.py --update)

   Loads index.html in Chromium (demo mode), builds every scenario with the real generator and checks it:
   - named scenarios (the client's 3 real tournament layouts, the two regression fixtures, the repro cases found by testing, the
     first-time organizer's: only the teams, the courts and the hours are given and every setting is the default)
     plus --n seeded random tournaments that cover every setting the generator reads;
   - hard rules (any violation = FAIL): court, team, referee double booking (bracket seats included), max matches in a
     row, pauses, court hours, category / pool / team start times, playoffs after pools and on poDay, every pool match
     once, every bracket match placed, referee not in its own match, no page error, build time;
   - quality: end vs lower bounds (court time, per-category critical path, referees), finals per category, minutes between the consolation final and the main final (finApart), court time
     left idle while a match could start, playoff matches that start 15 minutes or more after a time when their teams and a
     court were free (poWaits; poWaitsWave: those that follow, on the same court, a match of their own round), matches
     without referee, court / category / net changes, long breaks,
     matches after closing, pool matches without a referee while a team of the category was free (noRefAvoid), how unevenly the
     referee duties are shared (refUneven: per category, the most pool matches a team referees minus the fewest, summed).
   - operations after the build (critic additions, skipped with --no-ops), each from the same built schedule and checked with the
     same hard rules (a failure is OP:<op>:<rule>, counted only above what the build itself already broke): lite build (capacity
     path), rebuild of the playoffs alone, redo of one category (others must not move), refill of cleared referees, absent team,
     pool in 3 sets (the trial must leave no trace), adjust after start (matches under way must not move), Swiss pairing after
     round 1; on the named scenarios and every 10th random one also determinism (second build identical), picking an option
     of "Choices made" (its signature must rebuild it) and the search for a later start (delayTries, and the first two tries
     with probeStart: a trial must leave no trace);
   --validate: also runs the app's own schedViolations() (js/sched/ledger.js) wherever the hard rules are checked and lists where its counts differ
   from this checker's (scenario field vdiff); this checker stays the independent judge.
   It changes no schedule and no measure.
   Fingerprints (reorganisation of the generator, 14 Dec. 2026: the proof that a pass changes no schedule): every scenario keeps a hash of
   its schedule after the build and after each operation (field fp: the sorted list of div|pool|stage|round|label|home|away|hs|as|ref|
   refSpec|court|start|dur|fmt|swiss|refDouble|refCoi of every match, ids replaced by positions so that two runs compare; then the
   report of the build: over, picked, the measures, the options offered, the slot, the layout kept and its parts; then what the
   operation itself returns when it has something of its own, as the later starts tried). It holds what the generator writes, not what
   a page draws (tests/regression.py --ui does that). What a fingerprint holds has a version, FPV, written in every bench file (fpv).
   A file with no fpv was written before the version was stamped (15 Dec. 2026) and is told apart by what it holds: the wider
   fingerprint came together with the operation « delays », so such a file is version 2 when a scenario has that operation and
   version 1 otherwise (fpvOf). --compare refuses to compare the fingerprints of two different versions (it says so and exits with
   code 2) instead of calling every schedule different. Otherwise --compare lists every fingerprint that
   differs and exits with code 1 when --same is given and anything differs (fingerprints, hard-rule counts or a measure, or a scenario
   that only one run holds, unless --subset says one run is a part of the other, as --named-only is).
   The baseline (a run with no file to compare with could not fail, and a reference in a temporary folder is lost):
   tests/bench-baseline.json, committed, holds the hard-rule counts and the fingerprints of every scenario as they are
   known and accepted today (--update-baseline writes it from a whole run: all the named scenarios and the 300 random ones). It is
   to the bench what tests/golden.json is to tests/regression.py. Every run ends by judging itself against it and exits with code 1
   when a scenario throws, times out or raises a page error, or when a hard rule is broken more often than the baseline says (a new
   failure). It also says how many schedules differ from the baseline; with --same that fails too (a change of organisation must
   change none: tools/check.sh always asks for it). A change of behaviour made on purpose updates the baseline in the same commit,
   and the commit says which scenarios changed and why. The baseline holds no measure (end of the day, court changes...): to see
   how a change moved those, keep the bench-<label>.json of a run before the change and --compare it with a run after.
   Writes bench-<label>.json in the system's temporary folder, under sideout-bench (--out to change the folder). --compare prints
   per-scenario deltas.
   Team names are the app's fictional test names (genTest); the real layouts keep only their settings and team counts. */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');

/* ---------------------------------------------------------------- arguments */
const argv = process.argv.slice(2), has = k => argv.includes(k), arg = (k, d) => { const i = argv.indexOf(k); return i >= 0 && i + 1 < argv.length ? argv[i + 1] : d; };
const ROOT = '/home/user/v153';
/* What a fingerprint holds (B.fp), as a version: 1 = the matches only (teams, court, time, length, referee); 2 = also the format, the
   Swiss round, how the referee was found, the report of the build and what an operation returns. Raise it with every change to B.fp. */
const FPV = 2, BASELINE = path.join(ROOT, 'tests', 'bench-baseline.json');
const fpvOf = X => X.fpv || (X.scenarios.some(r => r.fp && 'delays' in r.fp) ? 2 : 1);   /* a file written before fpv was stamped */
const OPT = { n: +arg('--n', 300), seed: +arg('--seed', 1), only: arg('--only', ''), grid: has('--grid'), dump: has('--dump'), label: arg('--label', 'run'), workers: +arg('--workers', Math.max(1, Math.min(4, os.cpus().length))),
  out: arg('--out', path.join(os.tmpdir(), 'sideout-bench')), ops: !has('--no-ops'), validate: has('--validate'), table: has('--table'), namedOnly: has('--named-only'), timeout: +arg('--timeout', 180), slowMs: +arg('--slow', 60000) };

/* ---------------------------------------------------------------- small seeded random (scenario generator, Node side) */
function mulberry(a){ return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const hashS = (...xs) => { let h = 2166136261; for (const ch of xs.join('|')) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619) >>> 0; } return h; };
const hmS = m => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'), minS = s => +s.slice(0, 2) * 60 + +s.slice(3, 5);
const PRESETS = ['b3-25-15', 'b3-21-15', 'b5-25-15', 'f2-21', 'f2-25', 'f3-21-15', 'f1-25', 'f1-21'], NETS = ['2.43', '2.35', '2.24', '2.15', '2.10', '2.05', '2.00'];
const TYPE_OF = { indoor: '6x6', grass4: '4x4', beach2: '2x2' };

/* ---------------------------------------------------------------- named scenarios
   spec: { id, desc, ev: { preset, start, end, courts, days, slot, b3Min, minGames, minWay, netMode, poDay, rules, dayCfg: [per-day overrides] },
           cats: [{ gender, type, level, n, set: {fields written on the category}, plan: [rows], pools: [[team index, ...]], late: [[i, 'HH:MM', lateRefs]] }],
           fixture: 'tests/fixtures/x.json' } */
const C = (gender, type, n, set, extra) => Object.assign({ gender, type, level: 'Intermediate', n, set: set || {} }, extra || {});
const NAMED = [];
/* the client's 3 real tournaments (Volley Rive-Sud, Dec. 2026): settings and team counts only, teams are generated */
const VRS = [
  { id: 'vrs-test1', desc: 'real: 19 Men (plan 4+5+9 kept for 18 teams) + 5 Women + 19 Coed + 7 Women, 10 courts 08:30-21:00',
    ev: { start: '08:30', end: '21:00', courts: 10, slot: 45, minGames: 0, rules: { maxPlay: 2, maxBreak: 2, refCourts: 2, refPreferBreak: true } },
    cats: [
      { gender: 'Men', type: '2x2', level: 'A', n: 19, set: { fmt: 'f2-21', advAll: 12, consAll: 0, poMode: 'pool', minMode: 'pool', prefCourts: [0, 1, 2, 3], rfmt: { f: 'b3-25-15', qf: 'b3-25-15', sf: 'b3-25-15', cons: 'b3-25-15', early: 'b3-25-15' } },
        plan: [{ fmt: 'f3-21-15', seq: null, size: 4, cross: false, games: 0 }, { seq: null, size: 5, cross: false, games: 0 }, { fmt: 'b5-25-15', seq: null, size: 9, cross: false, games: 4 }],
        pools: [[0, 5, 6, 11], [1, 4, 7, 10, 12], [2, 3, 8, 9, 13, 14, 15, 16, 17]] },
      { gender: 'Women', type: '2x2', level: 'A', n: 5, set: { fmt: 'f2-25', advAll: 4, consAll: 0, rfmt: { f: 'b3-25-15', qf: 'b3-25-15', sf: 'b3-25-15', cons: 'b3-25-15', early: 'f1-25' } },
        plan: [{ seq: null, size: 5, cross: false, games: 0 }], pools: [[0, 1, 2, 3, 4]] },
      { gender: 'Coed', type: '2x2', level: 'C+', n: 19, set: { fmt: 'f2-25', advAll: 12, consAll: 0, rfmt: { f: 'b3-25-15', qf: 'b3-25-15', sf: 'b3-25-15', cons: 'b3-25-15', early: 'f1-25' } },
        plan: [{ seq: null, size: 5, cross: false, games: 0 }, { seq: null, size: 5, cross: false, games: 0 }, { seq: null, size: 9, cross: false, games: 4 }],
        pools: [[0, 5, 6, 11, 12], [1, 4, 7, 10, 13], [2, 3, 8, 9, 14, 15, 16, 17, 18]] },
      { gender: 'Women', type: '2x2', level: 'B', n: 7, set: { fmt: 'f2-25', advAll: 6, consAll: 0, rfmt: { f: 'b3-25-15', qf: 'b3-25-15', sf: 'b3-25-15', cons: 'b3-25-15', early: 'f1-25' } },
        plan: [{ seq: null, size: 7, cross: false, games: 4 }], pools: [[0, 1, 2, 3, 4, 5, 6]] }] },
  { id: 'vrs-testx', desc: 'real: 18 Men (cross 8 + 5 + 5, 4 games) + 10 Women + 13 Coed (6+7, 4 games), 10 courts 08:30-20:00, b3 60',
    ev: { start: '08:30', end: '20:00', courts: 10, slot: 45, b3Min: 60, minGames: 4, netMode: '', rules: { maxPlay: 2, maxBreak: 2, refCourts: 2, refPreferBreak: true } },
    cats: [
      { gender: 'Men', type: '2x2', level: 'A', n: 18, set: { fmt: 'f2-21', advAll: 12, consAll: 0, minMode: 'pool', prefCourts: [], rfmt: { f: 'b3-21-15', qf: 'b3-21-15', sf: 'b3-21-15', cons: 'b3-21-15', early: 'f1-25' } },
        plan: [{ seq: null, size: 8, cross: true, games: 0, swiss: false }, { seq: null, size: 5, cross: false, games: 4 }, { seq: null, size: 5, cross: false, games: 4 }],
        pools: [[0, 5, 6, 11, 12, 15, 16, 17], [1, 4, 7, 10, 13], [2, 3, 8, 9, 14]] },
      { gender: 'Women', type: '2x2', level: 'A', n: 10, set: { fmt: 'f2-21', advAll: 8, consAll: 0, rfmt: { f: 'b3-21-15', qf: 'b3-21-15', sf: 'b3-21-15', cons: 'b3-21-15', early: 'f1-25' } },
        plan: [{ size: 5, cross: false, games: 0 }, { size: 5, cross: false, games: 0 }], planAuto: true, pools: [[0, 3, 4, 7, 8], [1, 2, 5, 6, 9]] },
      { gender: 'Coed', type: '2x2', level: 'Intermediate', n: 13, set: { fmt: 'f2-21', advAll: 8, consAll: 0, rfmt: { f: 'b3-21-15', qf: 'b3-21-15', sf: 'b3-21-15', cons: 'b3-21-15', early: 'f1-25' } },
        plan: [{ size: 6, cross: false, games: 4 }, { size: 7, cross: false, games: 4 }], planAuto: true, pools: [[0, 3, 4, 7, 8, 11], [1, 2, 5, 6, 9, 10, 12]] }] },
  { id: 'vrs-facile1', desc: 'real: 12 Coed (4 + cross 8) + 20 Coed (4x5) + 9 Men, every team in a bracket (minWay po), refOther, 10 courts 09:00-20:00',
    ev: { start: '09:00', end: '20:00', courts: 10, slot: 45, b3Min: 60, minGames: 4, minWay: 'po', rules: { maxPlay: 2, maxBreak: 2, refOther: true, refCourts: 2, refPreferBreak: true } },
    cats: [
      { gender: 'Coed', type: '2x2', level: 'A', n: 12, set: { fmt: 'f2-21', advAll: 8, advPut: 8, advWant: 8, consWant: 0, consAll: 0, minMode: 'po', prefCourts: [], rfmt: { f: 'b3-21-15', qf: 'b3-21-15', sf: 'b3-21-15', cons: 'b3-21-15', early: 'f1-25' } },
        plan: [{ seq: null, size: 4, cross: false, games: 0 }, { seq: null, size: 8, cross: true, games: 0, swiss: false }], pools: [[0, 3, 4, 7], [1, 2, 5, 6, 8, 9, 10, 11]] },
      { gender: 'Coed', type: '2x2', level: 'B', n: 20, set: { fmt: 'f2-21', advAll: 12, advPut: 12, advWant: 12, consWant: 12, consAll: 0, minMode: 'po', prefCourts: [], rfmt: { f: 'b3-21-15', qf: 'b3-21-15', sf: 'b3-21-15', cons: 'b3-21-15', early: 'f1-25' } },
        plan: [{ seq: null, size: 5, cross: false, games: 0 }, { seq: null, size: 5, cross: false, games: 0 }, { seq: null, size: 5, cross: false, games: 0 }, { seq: null, size: 5, cross: false, games: 0 }],
        pools: [[0, 7, 8, 15, 16], [1, 6, 9, 14, 17], [2, 5, 10, 13, 18], [3, 4, 11, 12, 19]] },
      { gender: 'Men', type: '2x2', level: 'C+', n: 9, set: { fmt: 'f2-21', advAll: 6, advPut: 9, advWant: 8, consWant: 0, consAll: 0, minMode: 'po', prefCourts: [], rfmt: { f: 'b3-21-15', qf: 'b3-21-15', sf: 'b3-21-15', cons: 'b3-21-15', early: 'f1-25' } },
        plan: [{ size: 4, cross: false, games: 0 }, { size: 5, cross: false, games: 0 }], planAuto: true, pools: [[0, 3, 4, 7], [1, 2, 5, 6, 8]] }] }];
/* Chris's two tournaments of 18 Dec. 2026 (Messenger, screenshots): settings, team counts and bracket sizes read from his grids
   (12 men: 4 round-of-16 matches; 6: 2 quarterfinals), pools left to the plan. He made both by hand: categories start later on
   their own (the 7 Women B at 10:45 in the second), small brackets in waves on 2 courts. The measure to beat is when his day
   ends: about 19:00 for the first, 19:40 for the second (his Women B final starts about 18:40). */
const VRS_1218 = { start: '08:30', end: '21:00', courts: 10, slot: 45, b3Min: 60, minGames: 4, netMode: '', rules: { maxPlay: 2, maxBreak: 2, refCourts: 2, refPreferBreak: true } };
const VRS_FMT = { fmt: 'f2-21', consAll: 0, rfmt: { f: 'b3-21-15', qf: 'b3-21-15', sf: 'b3-21-15', cons: 'b3-21-15', early: 'f1-25' } };
const vrsCat = (gender, level, n, adv) => ({ gender, type: '2x2', level, n, set: Object.assign({ advAll: adv }, VRS_FMT) });
VRS.push(
  { id: 'vrs-1218a', desc: 'real (Chris, 18 Dec.): 13 Men + 8 Women A + 16 Coed + 10 Women B, 10 courts 08:30, b3 60; his day ends ~19:00', ev: VRS_1218,
    cats: [vrsCat('Men', 'A', 13, 8), vrsCat('Women', 'A', 8, 6), vrsCat('Coed', 'A', 16, 8), vrsCat('Women', 'B', 10, 6)] },
  { id: 'vrs-1218b', desc: 'real (Chris, 18 Dec.): 20 Men + 13 Coed + 11 Women A + 7 Women B, 10 courts 08:30, b3 60; his day ends ~19:40', ev: VRS_1218,
    cats: [vrsCat('Men', 'A', 20, 12), vrsCat('Coed', 'A', 13, 8), vrsCat('Women', 'A', 11, 6), vrsCat('Women', 'B', 7, 4)] });
NAMED.push(...VRS);
NAMED.push({ id: 'fx-big-10-courts', desc: 'regression fixture big-10-courts (4 categories, 10 courts)', fixture: 'tests/fixtures/big-10-courts.json' },
  { id: 'fx-sequences-45-min', desc: 'regression fixture sequences-45-min (Chris sequences, cross 8)', fixture: 'tests/fixtures/sequences-45-min.json' });
/* repro cases found by testing in December 2026: one line each */
const A = (id, desc, ev, cats) => NAMED.push({ id, desc, ev, cats });
const off = { minGames: 0 };
A('a-pool6-4g-4c', 'pool of 6 with 4 games (Chris order), 4 courts', { preset: 'beach2', courts: 4, minGames: 4 }, [C('Women', '2x2', 6)]);
A('a-pool6-4g-x2-6c', 'two pools of 6, 4 games, 6 courts', { preset: 'beach2', courts: 6, minGames: 4 }, [C('Coed', '2x2', 12)]);
A('a-pool6-4g-6x6-3c', 'pool of 6 6x6, 4 games, 3 courts', { courts: 3, minGames: 4 }, [C('Coed', '6x6', 6)]);
for (const c of [4, 6, 8]) A('a-14t-' + c + 'c', '14 teams 2x2 default promise on ' + c + ' courts', { preset: 'beach2', courts: c }, [C('Coed', '2x2', 14)]);
A('a-20t-5c', '20 teams default promise on 5 courts', { preset: 'beach2', courts: 5 }, [C('Coed', '2x2', 20)]);
A('a-7+7-6c', 'two categories of 7 on 6 courts', { preset: 'beach2', courts: 6 }, [C('Coed', '2x2', 7), C('Men', '2x2', 7)]);
A('a-men-coed-nets-6x6', 'Men 12 adv 8 + Coed 12 adv 4, 6 courts, nets 2.43 / 2.35', Object.assign({ courts: 6, end: '20:00' }, off), [C('Men', '6x6', 12, { advAll: 8 }), C('Coed', '6x6', 12, { advAll: 4 })]);
A('a-men-coed-nets-few', 'same with netMode few', Object.assign({ courts: 6, end: '20:00', netMode: 'few' }, off), [C('Men', '6x6', 12, { advAll: 8 }), C('Coed', '6x6', 12, { advAll: 4 })]);
A('a-men-coed-nets-never', 'same with netMode never', Object.assign({ courts: 6, end: '20:00', netMode: 'never' }, off), [C('Men', '6x6', 12, { advAll: 8 }), C('Coed', '6x6', 12, { advAll: 4 })]);
A('a-men8-coed12-6x6', 'Men 8 adv 8 + Coed 12 adv 4, 6 courts indoor', Object.assign({ courts: 6, end: '20:00' }, off), [C('Men', '6x6', 8, { advAll: 8 }), C('Coed', '6x6', 12, { advAll: 4 })]);
A('a-men-women-2x2-nets', 'Men 12 adv 8 + Women 12 adv 4 beach, 6 courts', Object.assign({ preset: 'beach2', courts: 6, end: '20:00' }, off), [C('Men', '2x2', 12, { advAll: 8 }), C('Women', '2x2', 12, { advAll: 4 })]);
A('a-men6-women20', 'Men 6 (1 pool) + Women 20, 6 courts, adv 4/8', Object.assign({ preset: 'beach2', courts: 6, end: '20:00' }, off), [C('Men', '2x2', 6, { advAll: 4 }), C('Women', '2x2', 20, { advAll: 8 })]);
A('a-cons-shorter', 'adv 8 + consolation 8 in 1 set (shorter than main), third place, 4 courts', Object.assign({ preset: 'beach2', courts: 4 }, off), [C('Coed', '2x2', 16, { advAll: 8, consAll: 8, third: true, rfmt: { cons: 'f1-21' } })]);
A('a-cons-8-8-third', 'adv 8 + cons 8 + third, 4 courts', Object.assign({ preset: 'beach2', courts: 4 }, off), [C('Coed', '2x2', 16, { advAll: 8, consAll: 8, third: true })]);
A('a-2x16-cons-8c', 'two categories 16, adv 8 + cons 8 + third, 8 courts', Object.assign({ preset: 'beach2', courts: 8, end: '20:00' }, off), [C('Men', '2x2', 16, { advAll: 8, consAll: 8, third: true }), C('Women', '2x2', 16, { advAll: 8, consAll: 8, third: true })]);
A('a-all-bracket-4c', 'all 16 teams in the bracket on 4 courts', Object.assign({ preset: 'beach2', courts: 4 }, off), [C('Coed', '2x2', 16, { advAll: 16 })]);
A('a-all-bracket-po-15', 'promise kept by playoffs (every team in a bracket), 15 teams, 6 courts', { preset: 'beach2', courts: 6, minGames: 4, minWay: 'po' }, [C('Coed', '2x2', 15, { minMode: 'po' })]);
A('a-adv12-byes-6c', '12 teams adv 12 (byes) 4x4, 6 courts', Object.assign({ preset: 'grass4', courts: 6 }, off), [C('Coed', '4x4', 12, { advAll: 12 })]);
A('a-adv24-12c', '24 teams adv 24 (R32 with byes), 12 courts', Object.assign({ courts: 12, end: '22:00' }, off), [C('Coed', '6x6', 24, { advAll: 24 })]);
A('a-overall-10', 'overall ranking adv 6, 6 courts', Object.assign({ courts: 6 }, off), [C('Coed', '6x6', 10, { poMode: 'overall', advAll: 6 })]);
A('a-single-set-rounds', 'playoff rounds single set everywhere', Object.assign({ courts: 6 }, off), [C('Coed', '6x6', 12, { advAll: 8, rfmt: { early: 'f1-25', qf: 'f1-25', sf: 'f1-25', f: 'f1-25', cons: 'f1-25' } })]);
A('a-20+5-6c', '20 + 5 teams 2x2, 6 courts', { preset: 'beach2', courts: 6 }, [C('Coed', '2x2', 20), C('Women', '2x2', 5)]);
A('a-20+5-refother', '20 + 5 teams, referees from another pool', { preset: 'beach2', courts: 6, rules: { refOther: true } }, [C('Coed', '2x2', 20), C('Women', '2x2', 5)]);
A('a-20+5-pref', '20 + 5, Women pref courts 5-6, Coed 1-4', { preset: 'beach2', courts: 6 }, [C('Coed', '2x2', 20, { prefCourts: [0, 1, 2, 3] }), C('Women', '2x2', 5, { prefCourts: [4, 5] })]);
A('a-5cats-8c', '5 categories 16/6/10/5/8 mixed types, 8 courts 09-21', { preset: 'beach2', courts: 8, end: '21:00' }, [C('Men', '2x2', 16), C('Women', '2x2', 6), C('Coed', '4x4', 10), C('Men', '6x6', 5, { mlen: 60 }), C('Women', '6x6', 8, { mlen: 60 })]);
A('a-5cats-8c-few', 'same, netMode few', { preset: 'beach2', courts: 8, end: '21:00', netMode: 'few' }, [C('Men', '2x2', 16), C('Women', '2x2', 6), C('Coed', '4x4', 10), C('Men', '6x6', 5, { mlen: 60 }), C('Women', '6x6', 8, { mlen: 60 })]);
A('a-late-cat-12h', '16 + 8 teams, the 8 start at 12:00, 6 courts 09-21', { courts: 6, end: '21:00' }, [C('Coed', '6x6', 16), C('Women', '6x6', 8, { startAt: '12:00' })]);
A('a-3cats-late', '3 categories 8/12/16 adv 4/8/8, Women start 12:00, 8 courts', Object.assign({ courts: 8, end: '22:00' }, off), [C('Women', '6x6', 8, { advAll: 4, startAt: '12:00' }), C('Men', '6x6', 12, { advAll: 8 }), C('Coed', '6x6', 16, { advAll: 8 })]);
A('a-lunch', 'lunch pause 12:00-13:00, 12 teams 6 courts', { preset: 'beach2', courts: 6, dayCfg: [{ pauses: [{ start: '12:00', end: '13:00' }] }] }, [C('Coed', '2x2', 12)]);
A('a-pause-1215', 'pause 12:15-12:45 (off the grid)', { preset: 'beach2', courts: 6, dayCfg: [{ pauses: [{ start: '12:15', end: '12:45' }] }] }, [C('Coed', '2x2', 12)]);
A('a-pause-playoffs', 'pause 14:00-14:30 during the playoffs', Object.assign({ preset: 'beach2', courts: 6, dayCfg: [{ pauses: [{ start: '14:00', end: '14:30' }] }] }, off), [C('Coed', '2x2', 16, { advAll: 8 })]);
A('a-courts-open-12', 'courts 4-6 open at 12:00, 16 + 12 teams', { preset: 'beach2', courts: 6, dayCfg: [{ byCourt: [0, 1, 2, 3, 4, 5].map(i => i < 3 ? { start: '09:00', end: '18:00' } : { start: '12:00', end: '18:00' }) }] }, [C('Coed', '2x2', 16), C('Men', '2x2', 12)]);
A('a-courts-close-14', 'courts 4-6 close at 14:00, 16 + 12 teams', { preset: 'beach2', courts: 6, dayCfg: [{ byCourt: [0, 1, 2, 3, 4, 5].map(i => i < 3 ? { start: '09:00', end: '18:00' } : { start: '09:00', end: '14:00' }) }] }, [C('Coed', '2x2', 16), C('Men', '2x2', 12)]);
A('a-courts-close-1530-po', 'courts 1-3 close 15:30 during playoffs', Object.assign({ courts: 6, dayCfg: [{ byCourt: [0, 1, 2, 3, 4, 5].map(i => i < 3 ? { start: '09:00', end: '15:30' } : { start: '09:00', end: '18:00' }) }] }, off), [C('Coed', '6x6', 12, { advAll: 8 })]);
A('a-2days-poday1', '2 days, playoffs on day 2, 16 + 12', { preset: 'beach2', courts: 6, days: 2 }, [C('Coed', '2x2', 16), C('Men', '2x2', 12)]);
A('a-2days-poday0', '2 days, playoffs right after pools', { preset: 'beach2', courts: 6, days: 2, poDay: 0 }, [C('Coed', '2x2', 16), C('Men', '2x2', 12)]);
A('a-2days-day2-3c', '2 days, day 2 has 3 courts', { preset: 'beach2', courts: 6, days: 2, dayCfg: [{}, { courts: 3 }] }, [C('Coed', '2x2', 16), C('Men', '2x2', 12)]);
A('a-2days-spill', '2 days 16 + 16 adv 16, poDay 0, may spill to day 2', Object.assign({ preset: 'beach2', courts: 6, days: 2, poDay: 0 }, off), [C('Men', '2x2', 16, { advAll: 16 }), C('Women', '2x2', 16, { advAll: 16 })]);
A('a-overflow-24-4c', 'does not fit: 24 teams on 4 courts in one day', { preset: 'beach2', courts: 4 }, [C('Coed', '2x2', 24)]);
A('a-perpool-b3', '3 pools of 4, pool C in 3 sets, 6 courts slot 45', Object.assign({ preset: 'beach2', courts: 6, slot: 45 }, off), [C('Coed', '2x2', 12, {}, { plan: [{ size: 4 }, { size: 4 }, { size: 4, fmt: 'b3-21-15' }] })]);
A('a-perpool-len60', 'pools of 5, one pool at 60 min on a 45 grid, 4 courts', Object.assign({ preset: 'beach2', courts: 4, slot: 45 }, off), [C('Coed', '2x2', 15, {}, { plan: [{ size: 5, len: 60 }, { size: 5 }, { size: 5 }] })]);
A('a-short-cat-30-on-60', 'category at 30 min on a 60 grid + a 60 min category', Object.assign({ courts: 6, slot: 60 }, off), [C('Coed', '2x2', 12, { mlen: 30 }, { plan: [{ size: 4 }, { size: 4 }, { size: 4 }] }), C('Men', '6x6', 12, {}, { plan: [{ size: 4 }, { size: 4 }, { size: 4 }] })]);
A('a-pool-startat', 'pool C starts at 11:00', Object.assign({ preset: 'beach2', courts: 6 }, off), [C('Coed', '2x2', 12, {}, { plan: [{ size: 4 }, { size: 4 }, { size: 4, startAt: '11:00' }] })]);
A('a-startat-0920', 'a category asked for 09:20 on a 45 min grid (starts at 09:20, not 09:45)', { preset: 'beach2', courts: 2, slot: 45, minGames: 3 }, [C('Coed', '2x2', 4), C('Men', '2x2', 4, { startAt: '09:20' })]);
A('a-nets-never-5+5-3c', 'Men 5 + Women 5 on 3 courts, nets never change (the tools keep each height on its courts)', { preset: 'beach2', courts: 3, slot: 45, minGames: 3, netMode: 'never' }, [C('Men', '2x2', 5), C('Women', '2x2', 5)]);
A('a-pool6-4g-12t-default', 'the default tournament: 12 teams 6x6 in two pools of 6, 4 matches each, 4 courts, 9:00-18:00', { courts: 4, start: '09:00', end: '18:00', slot: 60, minGames: 4 }, [C('Coed', '6x6', 12, { advAll: 8 })]);
A('a-swiss', 'Swiss pool of 8 (4 rounds) + pool of 6', Object.assign({ preset: 'beach2', courts: 6 }, off), [C('Coed', '2x2', 14, {}, { plan: [{ size: 8, swiss: true, rounds: 4 }, { size: 6 }] })]);
A('a-seq-custom', 'custom sequence for a pool of 4', Object.assign({ preset: 'beach2', courts: 4 }, off), [C('Coed', '2x2', 8, {}, { plan: [{ size: 4, seq: [[1, 2], [3, 4], [1, 3], [2, 4], [1, 4], [2, 3]] }, { size: 4 }] })]);
A('a-15t-refs-1', '15 teams 6 courts, one referee court per team', { preset: 'beach2', courts: 6, rules: { refCourts: 1 } }, [C('Men', '2x2', 15)]);
A('a-15t-refs-3', '15 teams 6 courts, 3 referee courts per team', { preset: 'beach2', courts: 6, rules: { refCourts: 3 } }, [C('Men', '2x2', 15)]);
A('a-15t-maxplay3', '15 teams 6 courts, max 3 in a row', { preset: 'beach2', courts: 6, rules: { maxPlay: 3 } }, [C('Men', '2x2', 15)]);
/* 18.153 (Rayan, 26 Dec. 2026: « Autoriser 3 matchs de suite… ça ne devrait JAMAIS ARRIVER »): the box checked on a day too full
   (8 teams, 3 courts, closing at 18:00: a third match in a row is the last resort that ends the day on time) and on a day that
   fits (the same tournament closing at 20:00: not one third match in a row) */
const REST8 = { courts: 3, slot: 60, b3Min: 60, minGames: 0, rules: { maxPlay: 3 } };
const REST8_B3 = { early: 'b3-21-15', qf: 'b3-21-15', sf: 'b3-21-15', f: 'b3-21-15', cons: 'b3-21-15' };
const REST8_CAT = [C('Men', '6x6', 8, { advAll: 8, rfmt: REST8_B3 }, { pools: [[0, 1, 2, 3], [4, 5, 6, 7]] })];
A('a-allow3-full', 'box « Allow 3 matches in a row » checked, a day too full: 8 teams, 3 courts, 09:00-18:00', Object.assign({ end: '18:00' }, REST8), REST8_CAT);
A('a-allow3-fits', 'box « Allow 3 matches in a row » checked, a day that fits: 8 teams, 3 courts, 09:00-20:00', Object.assign({ end: '20:00' }, REST8), REST8_CAT);
A('a-maxplay1', '12 teams, max 1 in a row', { preset: 'beach2', courts: 6, rules: { maxPlay: 1 } }, [C('Coed', '2x2', 12)]);
A('a-single5', 'single category of 5 on 4 courts', { preset: 'beach2', courts: 4 }, [C('Women', '2x2', 5)]);
A('a-single5-refpair', 'single category of 5, refPair', { preset: 'beach2', courts: 4, rules: { refPair: true } }, [C('Women', '2x2', 5)]);
A('a-5+5-4c', '5 + 5 teams 6x6, 4 courts', { courts: 4 }, [C('Men', '6x6', 5), C('Women', '6x6', 5)]);
A('a-same-cat-split', 'two Men 6x6 categories, pref 1-3 / 4-6, B starts 11:00', Object.assign({ courts: 6, end: '21:00' }, off), [C('Men', '6x6', 12, { advAll: 8, prefCourts: [0, 1, 2] }), C('Men', '6x6', 12, { advAll: 4, prefCourts: [3, 4, 5], startAt: '11:00' })]);
A('a-late-team', 'a team not before 11:00 (no refs either), 12 teams', { preset: 'beach2', courts: 6 }, [C('Coed', '2x2', 12, {}, { late: [[0, '11:00', true], [5, '10:30', false]] })]);
A('a-plan-mismatch', 'plan for 18 teams kept with 19 (planOf must ignore its rows)', Object.assign({ preset: 'beach2', courts: 8 }, off), [C('Men', '2x2', 19, { advAll: 12 }, { plan: [{ size: 4, fmt: 'f3-21-15' }, { size: 5 }, { size: 9, games: 4, fmt: 'b5-25-15' }] })]);
A('a-tight-20-5c', '20 teams adv 12 third, 5 courts, closes 18:00 (tight)', Object.assign({ courts: 5 }, off), [C('Coed', '6x6', 20, { advAll: 12, third: true })]);
A('a-big-3days', '3 days, 3 categories of 24, 8/6/8 courts', { courts: 8, days: 3, poDay: 2, dayCfg: [{}, { courts: 6 }, {}] }, [C('Men', '6x6', 24), C('Women', '6x6', 24), C('Coed', '6x6', 24)]);
A('a-2courts', '8 teams on 2 courts', { preset: 'beach2', courts: 2 }, [C('Coed', '2x2', 8)]);
A('a-16courts', '4 categories of 16 on 16 courts', { preset: 'beach2', courts: 16, end: '20:00' }, [C('Men', '2x2', 16), C('Women', '2x2', 16), C('Coed', '2x2', 16), C('Open', '4x4', 16)]);
A('a-adv0', 'no playoffs (advAll 0)', Object.assign({ preset: 'beach2', courts: 4 }, off), [C('Coed', '2x2', 10, { advAll: 0 })]);
A('a-40-teams', '40 teams in one category, 10 courts', { preset: 'beach2', courts: 10, end: '21:00' }, [C('Coed', '2x2', 40)]);
A('a-nets-borrow-min2', 'Men 12 adv 8 + Coed 12 adv 4, 6x6, 6 courts until 20:00, 2 matches promised (a free court of the other net height in the playoffs)', { courts: 6, end: '20:00', minGames: 2 }, [C('Men', '6x6', 12, { advAll: 8 }), C('Coed', '6x6', 12, { advAll: 4 })]);
A('a-nets-off-12+12', 'Men 12 + Women 12 2x2 on 6 courts, every setting default (net changes not limited)', { preset: 'beach2', courts: 6 }, [C('Men', '2x2', 12), C('Women', '2x2', 12)]);
A('a-20+5-min2', '20 Coed + 5 Women 2x2 on 6 courts, 2 matches promised (a category that is one pool of 5)', { preset: 'beach2', courts: 6, minGames: 2 }, [C('Coed', '2x2', 20), C('Women', '2x2', 5)]);
A('a-15t-refs-2', '15 teams 6 courts, 2 referee courts per team (the default, beside a-15t-refs-1 and -3)', { preset: 'beach2', courts: 6, rules: { refCourts: 2 } }, [C('Men', '2x2', 15)]);
A('a-refpair-20t', '20 Coed 4x4 on 6 courts, each referee team takes 2 courts (duties must stay even)', { preset: 'grass4', courts: 6, rules: { refPair: true } }, [C('Coed', '4x4', 20)]);
A('a-refbreak-on-12t', '12 teams on 4 courts, teams with 2 breaks in a row referee first (the default)', { preset: 'beach2', courts: 4, rules: { refPreferBreak: true } }, [C('Coed', '2x2', 12)]);
A('a-refbreak-off-12t', 'the same with that option off', { preset: 'beach2', courts: 4, rules: { refPreferBreak: false } }, [C('Coed', '2x2', 12)]);
A('a-7+14-onepool', 'a category that is one pool of 7 beside a category of 14, 5 courts (the pool of 7 never plays more matches at once than its free teams can referee)', { preset: 'beach2', courts: 5 }, [C('Coed', '2x2', 7), C('Men', '2x2', 14)]);
A('a-7t-refs-3', 'one pool of 7 on 3 courts, 3 referee courts per team (the free team covers three courts side by side)', { preset: 'beach2', courts: 3, rules: { refCourts: 3 } }, [C('Men', '2x2', 7)]);
A('a-pref-borrow-12+4', 'Men 12 adv 8 on courts 1-2, Women 4 adv 2 on courts 3-4 (the quarter-finals borrow the courts the women no longer need)', { preset: 'beach2', courts: 4, minGames: 3 }, [C('Men', '2x2', 12, { advAll: 8, prefCourts: [0, 1] }), C('Women', '2x2', 4, { advAll: 2, prefCourts: [2, 3] })]);
A('a-longpool-close-12', '10 teams, a pool at 60 min among pools at 45, 3 courts of which 2 close at 12:00 (the category is not placed again on its own when that breaks a hard rule)', Object.assign({ preset: 'beach2', courts: 3, slot: 45, dayCfg: [{ byCourt: [0, 1, 2].map(i => i < 1 ? { start: '09:00', end: '18:00' } : { start: '09:00', end: '12:00' }) }] }, off), [C('Coed', '2x2', 10, {}, { plan: [{ size: 5, len: 60 }, { size: 5 }] })]);
/* hours and durations after the grid: longer matches given their real times keep each court's hours and go to the next day rather than the evening */
A('a-longcat-close-13', 'Coed 2x2 10 teams at 60 min on a 45 grid, courts 3-4 close at 13:00 (a match must not run on a closed court)', { preset: 'beach2', courts: 4, end: '20:00', dayCfg: [{ byCourt: [0, 1, 2, 3].map(i => i < 2 ? { start: '09:00', end: '20:00' } : { start: '09:00', end: '13:00' }) }] }, [C('Coed', '2x2', 10, { mlen: 60 })]);
A('a-2days-longcat', '2 days, Men 12 + Women 12 2x2, Women at 60 min on a 45 grid (what does not fit in day 1 goes to day 2, not the evening)', { preset: 'beach2', courts: 4, days: 2 }, [C('Men', '2x2', 12), C('Women', '2x2', 12, { mlen: 60 })]);
A('a-3cats-33t-6c', '16 Coed + 10 Men + 7 Women 2x2 on 6 courts, defaults (the day ends as early as possible)', { preset: 'beach2', courts: 6 }, [C('Coed', '2x2', 16), C('Men', '2x2', 10), C('Women', '2x2', 7)]);
A('a-cons-aligned-4x4', 'Coed 10 adv 6 + Open 14 adv 10 and consolation 4, 4x4 on 4 courts until 21:00, 2 matches promised (the consolation is counted back from the final: its final beside the main final, not before the main semi-finals)', { preset: 'grass4', courts: 4, end: '21:00', minGames: 2 }, [C('Coed', '4x4', 10, { advAll: 6 }), C('Open', '4x4', 14, { advAll: 10, consAll: 4 })]);
A('a-cons-main-first-6c', '12 teams 6x6 on 6 courts, 8 to the main bracket and 4 to the consolation (the 4 quarter-finals start together, the final ends by closing time)', Object.assign({ courts: 6 }, off), [C('Coed', '6x6', 12, { advAll: 8, consAll: 4 })]);
A('a-po-way-12+12-4c', 'Coed 12 + Men 12 6x6 on 4 courts until 21:00, the promise kept by the playoffs (every team in a bracket: a main bracket and a consolation each)', { courts: 4, end: '21:00', minWay: 'po' }, [C('Coed', '6x6', 12, { minMode: 'po' }), C('Men', '6x6', 12, { minMode: 'po' })]);
/* The first-time organizer (Rayan, 15 Dec. 2026: « someone who never organized a tournament enters only what he has (teams, courts,
   hours) and the algorithm makes the choices for him »): only the type of play, the teams and the courts are given, one day 09:00-18:00,
   every setting is the one a new tournament gets. The defaults must give a good schedule without touching anything. */
const N = (preset, courts, ...cats) => A('n-' + cats.map(c => c[1]).join('+') + 't-' + courts + 'c-' + TYPE_OF[preset], 'first-time organizer: ' + cats.map(c => c[1] + ' ' + c[0]).join(' + ') + ' ' + TYPE_OF[preset] + ' on ' + courts + ' courts, 09:00-18:00, defaults', { preset, courts }, cats.map(c => C(c[0], TYPE_OF[preset], c[1])));
N('beach2', 2, ['Women', 6]); N('grass4', 4, ['Coed', 8]); N('indoor', 6, ['Coed', 10]); N('beach2', 3, ['Coed', 12]); N('indoor', 4, ['Coed', 12]); N('grass4', 4, ['Coed', 16]); N('beach2', 6, ['Men', 16]);
N('beach2', 4, ['Men', 8], ['Women', 8]); N('grass4', 3, ['Women', 6], ['Coed', 12]); N('indoor', 6, ['Men', 10], ['Women', 14]); N('beach2', 6, ['Men', 16], ['Women', 16]);
N('beach2', 4, ['Men', 6], ['Women', 8], ['Coed', 10]); N('grass4', 6, ['Men', 8], ['Women', 8], ['Coed', 8]); N('beach2', 6, ['Men', 12], ['Women', 12], ['Coed', 12]); N('indoor', 5, ['Coed', 16], ['Men', 10], ['Women', 6]);
/* critic additions (18.92 completeness review): settings at the ends of their ranges, pools moved by hand, tiny categories */
A('e-tiny-cats', 'categories of 2 and 3 teams beside one of 12, plus a category of 1 team (not scheduled)', { preset: 'beach2', courts: 4 }, [C('Men', '2x2', 2), C('Women', '2x2', 3), C('Coed', '2x2', 12), C('Open', '2x2', 1)]);
A('e-7days', '7 days, playoffs on day 7, day 4 has 2 courts, 3 categories', { courts: 6, days: 7, poDay: 6, dayCfg: [{}, {}, {}, { courts: 2 }] }, [C('Men', '6x6', 16), C('Women', '6x6', 16), C('Coed', '6x6', 12)]);
A('e-20courts', '20 courts, 5 categories of 16', { preset: 'beach2', courts: 20, end: '20:00' }, [C('Men', '2x2', 16), C('Women', '2x2', 16), C('Coed', '2x2', 16), C('Open', '2x2', 16), C('Coed', '4x4', 16)]);
A('e-slot10', '10-minute slot, 12 teams on 3 courts', { preset: 'beach2', courts: 3, slot: 10 }, [C('Coed', '2x2', 12)]);
A('e-slot120', '120-minute slot, 2 days, 12 + 8 teams on 4 courts', { courts: 4, slot: 120, days: 2 }, [C('Coed', '6x6', 12), C('Men', '6x6', 8)]);
A('e-manual-pools', 'pools moved by hand (d.manual): 1 / 5 / 8 and 2 / 6', Object.assign({ preset: 'beach2', courts: 6 }, off), [C('Coed', '2x2', 14, {}, { manual: true, pools: [[0], [1, 2, 3, 4, 5], [6, 7, 8, 9, 10, 11, 12, 13]] }), C('Men', '2x2', 8, {}, { manual: true, pools: [[0, 1], [2, 3, 4, 5, 6, 7]] })]);
A('e-maxplay4', 'max 4 matches in a row, 15 teams, 4 courts', { preset: 'beach2', courts: 4, rules: { maxPlay: 4 } }, [C('Men', '2x2', 15)]);
A('e-min6', 'promise of 6 matches, 12 + 10 teams, 8 courts 08:00-22:00', { preset: 'beach2', courts: 8, start: '08:00', end: '22:00', minGames: 6 }, [C('Coed', '2x2', 12), C('Women', '2x2', 10)]);
A('e-refpair-rc1', 'refPair with 1 court per referee team (what the referee-coverage trial sets, organizer.js refMissing)', { preset: 'beach2', courts: 6, rules: { refPair: true, refCourts: 1 } }, [C('Coed', '2x2', 16)]);
A('e-pauses', 'pause at opening, lunch; 2 days, day-2 pauses during playoffs', { preset: 'beach2', courts: 6, days: 2, poDay: 1, dayCfg: [{ pauses: [{ start: '09:00', end: '09:30' }, { start: '12:00', end: '12:45' }] }, { pauses: [{ start: '10:30', end: '11:00' }, { start: '13:00', end: '13:20' }] }] }, [C('Coed', '2x2', 16), C('Men', '2x2', 12)]);
A('e-swiss-odd', 'Swiss pool of 7 (a bye each round) + pool of 5, referees from other pools', Object.assign({ preset: 'beach2', courts: 4, rules: { refOther: true } }, off), [C('Coed', '2x2', 12, {}, { plan: [{ size: 7, swiss: true, rounds: 4 }, { size: 5 }] })]);
A('e-day2-late-courts', '2 days, on day 2 courts 4-6 open at 12:00, playoffs on day 2', { preset: 'beach2', courts: 6, days: 2, poDay: 1, dayCfg: [{}, { byCourt: [0, 1, 2, 3, 4, 5].map(i => i < 3 ? { start: '09:00', end: '18:00' } : { start: '12:00', end: '18:00' }) }] }, [C('Coed', '2x2', 16), C('Men', '2x2', 12)]);
A('e-refother-3c', 'refOther, 2 categories 8 + 6 on 3 courts (referees from another category)', { preset: 'beach2', courts: 3, rules: { refOther: true } }, [C('Coed', '2x2', 8), C('Men', '2x2', 6)]);
A('e-long-matches', 'pool matches of 90 min on a 30 grid, semis and final of 120 min, 10 teams 4 courts 08:00-23:00', Object.assign({ courts: 4, start: '08:00', end: '23:00', slot: 30 }, off), [C('Coed', '6x6', 10, { mlen: 90, advAll: 4, rdur: { sf: 120, f: 120 } })]);

/* ---------------------------------------------------------------- random scenarios (deterministic from --seed and the index) */
function genRandom(seed, i){
  const R = mulberry(hashS('sideout-stress', seed, i)), rnd = (a, b) => a + Math.floor(R() * (b - a + 1)), pick = l => l[Math.floor(R() * l.length)], p = x => R() < x;
  const wpick = (l, w) => { const s = w.reduce((a, x) => a + x, 0); let r = R() * s; for (let k = 0; k < l.length; k++){ r -= w[k]; if (r < 0) return l[k]; } return l[l.length - 1]; };
  const preset = pick(['indoor', 'grass4', 'beach2']), base = TYPE_OF[preset], nCats = wpick([1, 2, 3, 4, 5], [35, 30, 20, 10, 5]);
  const days = wpick([1, 2, 3], [75, 20, 5]), budget = days === 1 ? 90 : 130;
  const ns = []; for (let k = 0; k < nCats; k++) ns.push(wpick([[4, 7], [8, 14], [15, 24], [25, 40]], [20, 42, 30, 8]));
  let teams = ns.map(([a, b]) => rnd(a, b)); while (teams.reduce((a, x) => a + x, 0) > budget) teams = teams.map(n => Math.max(4, Math.round(n * 0.85)));
  const tot = teams.reduce((a, x) => a + x, 0), courts = p(0.1) ? pick([2, 3, 16]) : Math.max(2, Math.min(16, Math.round(tot / (2.5 + R() * 2.5))));
  const startM = pick([480, 510, 540, 570, 600]), endM = Math.min(23 * 60 + 30, startM + 60 * rnd(7, 13));
  const ev = { preset, courts, days, start: hmS(startM), end: hmS(endM), rules: {}, dayCfg: [] }, feat = [];
  if (p(0.25)){ ev.slot = pick([20, 25, 30, 40, 50, 60, 75]); feat.push('slot' + ev.slot); }
  if (p(0.2)){ ev.b3Min = pick([40, 45, 50, 60, 75]); feat.push('b3Min' + ev.b3Min); }
  ev.minGames = wpick([0, 2, 3, 4, 5], [15, 10, 15, 50, 10]); ev.minWay = wpick(['', 'pool', 'po'], [60, 20, 20]); if (ev.minGames !== 4) feat.push('min' + ev.minGames); if (ev.minWay) feat.push('way-' + ev.minWay);
  ev.netMode = wpick(['', 'few', 'never'], [60, 20, 20]); if (ev.netMode) feat.push('net-' + ev.netMode);
  ev.rules.maxPlay = wpick([1, 2, 3], [10, 70, 20]); ev.rules.maxBreak = rnd(1, 4); ev.rules.refCourts = wpick([1, 2, 3], [25, 60, 15]);
  if (p(0.2)) ev.rules.refOther = true; if (p(0.1)){ ev.rules.refPair = true; ev.rules.refCourts = Math.max(2, ev.rules.refCourts); }
  /* 18.132: a new tournament takes « each team takes 2 courts » (neBuild); a third of the scenarios keep the other choice, which an
     organizer can still pick (not drawn from R: the rest of each scenario stays as it was) */
  if (!ev.rules.refPair && hashS('refPair-off', seed, i) % 3 === 0) ev.rules.refPair = false;
  feat.push('mp' + ev.rules.maxPlay, 'rc' + ev.rules.refCourts); if (ev.rules.refOther) feat.push('refOther'); if (ev.rules.refPair) feat.push('refPair'); if (ev.rules.refPair === false) feat.push('noPair');
  if (days > 1){ ev.poDay = wpick(Array.from({ length: days }, (_, k) => k), Array.from({ length: days }, (_, k) => k === 0 ? 3 : k === 1 ? 5 : 2)); feat.push('poDay' + ev.poDay); }
  for (let d = 0; d < days; d++){ const o = {}, nC = d && p(0.4) ? Math.max(1, Math.min(16, courts + rnd(-3, 2))) : courts; if (nC !== courts) o.courts = nC;
    let s = startM, e = endM; if (d && p(0.3)){ s = pick([480, 540, 600]); e = Math.min(23 * 60 + 30, s + 60 * rnd(6, 12)); o.start = hmS(s); o.end = hmS(e); }
    if (p(0.2)){ const l = pick([[720, 750], [720, 780], [705, 735], [690, 720]]).filter(x => x > s && x < e); if (l.length === 2){ o.pauses = [{ start: hmS(l[0]), end: hmS(l[1]), label: 'Lunch' }]; if (p(0.25) && e > 960) o.pauses.push({ start: '15:00', end: '15:15' }); feat.push('pause'); } }
    if (p(0.15)){ const n = nC; o.byCourt = Array.from({ length: n }, (_, k) => { let ws = s, we = e; if (p(0.35)) ws = Math.min(e - 120, s + 60 * rnd(1, 3)); else if (p(0.35)) we = Math.max(s + 120, e - 60 * rnd(1, 4)); return { start: hmS(ws), end: hmS(we) }; }); feat.push('byCourt'); }
    ev.dayCfg.push(o); }
  if (ev.dayCfg.some(o => o.courts)) feat.push('dayCourts');
  const cats = teams.map((n, k) => { const type = p(0.85) ? base : pick(['6x6', '4x4', '2x2']), c = C(pick(['Coed', 'Men', 'Women', 'Open']), type, n), s = c.set; c.level = pick(['A', 'B', 'C', 'Intermediate', 'Open']);
    if (p(0.2)){ s.mlen = pick([20, 25, 30, 35, 40, 45, 50, 60]); feat.push('mlen'); }
    if (p(0.25)) s.fmt = pick(PRESETS);
    if (p(0.3)){ s.rfmt = {}; for (const kk of ['early', 'qf', 'sf', 'f', 'cons']) if (p(0.5)) s.rfmt[kk] = pick(PRESETS); feat.push('rfmt'); }
    if (p(0.15)){ s.rdur = {}; s.rdur[pick(['early', 'qf', 'sf', 'f', 'cons'])] = pick([20, 30, 40, 45, 60, 75, 90]); feat.push('rdur'); }
    s.advAll = wpick([0, 'small', 'std', 'all', 'any'], [3, 15, 45, 15, 22]);
    s.advAll = s.advAll === 0 ? 0 : s.advAll === 'small' ? Math.min(n, rnd(2, 4)) : s.advAll === 'std' ? Math.min(n, pick([4, 6, 8, 12, 16])) : s.advAll === 'all' ? n : rnd(2, n);
    const rest = n - s.advAll; if (rest >= 2 && p(0.25)){ s.consAll = rnd(2, rest); feat.push('cons'); }
    if (p(0.25)){ s.third = true; feat.push('third'); }
    if (p(0.12)){ s.poMode = 'overall'; feat.push('overall'); }
    if (p(0.15)){ const w = rnd(1, Math.max(1, Math.ceil(courts / 2))), a = rnd(0, Math.max(0, courts - w)); s.prefCourts = Array.from({ length: w }, (_, j) => a + j); if (p(0.05)) s.prefCourts.push(courts + 1); feat.push('pref'); }
    if (p(0.1)){ s.startAt = hmS(Math.min(endM - 180, startM + 30 * rnd(2, 6))); feat.push('catStart'); }
    if (p(0.08)){ s.net = pick(NETS); feat.push('netH'); }
    if (p(0.08)){ s.minOwn = rnd(3, 5); feat.push('minOwn'); } if (p(0.15)) s.minMode = 'po';
    if (p(0.1)){ s.poolCount = rnd(1, Math.max(1, Math.floor(n / 3))); feat.push('poolCount'); } else if (p(0.1)){ s.poolSize = rnd(3, 6); feat.push('poolSize'); }
    if (p(0.05)) s.gamesPer = rnd(2, 4); if (p(0.05)){ s.drawMode = 'random'; feat.push('draw'); }
    if (p(0.35) && n >= 4){ c.plan = planRows(R, n, startM, endM); if (p(0.05)) c.plan[0].size += pick([-1, 1]); feat.push('plan'); }
    if (p(0.05)){ c.late = [[rnd(0, n - 1), hmS(startM + 30 * rnd(2, 4)), p(0.5)]]; feat.push('late'); }
    return c; });
  /* critic additions: rarer settings from their own draw, so a scenario where none of them applies stays exactly as before */
  const X = mulberry(hashS('sideout-stress-x', seed, i)), xr = (a, b) => a + Math.floor(X() * (b - a + 1)), xp = q => X() < q, xpick = l => l[Math.floor(X() * l.length)];
  if (xp(0.06)){ cats.push(C(xpick(['Coed', 'Men', 'Women']), base, xr(2, 3))); feat.push('x-tiny'); }
  if (xp(0.02)){ cats.push(C('Open', base, 1)); feat.push('x-one'); }
  if (xp(0.04)){ const nd = xr(4, 7); while (ev.dayCfg.length < nd) ev.dayCfg.push({}); ev.days = nd; ev.poDay = xr(0, nd - 1); feat.push('x-days' + nd); }
  if (xp(0.04)){ ev.courts = xr(17, 20); feat.push('x-courts' + ev.courts); }
  if (xp(0.05)){ ev.slot = xpick([10, 15, 90, 120]); feat.push('x-slot' + ev.slot); }
  if (xp(0.04)){ ev.rules.maxPlay = xr(4, 6); feat.push('x-mp' + ev.rules.maxPlay); }
  if (xp(0.04)){ ev.minGames = 6; feat.push('x-min6'); }
  if (xp(0.06)){ const c = cats.find(c => c.n >= 5 && !c.plan); if (c){ const k = xr(2, Math.min(4, c.n - 1)), cut = new Set(); while (cut.size < k - 1) cut.add(xr(1, c.n - 1));
      const cs = [0, ...[...cut].sort((a, b) => a - b), c.n]; c.pools = cs.slice(1).map((e, j) => Array.from({ length: e - cs[j] }, (_, q) => cs[j] + q)); c.manual = true; feat.push('x-manual'); } }
  if (xp(0.04)){ ev.dayCfg[0].pauses = [{ start: ev.start, end: hmS(startM + 30), label: 'Opening' }].concat(ev.dayCfg[0].pauses || []); feat.push('x-pauseOpen'); }
  if (xp(0.03)){ ev.rules.refPair = true; ev.rules.refCourts = 1; feat.push('x-refpair-rc1'); }
  return { id: 'r' + seed + '-' + i, desc: [cats.map(c => c.type + ':' + c.n).join(','), 'C' + courts, 'D' + days, ev.start + '-' + ev.end, ...[...new Set(feat)]].join(' '), ev, cats };
}
/* plan rows adding up to n: pool sizes 3..9, cross pools, partial games, Swiss, custom sequence, own format, length, start */
function planRows(R, n, startM, endM){
  const rnd = (a, b) => a + Math.floor(R() * (b - a + 1)), pick = l => l[Math.floor(R() * l.length)], p = x => R() < x, sizes = []; let left = n;
  while (left > 0){ if (left <= 9 && (left >= 3 || !sizes.length) && (p(0.4) || left <= 5)){ sizes.push(left); break; } let s = rnd(3, Math.min(9, left - 3)); if (left - s < 3) s = left; sizes.push(s); left -= s; }
  if (sizes.length > 1 && sizes[sizes.length - 1] < 3){ sizes[sizes.length - 2] += sizes.pop(); }
  return sizes.map(size => { const r = { size, cross: false, games: 0, seq: null };
    if (size >= 6 && p(0.15)) r.cross = true;
    else if (size >= 5 && p(0.2)){ let g = rnd(2, size - 2); if (size % 2 && g % 2) g = Math.max(2, g - 1); r.games = g; }
    else if (size >= 4 && p(0.08)){ r.swiss = true; r.rounds = rnd(2, Math.min(5, size - 1)); }
    else if (size >= 3 && size <= 6 && p(0.08)){ const pr = []; for (let a = 1; a <= size; a++) for (let b = a + 1; b <= size; b++) pr.push([a, b]); for (let k = pr.length - 1; k > 0; k--){ const j = Math.floor(R() * (k + 1)); [pr[k], pr[j]] = [pr[j], pr[k]]; } r.seq = p(0.7) ? pr : pr.slice(0, Math.max(size, pr.length - 2)); }
    if (p(0.1)) r.fmt = pick(PRESETS); if (p(0.1)) r.len = pick([20, 25, 30, 40, 45, 50, 60]);
    if (p(0.06)) r.startAt = hmS(Math.min(endM - 180, startM + 30 * rnd(1, 5)));
    return r; });
}

/* ---------------------------------------------------------------- code run inside the page */
function pageFreeze(){
  /* the clock and the random numbers are fixed (like tests/regression.py), and reset before each scenario */
  const T0 = 1798812000000, D = Date; let s = 12345;
  class FD extends D { constructor(...a){ if (a.length) super(...a); else super(T0); } static now(){ return T0; } }
  window.Date = FD; Math.random = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  window.__reseed = x => { s = x | 0; };
}
function pageBench(){
  const MN = 60000, INF = Infinity;
  S.me = 'u1'; S.orgMode = { u1: true }; S.lang = 'en'; LANG = 'en';
  const B = window.BENCH = {};
  const tmOf = ev => t => { if (!isFinite(t)) return String(t); const d = dayIndex(ev, t); return (d ? 'd' + (d + 1) + ' ' : '') + hm(t); };
  B.make = function(spec){
    __reseed(spec.seed || 1);
    const users0 = new Set(Object.keys(S.users)), teams0 = new Set(Object.keys(S.teams));
    let ev;
    if (spec.fixtureJson){ ev = JSON.parse(spec.fixtureJson); ev.org = (myOrgs()[0] || {}).id; S.events.push(ev);
      ev.divs.forEach(d => d.teams.forEach((t, i) => { S.teams[t] = { id: t, name: d.name.split(' ')[0].slice(0, 3) + ' ' + (i + 1), ev: ev.id, div: d.id, captain: 'u1', players: [], strength: .5, paid: true, at: 1 }; }));
      ev.rules = Object.assign({}, DEF_RULES, ev.rules || {}); ev.divs.forEach(normDiv); syncDays(ev); }
    else { const E = spec.ev || {};
      ev = neBuild({ from: '', name: 'Bench ' + spec.id, date: '2027-01-09', start: E.start || '09:00', end: E.end || '18:00', courts: E.courts || 6, days: E.days || 1, preset: E.preset || 'indoor', city: '', venue: '', naming: 'name',
        cats: spec.cats.map(c => ({ gender: c.gender, type: c.type, level: c.level || 'Intermediate', max: Math.max(c.n, 2) })) });
      if (E.slot) ev.slot = E.slot; if (E.b3Min) ev.b3Min = E.b3Min; if (E.minGames !== undefined) ev.minGames = E.minGames; if (E.minWay !== undefined) ev.minWay = E.minWay; if (E.netMode !== undefined) ev.netMode = E.netMode;
      if (E.poDay !== undefined){ ev.poDay = E.poDay; ev.poDaySet = true; }
      ev.rules = Object.assign({}, DEF_RULES, ev.rules || {}, E.rules || {});
      (E.dayCfg || []).forEach((o, i) => { if (!ev.dayCfg[i]) return; const c = ev.dayCfg[i]; if (o.courts) c.courts = o.courts; if (o.start) c.start = o.start; if (o.end) c.end = o.end; if (o.pauses) c.pauses = JSON.parse(JSON.stringify(o.pauses)); if (o.byCourt) c.byCourt = JSON.parse(JSON.stringify(o.byCourt)); });
      syncDays(ev); S.events.push(ev); ui.orgEv = ev.id;
      ev.divs.forEach((d, i) => { const c = spec.cats[i]; genTest(ev, d, c.n, 2); const s = JSON.parse(JSON.stringify(c.set || {}));
        if (s.rfmt){ d.rfmt = Object.assign({}, d.rfmt, s.rfmt); delete s.rfmt; } Object.assign(d, s);
        if (c.plan){ d.plan = c.plan.map(r => Object.assign({ size: 0, cross: false, games: 0 }, r)); d.planAuto = !!c.planAuto; }
        if (c.pools){ d.pools = c.pools.map((l, k) => ({ id: LET[k], teams: l.map(x => d.teams[x]).filter(Boolean) })); if (c.manual){ d.manual = true; syncPlan(d); } }   /* manual: as movePoolTeam leaves them (actions.js:745) */
        (c.late || []).forEach(([k, nb, lr]) => { const T0 = S.teams[d.teams[k]]; if (T0){ T0.notBefore = nb; T0.lateRefs = !!lr; } }); }); }
    ev.__bench = true; B.meta[ev.id] = { users0, teams0 }; return ev; };   /* kept off the event: the trials of the app restore it from JSON */
  B.meta = {};
  B.clean = function(ev){ S.events = S.events.filter(e => e !== ev); S.matches = S.matches.filter(m => m.ev !== ev.id); const mt = B.meta[ev.id]; delete B.meta[ev.id];
    Object.keys(S.teams).forEach(k => { if (!mt.teams0.has(k)) delete S.teams[k]; }); Object.keys(S.users).forEach(k => { if (!mt.users0.has(k)) delete S.users[k]; }); };

  B.run = function(spec){
    let ev = null; const out = { id: spec.id, fails: [], counts: {} };
    const fail = (rule, detail) => { out.counts[rule] = (out.counts[rule] || 0) + 1; if (out.fails.filter(f => f.rule === rule).length < 8) out.fails.push({ rule, detail }); };
    try {
      ev = B.make(spec);
      const t0 = performance.now(); buildEvent(ev); out.buildMs = Math.round(performance.now() - t0);
      B.check(ev, out, fail);
      out.ids = B.ids(ev); out.fp = { build: B.fp(ev, out.ids) };
      if (spec.validate) out.vdiff = B.vdiff(ev, out.counts, 'build', []);
      if (spec.grid) out.grid = B.grid(ev);
      if (spec.dump){ const tm = tmOf(ev); out.dump = S.matches.filter(m => m.ev === ev.id).sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court)).map(m => [ev.divs.findIndex(d => d.id === m.div), m.stage, m.pool || m.label, tm(m.start) + '-' + tm(mEnd(m)), m.court, m.home ? tName(m.home) : m.hs, m.away ? tName(m.away) : m.as, m.ref ? 'ref ' + tName(m.ref) : m.refSpec ? 'ref ' + m.refSpec : 'NO REF', m.id].join(' | ')); }
      if (spec.ops) B.ops(spec, ev, out);
    } catch (e) { fail('EXCEPTION', String(e && e.stack || e).slice(0, 600)); }
    finally { if (ev) B.clean(ev); }
    delete out.ids; return out; };

  /* --validate: the app's schedViolations() against this checker, rule by rule (skip: the rules an operation does not check) */
  B.vdiff = function(ev, counts, where, skip){ const v = {}; schedViolations(ev, S.matches.filter(m => m.ev === ev.id)).forEach(x => { if (!skip.includes(x.rule)) v[x.rule] = (v[x.rule] || 0) + 1; });
    return [...new Set([...Object.keys(v), ...Object.keys(counts)])].filter(k => (v[k] || 0) !== (counts[k] || 0)).map(k => ({ at: where, rule: k, bench: counts[k] || 0, app: v[k] || 0 })); };

  /* ======================================================== checks and measures */
  B.check = function(ev, out, fail0, opt){
    opt = opt || {}; const skip = opt.skip || new Set(), fail = (k, d) => { if (!skip.has(k)) fail0(k, d); };
    const tm = tmOf(ev), ms = S.matches.filter(m => m.ev === ev.id), divs = ev.divs.filter(d => d.teams.length >= 2), dOf = {}, slot = ev.slot || 30, rc = refCap(ev), mp = ev.rules.maxPlay || 2;
    ev.divs.forEach(d => { dOf[d.id] = d; });
    const tName0 = t => (S.teams[t] || {}).name || t, lab = m => (dOf[m.div] ? ev.divs.indexOf(dOf[m.div]) : '?') + ':' + (m.stage === 'pool' ? 'P' + m.pool + (m.swiss ? 'sw' + m.swiss : '') : (m.stage === 'cons' ? 'c' : '') + (m.label || '?')) + '@' + tm(m.start) + '/' + (m.court || '-');
    const E = m => m.start + mLen(m), ov = (a, b) => a.start < E(b) && b.start < E(a);
    const teamDiv = {}, teamPool = {}; ev.divs.forEach(d => { d.teams.forEach(t => { teamDiv[t] = d; }); d.pools.forEach(p => p.teams.forEach(t => { teamPool[t] = p; })); });
    out.teams = ev.divs.reduce((a, d) => a + d.teams.length, 0); out.cats = divs.length; out.matches = ms.length; out.courts = evCourts(ev); out.days = ev.days;
    /* ---- placed at all */
    const ok = ms.filter(m => { const good = isFinite(m.start) && typeof m.court === 'string' && courtNo(m.court) >= 1 && mLen(m) > 0; if (!good) fail('UNPLACED', lab(m) + ' start=' + m.start + ' court=' + m.court); return good; });
    if (new Set(ms.map(m => m.id)).size !== ms.length) fail('DUP_ID', 'two matches share an id');
    ms.forEach(m => { if (!dOf[m.div]) fail('BAD_DIV', lab(m)); });
    /* ---- pools partition the teams; every pool match once; every bracket match present */
    divs.forEach(d => { const di = ev.divs.indexOf(d), all = d.pools.flatMap(p => p.teams).sort().join(), want = d.teams.slice().sort().join(); if (all !== want) fail('POOLS_TEAMS', 'cat ' + di + ' pools do not hold exactly its teams');
      d.pools.forEach(p => { const got = ms.filter(m => m.div === d.id && m.stage === 'pool' && m.pool === p.id);
        if (isSwiss(d, p)){ const w = swissRounds(d, p) * Math.floor(p.teams.length / 2); if (got.length !== w) fail('POOL_COUNT', 'cat ' + di + ' Swiss pool ' + p.id + ' has ' + got.length + ' matches, expected ' + w); return; }
        const key = (a, b) => [a, b].sort().join('|'), exp = {}; poolMatches(d, p).forEach(([a, b]) => { const k = key(a, b); exp[k] = (exp[k] || 0) + 1; });
        got.forEach(m => { const k = key(m.home, m.away); if (exp[k]) exp[k]--; else fail('POOL_EXTRA', 'cat ' + di + ' pool ' + p.id + ' ' + tName0(m.home) + ' v ' + tName0(m.away) + ' @' + tm(m.start)); });
        Object.entries(exp).forEach(([k, v]) => { if (v > 0) fail('POOL_MISSING', 'cat ' + di + ' pool ' + p.id + ' ' + k.split('|').map(tName0).join(' v ') + ' x' + v); }); });
      const main = mkBracket(ev, d, 'main', poSeeds(d, 'main')), cs = (d.consAll || 0) > 1 ? poSeeds(d, 'cons') : [], cons = cs.length >= 2 ? mkBracket(ev, d, 'cons', cs) : [];
      const sig = l => { const c = {}; l.forEach(m => { const k = m.stage + ':' + m.round; c[k] = (c[k] || 0) + 1; }); return c; }, w = sig(main.concat(cons)), g = sig(ms.filter(m => m.div === d.id && m.stage !== 'pool'));
      Object.keys(Object.assign({}, w, g)).forEach(k => { if ((w[k] || 0) !== (g[k] || 0)) fail('BRACKET', 'cat ' + di + ' ' + k + ' has ' + (g[k] || 0) + ' matches, expected ' + (w[k] || 0)); });
      if (!ms.some(m => m.div === d.id)) fail('NO_MATCHES', 'cat ' + di); });
    /* ---- one match per court at a time */
    const byCourt = {}; ok.forEach(m => (byCourt[m.court] = byCourt[m.court] || []).push(m));
    Object.values(byCourt).forEach(l => { l.sort((a, b) => a.start - b.start); for (let i = 1; i < l.length; i++) for (let j = i - 1; j >= 0 && j >= i - 6; j--) if (ov(l[i], l[j])) fail('COURT_CLASH', lab(l[j]) + ' & ' + lab(l[i])); });
    /* ---- court exists that day, court hours, after hours only flagged and on the latest-closing courts, pauses */
    const oh = overHours(ev), late = oh ? oh.ids : new Set(), last = ev.days - 1;
    const pausesD = d => ((dayCfg(ev, d) || {}).pauses || []).filter(p => p && p.start < p.end).map(p => [at(dayTs(ev, d), p.start), at(dayTs(ev, d), p.end)]);
    ok.forEach(m => { const di = dayIndex(ev, m.start); if (di < 0){ fail('BEFORE_DAY1', lab(m)); return; } const d = schedDay(ev, m.start), cfg = dayCfg(ev, d), c = courtNo(m.court) - 1;
      if (c >= cfg.courts){ fail('NO_COURT', lab(m) + ' day ' + (d + 1) + ' has ' + cfg.courts + ' courts'); return; }
      const w = courtWin(ev, d, c), ws = at(dayTs(ev, d), w.start), we = at(dayTs(ev, d), w.end);
      if (m.start < ws) fail('COURT_CLOSED', lab(m) + ' opens ' + w.start);
      if (E(m) > we){ if (d < last) fail('LATE_DAY', lab(m) + ' ends ' + tm(E(m)) + ', court closes ' + w.end + ' (not the last day)');
        else { const ends = cfg.byCourt ? cfg.byCourt.slice(0, cfg.courts).map(x => x.end).sort() : [cfg.end], latest = w.end === ends[ends.length - 1];
          if (!latest) fail('COURT_CLOSED', lab(m) + ' ends ' + tm(E(m)) + ', this court closes ' + w.end); else if (!late.has(m.id)) fail('LATE_UNFLAGGED', lab(m) + ' ends ' + tm(E(m)) + ' after ' + w.end); } }
      for (const [s, e] of pausesD(d)) if (m.start < e && E(m) > s){ fail('PAUSE', lab(m) + '-' + tm(E(m)) + ' pause ' + hm(s) + '-' + hm(e)); break; } });
    /* ---- concrete teams: never twice at once, referee never playing at the same time, at most refCap courts refereed at once */
    const uses = {}; ok.forEach(m => { [m.home, m.away].forEach(t => { if (t) (uses[t] = uses[t] || []).push({ m, k: 'P' }); }); if (m.ref) (uses[m.ref] = uses[m.ref] || []).push({ m, k: 'R' }); });
    ok.forEach(m => { if (m.ref && (m.ref === m.home || m.ref === m.away)) fail('REF_SELF', lab(m) + ' ' + tName0(m.ref)); if (m.refSpec && (m.refSpec === m.hs || m.refSpec === m.as)) fail('REF_SELF', lab(m) + ' seat ' + m.refSpec); if (m.ref && !S.teams[m.ref]) fail('REF_GHOST', lab(m)); });
    Object.entries(uses).forEach(([t, l]) => { l.sort((a, b) => a.m.start - b.m.start);
      for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length && l[j].m.start < E(l[i].m); j++){ const a = l[i], b = l[j]; if (a.m === b.m) continue; if (!ov(a.m, b.m)) continue;
        if (a.k === 'P' && b.k === 'P') fail('TEAM_TWICE', tName0(t) + ' ' + lab(a.m) + ' & ' + lab(b.m)); else if (a.k !== b.k) fail('REF_PLAYS', tName0(t) + ' ' + lab(a.m) + ' & ' + lab(b.m)); }
      const rf = l.filter(x => x.k === 'R'); rf.forEach(a => { const n = rf.filter(b => ov(a.m, b.m)).length; if (n > rc) fail('REF_OVERCAP', tName0(t) + ' referees ' + n + ' matches at ' + tm(a.m.start) + ' (max ' + rc + ')'); }); });
    /* ---- bracket seats (tokens): a seat plays once, after its feeder ends; a referee seat is free (not playing, not before it exists, not after it moved on into a match at that time) */
    const byId = {}; ms.forEach(m => { byId[m.id] = m; });
    divs.forEach(d => { const di = ev.divs.indexOf(d), po = ok.filter(m => m.div === d.id && m.stage !== 'pool'), plays = {}, refs = {};
      po.forEach(m => { [m.hs, m.as].forEach(k => { if (k) (plays[k] = plays[k] || []).push(m); }); if (m.refSpec) (refs[m.refSpec] = refs[m.refSpec] || []).push(m); });
      const born = k => { if (!/^[WL]:/.test(k)) return -INF; const s = byId[k.slice(2)]; return s && isFinite(s.start) ? E(s) : NaN; };
      const desc = (k, depth) => { const p = (plays[k] || [])[0]; if (!p || depth > 10) return []; const ks = ['W:' + p.id, 'L:' + p.id]; return ks.concat(...ks.map(x => desc(x, depth + 1))); };
      Object.entries(plays).forEach(([k, l]) => { const b = born(k); if (isNaN(b)) fail('BAD_SEAT', 'cat ' + di + ' ' + k); if (l.length > 1) fail('SEAT_TWICE', 'cat ' + di + ' ' + k + ' plays ' + l.map(lab).join(', '));
        l.forEach(m => { if (m.start < b) fail('DEP_ORDER', lab(m) + ' starts before its feeder ends (' + tm(b) + ')'); }); });
      Object.entries(refs).forEach(([k, l]) => { const b = born(k), p = (plays[k] || [])[0];
        l.forEach(r => { if (r.start < b) fail('REF_EARLY', lab(r) + ' referee ' + k + ' known only at ' + tm(b));
          if (p && ov(p, r)) fail('REF_PLAYS', 'cat ' + di + ' seat ' + k + ' referees ' + lab(r) + ' while playing ' + lab(p));
          if (p && r.start >= E(p)){ const clash = desc(k, 0).flatMap(x => plays[x] || []).find(x => ov(x, r)); if (clash) fail('REF_STALE', 'cat ' + di + ' seat ' + k + ' referees ' + lab(r) + ' but may play ' + lab(clash)); } });
        l.forEach(a => { const n = l.filter(b2 => ov(a, b2)).length; if (n > rc) fail('REF_OVERCAP', 'cat ' + di + ' seat ' + k + ' ' + n + ' at once'); }); }); });
    /* ---- a team used by name while it may be in a bracket seat / Swiss round of its own category at that time */
    const poss = (d, m, spec, depth) => { if (!spec || depth > 10) return []; if (/^[WL]:/.test(spec)){ const s = byId[spec.slice(2)]; return s ? [s.home, s.away].filter(Boolean).concat(poss(d, s, s.hs, depth + 1), poss(d, s, s.as, depth + 1)) : []; }
      if (/^SW/.test(spec)){ const p = d.pools.find(q => q.id === m.pool); return p ? p.teams : d.teams; } if (spec[0] === '#' || spec[0] === '@') return d.teams; const p = d.pools.find(q => q.id === spec[0]); return p ? p.teams : d.teams; };
    const seatMs = ok.filter(m => (m.hs || m.as || m.refSpec) && dOf[m.div]).map(m => { const d = dOf[m.div]; return { m, who: new Set([m.hs, m.as, m.refSpec].flatMap(sp => poss(d, m, sp, 0))) }; });
    Object.entries(uses).forEach(([t, l]) => { const d = teamDiv[t]; if (!d) return; seatMs.forEach(x => { if (x.m.div !== d.id || !x.who.has(t)) return; const u = l.find(u => u.m !== x.m && ov(u.m, x.m)); if (u) fail('TEAM_MAYBE', tName0(t) + ' ' + (u.k === 'R' ? 'refs ' : 'plays ') + lab(u.m) + ' while it may be in ' + lab(x.m)); }); });
    /* ---- max matches in a row (pool play, real time: the team has not rested since the previous match: one whole match, or a pause of the day that leaves it 15 minutes) */
    const PZ = []; for (let dy = 0; dy < ev.days; dy++) (((ev.dayCfg || [])[dy] || {}).pauses || []).forEach(z => { if (z && z.start < z.end) PZ.push([at(dayTs(ev, dy), z.start), at(dayTs(ev, dy), z.end)]); });
    Object.entries(uses).forEach(([t, l]) => { const p = l.filter(x => x.k === 'P' && x.m.stage === 'pool').map(x => x.m); let run = 1;
      for (let i = 1; i < p.length; i++){ const same = schedDay(ev, p[i].start) === schedDay(ev, p[i - 1].start), e0 = E(p[i - 1]), len = e0 - p[i - 1].start, st = p[i].start;
        const rested = st - e0 >= len || PZ.some(([zs, ze]) => zs >= e0 && ze <= st && ze - e0 >= Math.min(15 * MN, len));
        if (same && !rested){ run++; if (run > mp){ fail('MAX_IN_ROW', tName0(t) + ' ' + run + ' in a row ending ' + lab(p[i]) + ' (max ' + mp + ')'); } } else run = 1; } });
    /* ---- Swiss rounds in order */
    divs.forEach(d => d.pools.forEach(p => { if (!isSwiss(d, p)) return; const l = ok.filter(m => m.div === d.id && m.pool === p.id && m.swiss); const R = Math.max(0, ...l.map(m => m.swiss));
      for (let r = 2; r <= R; r++){ const a = l.filter(m => m.swiss === r - 1), b = l.filter(m => m.swiss === r); if (a.length && b.length && Math.min(...b.map(m => m.start)) < Math.max(...a.map(E))) fail('SWISS_ORDER', 'cat ' + ev.divs.indexOf(d) + ' pool ' + p.id + ' round ' + r); } }));
    /* ---- start times: category / pool (day 1), team notBefore (refs too with lateRefs); playoffs after the pools and on poDay */
    const day0 = dayTs(ev, 0), poolStart = (d, p) => { const s = poolStartHM(d, p); return s ? at(day0, s) : -INF; };
    ok.forEach(m => { const d = dOf[m.div]; if (!d) return;
      if (m.stage === 'pool'){ const p = d.pools.find(q => q.id === m.pool); if (p && dayIndex(ev, m.start) === 0 && m.start < poolStart(d, p)) fail('START_AT', lab(m) + ' before ' + poolStartHM(d, p)); }
      [m.home, m.away].forEach(t => { const T0 = S.teams[t]; if (T0 && T0.notBefore && hm(m.start) < T0.notBefore) fail('NOT_BEFORE', tName0(t) + ' ' + lab(m) + ' before ' + T0.notBefore); });
      if (m.ref){ const T0 = S.teams[m.ref], rd = teamDiv[m.ref], rp = teamPool[m.ref]; if (T0 && T0.notBefore && T0.lateRefs && hm(m.start) < T0.notBefore) fail('NOT_BEFORE', tName0(m.ref) + ' refs ' + lab(m) + ' before ' + T0.notBefore);
        if (rd && rp && dayIndex(ev, m.start) === 0 && m.start < poolStart(rd, rp)) fail('START_AT', tName0(m.ref) + ' refs ' + lab(m) + ' before its start ' + poolStartHM(rd, rp)); } });
    const poOpen = ev.poDay > 0 && ev.poDay < ev.days ? at(dayTs(ev, ev.poDay), dayCfg(ev, ev.poDay).start) : -INF;
    divs.forEach(d => { const pm = ok.filter(m => m.div === d.id && m.stage === 'pool'), po = ok.filter(m => m.div === d.id && m.stage !== 'pool'); if (!po.length) return; const pe = pm.length ? Math.max(...pm.map(E)) : -INF;
      po.forEach(m => { if (m.start < pe) fail('PO_BEFORE_POOLS', lab(m) + ' < pools end ' + tm(pe)); if (m.start < poOpen) fail('PO_DAY', lab(m) + ' before day ' + (ev.poDay + 1)); }); });
    if (opt.hardOnly) return;

    /* ======================================================== quality */
    const M = out.m = {}, close = at(dayTs(ev, last), dayCfg(ev, last).end), open0 = at(day0, dayCfg(ev, 0).start);
    /* working-time axis: minutes the venue is open (union of the courts' hours, pauses removed; after closing on the last day it never closes) */
    const win = []; for (let d = 0; d < ev.days; d++){ const c = dayCfg(ev, d), o = at(dayTs(ev, d), c.start), e = d === last ? INF : at(dayTs(ev, d), c.end); let segs = [[o, e]];
      pausesD(d).forEach(([s, f]) => { segs = segs.flatMap(([a, b]) => f <= a || s >= b ? [[a, b]] : [[a, s], [f, b]].filter(([x, y]) => y > x)); }); win.push(...segs); }
    const W = t => win.reduce((a, [s, e]) => a + Math.max(0, Math.min(e, t) - s), 0) / MN;
    const Winv = w => { let left = w * MN; for (const [s, e] of win){ if (e - s >= left) return s + left; left -= e - s; } return INF; };
    /* court capacity (court-minutes) available before T, each court its own hours, after hours only on the latest-closing courts */
    const cw = []; for (let d = 0; d < ev.days; d++){ const c = dayCfg(ev, d), ends = c.byCourt ? c.byCourt.slice(0, c.courts).map(x => x.end).sort() : [c.end];
      for (let k = 0; k < c.courts; k++){ const w = courtWin(ev, d, k), s = at(dayTs(ev, d), w.start), e = d === last && w.end === ends[ends.length - 1] ? INF : at(dayTs(ev, d), w.end); let segs = [[s, e]];
        pausesD(d).forEach(([ps, pf]) => { segs = segs.flatMap(([a, b]) => pf <= a || ps >= b ? [[a, b]] : [[a, ps], [pf, b]].filter(([x, y]) => y > x)); }); cw.push(...segs); } }
    const cap = (T, from) => cw.reduce((a, [s, e]) => a + Math.max(0, Math.min(e, T) - Math.max(s, from || -INF)), 0) / MN;
    const capT = (need, from) => { let lo = from || open0, hi = lo + 60 * 864e5; if (cap(hi, from) < need) return INF; for (let k = 0; k < 60; k++){ const mid = (lo + hi) / 2; if (cap(mid, from) >= need) hi = mid; else lo = mid; } return hi; };
    const totalMin = ok.reduce((a, m) => a + mLen(m) / MN, 0), lbCourt = W(capT(totalMin));
    const poolMinAll = ok.filter(m => m.stage === 'pool').reduce((a, m) => a + mLen(m) / MN, 0), lbCourtPools = W(capT(poolMinAll));
    /* per category: pools (court time, a pool plays at most n/2 matches at once, a team plays its matches one after the other with a rest every maxPlay), then the bracket's longest path */
    const poOpenW = isFinite(poOpen) ? W(poOpen) : 0, nC0 = evCourts(ev), restSlots = g => Math.max(0, Math.floor((g - 1) / mp) - (ev.days - 1));
    const nAll = divs.reduce((a, d) => a + d.teams.length, 0), kRefAll = Math.max(1, Math.floor(nAll / (2 + 1 / rc)));
    const cat = divs.map(d => { const di = ev.divs.indexOf(d); let poolLB = 0, poolMin = 0, poolN = 0, startW = INF;
      d.pools.forEach(p => { if (p.teams.length < 2) return; const n = p.teams.length, L = poolLen(ev, d, p), sW = W(Math.max(open0, poolStart(d, p))); startW = Math.min(startW, sW);
        if (isSwiss(d, p)){ const R = swissRounds(d, p), Mp = R * Math.floor(n / 2); poolMin += Mp * L; poolN += Mp; poolLB = Math.max(poolLB, sW + (R + restSlots(R)) * L); return; }
        const pr = poolMatches(d, p), Mp = pr.length, g = {}; pr.forEach(([a, b]) => { g[a] = (g[a] || 0) + 1; g[b] = (g[b] || 0) + 1; }); poolMin += Mp * L; poolN += Mp;
        poolLB = Math.max(poolLB, sW + Math.ceil(Mp / Math.floor(n / 2)) * L, ...Object.values(g).map(x => sW + x * L + restSlots(x) * slot)); });
      if (!isFinite(startW)) startW = W(open0);
      poolLB = Math.max(poolLB, startW + poolMin / Math.max(1, nC0));
      const kRef = ev.rules.refOther ? kRefAll : Math.max(1, Math.floor(d.teams.length / (2 + 1 / rc))), poolRefLB = Math.max(poolLB, startW + poolMin / kRef);
      const main = mkBracket(ev, d, 'main', poSeeds(d, 'main')), cs = (d.consAll || 0) > 1 ? poSeeds(d, 'cons') : [], cons = cs.length >= 2 ? mkBracket(ev, d, 'cons', cs) : [], br = main.concat(cons);
      const chain = from => { const end = {}; let mx = from, fin = from; br.forEach(m => { const dep = [m.hs, m.as].filter(sp => /^[WL]:/.test(sp || '')).map(sp => end[sp.slice(2)] ?? from); const s = Math.max(from, ...dep), e = s + roundMin(d, rKey(m.stage, m.label)); end[m.id] = e; mx = Math.max(mx, e); if (m.stage === 'main' && m.label === 'F') fin = e; }); return { end: mx, fin: br.some(m => m.stage === 'main' && m.label === 'F') ? fin : mx, len: mx - from }; };
      const ch = chain(Math.max(poolLB, br.length ? poOpenW : 0)), chR = chain(Math.max(poolRefLB, br.length ? poOpenW : 0));
      const dm = ok.filter(m => m.div === d.id), pm = dm.filter(m => m.stage === 'pool'), po = dm.filter(m => m.stage !== 'pool'), fm = po.filter(m => m.stage === 'main' && m.label === 'F');
      const endT = dm.length ? Math.max(...dm.map(E)) : open0, poolEnd = pm.length ? Math.max(...pm.map(E)) : open0, finEnd = fm.length ? E(fm[0]) : po.filter(m => m.stage === 'main').length ? Math.max(...po.filter(m => m.stage === 'main').map(E)) : endT;
      const poStartW = Math.max(W(poolEnd), br.length ? poOpenW : 0), poSlack = br.length ? W(endT) - poStartW - ch.len : 0;
      return { di, n: d.teams.length, poolLB, poolRefLB, lb: ch.end, lbRef: chR.end, finLB: ch.fin, end: W(endT), endT, poolEnd: W(poolEnd), fin: W(finEnd), finT: finEnd, poSlack, pm: pm.length, po: po.length }; });
    const lb = Math.max(lbCourt, ...cat.map(c => c.lb)), lbRef = Math.max(lb, ...cat.map(c => c.lbRef), ev.rules.refOther && cat.length ? W(open0) + poolMinAll / kRefAll + Math.min(...cat.map(c => c.lb - c.poolLB)) : 0);
    const lastEnd = ok.length ? Math.max(...ok.map(E)) : open0, endW = W(lastEnd), poolEndW = Math.max(0, ...cat.map(c => c.poolEnd)), poolLBw = Math.max(lbCourtPools, ...cat.map(c => c.poolLB));
    Object.assign(M, { end: tm(lastEnd), endW: Math.round(endW), lb: Math.round(lb), lbCourt: Math.round(lbCourt), gap: Math.round(endW - lb), gapRef: Math.round(endW - lbRef), poolEndW: Math.round(poolEndW), poolLB: Math.round(poolLBw), poolGap: Math.round(poolEndW - poolLBw),
      poSlack: Math.round(Math.max(0, ...cat.map(c => c.poSlack))), finGap: Math.round(cat.reduce((a, c) => a + Math.max(0, c.fin - c.finLB), 0)), fin: cat.map(c => c.di + ':' + tm(c.finT) + '(+' + Math.round(c.fin - c.finLB) + ')').join(' '),
      lateN: oh ? oh.n : 0, lateMin: Math.max(0, Math.round((lastEnd - close) / MN)), close: hm(close) });
    M.cats = cat.map(c => ({ di: c.di, n: c.n, end: Math.round(c.end), lb: Math.round(c.lb), poolEnd: Math.round(c.poolEnd), poolLB: Math.round(c.poolLB), fin: Math.round(c.fin), finLB: Math.round(c.finLB), poSlack: Math.round(c.poSlack) }));
    /* Chris: the consolation final and the main final line up. Minutes between the start of the two finals of a category, summed over
       the categories that have both and whose consolation is no longer than the main bracket (a longer one cannot line up) */
    { const fin = (d, st) => ok.find(m => m.div === d.id && m.stage === st && m.label === 'F'), rounds = (d, st) => Math.max(0, ...ok.filter(m => m.div === d.id && m.stage === st).map(m => m.round || 0)),
        both = divs.filter(d => fin(d, 'main') && fin(d, 'cons') && rounds(d, 'cons') <= rounds(d, 'main'));
      if (both.length) M.finApart = both.reduce((a, d) => a + Math.abs(fin(d, 'main').start - fin(d, 'cons').start) / MN, 0); }
    /* referees */
    const pool = ok.filter(m => m.stage === 'pool'), po = ok.filter(m => m.stage !== 'pool');
    M.noRefPool = pool.filter(m => !m.ref && !(m.swiss && !m.home)).length; M.noRefPO = po.filter(m => !m.ref && !m.refSpec).length; M.noRefSwiss = pool.filter(m => m.swiss && !m.home && !m.ref).length;
    M.refOutPool = pool.filter(m => m.ref && teamPool[m.ref] && teamPool[m.ref].id !== m.pool && teamDiv[m.ref] === dOf[m.div]).length; M.refOtherCat = ok.filter(m => m.ref && teamDiv[m.ref] && teamDiv[m.ref] !== dOf[m.div]).length;
    { const sp = divs.map(d => { const c = d.teams.map(t => pool.filter(m => m.ref === t).length); return c.length ? Math.max(...c) - Math.min(...c) : 0; }); M.refSpread = Math.max(0, ...sp); M.refUneven = sp.reduce((a, x) => a + x, 0); }
    /* pool matches left without a referee although a team of the category could take it: it plays nowhere then (nor may be playing: an
       unpaired Swiss round), is allowed at that time, and referees nothing then, or fewer than its number of courts and only beside it */
    { const maybeAt = (t, m) => seatMs.some(x => x.m !== m && x.m.div === m.div && x.who.has(t) && ov(x.m, m)), early = (t, m) => { const T0 = S.teams[t], rp = teamPool[t]; return (T0 && T0.notBefore && T0.lateRefs && hm(m.start) < T0.notBefore) || (rp && dayIndex(ev, m.start) === 0 && m.start < poolStart(dOf[m.div], rp)); };
      const could = (t, m) => { const l = (uses[t] || []).filter(u => u.m !== m && ov(u.m, m)); if (l.some(u => u.k === 'P') || maybeAt(t, m) || early(t, m)) return false;
        return !l.length || (l.length < rc && l.every(u => u.m.start === m.start && Math.abs(courtNo(u.m.court) - courtNo(m.court)) <= l.length)); };
      M.noRefAvoid = pool.filter(m => !m.ref && m.home && dOf[m.div] && dOf[m.div].teams.some(t => t !== m.home && t !== m.away && could(t, m))).length; }
    /* court changes of the teams between their pool matches (same day), category and net changes on the courts */
    { let tot = 0, mx = 0; Object.values(uses).forEach(l => { const p = l.filter(x => x.k === 'P' && x.m.stage === 'pool').map(x => x.m); let n = 0; for (let i = 1; i < p.length; i++) if (p[i].court !== p[i - 1].court && schedDay(ev, p[i].start) === schedDay(ev, p[i - 1].start)) n++; tot += n; mx = Math.max(mx, n); }); M.teamChg = tot; M.teamChgMax = mx; }
    M.catChg = courtChanges(ev).length;
    { const seq = {}; ok.slice().sort((a, b) => a.start - b.start).forEach(m => { const k = schedDay(ev, m.start) + ':' + m.court; (seq[k] = seq[k] || []).push(dOf[m.div] ? netOf(dOf[m.div]) : '?'); }); let n = 0; Object.values(seq).forEach(l => { for (let i = 1; i < l.length; i++) if (l[i] !== l[i - 1]) n++; }); M.netChg = n; }
    M.netOut = netMode(ev) === 'never' ? netOut(ev, ok, m => courtNo(m.court) - 1) : 0; M.netShort = !!netShort(ev);
    { let n = 0; divs.forEach(d => { const pc = prefOf(d, nC0); if (!pc.length) return; const set = new Set(pc.map(c => 'Court ' + (c + 1))); n += ok.filter(m => m.div === d.id && !set.has(m.court)).length; }); M.prefOver = n; }
    /* breaks: the app's rule (3 time slots in a row without playing between two matches, refereeing counts as a break) and the longest wait */
    M.breaks = breakRuns(ev).length; { let mx = 0; Object.values(uses).forEach(l => { const p = l.filter(x => x.k === 'P' && x.m.stage === 'pool').map(x => x.m); for (let i = 1; i < p.length; i++) if (schedDay(ev, p[i].start) === schedDay(ev, p[i - 1].start)) mx = Math.max(mx, p[i].start - E(p[i - 1])); }); M.maxWait = Math.round(mx / MN); }
    /* court time left idle while a match could have started (5-minute steps): pool matches whose two teams are free, playoff matches whose seats are known and free */
    { const busyT = {}; Object.entries(uses).forEach(([t, l]) => { busyT[t] = l.map(x => x.m); });
      const seatUse = {}; po.forEach(m => { [m.hs, m.as, m.refSpec].forEach(k => { if (k) (seatUse[m.div + '|' + k] = seatUse[m.div + '|' + k] || []).push(m); }); });
      const free = (list, s, e, self) => !(list || []).some(x => x !== self && x.start < e && s < E(x));
      const courtOk = (c, s, e) => { const d = schedDay(ev, s), cfg = dayCfg(ev, d); if (c >= cfg.courts || dayIndex(ev, s) < 0) return false; const w = courtWin(ev, d, c), ws = at(dayTs(ev, d), w.start), we = at(dayTs(ev, d), w.end);
        if (s < ws) return false; if (e > we){ if (d < last) return false; const ends = cfg.byCourt ? cfg.byCourt.slice(0, cfg.courts).map(x => x.end).sort() : [cfg.end]; if (w.end !== ends[ends.length - 1] || s < close) return false; }
        return !pausesD(d).some(([ps, pf]) => s < pf && e > ps); };
      const poolEndOf = {}, catPE = {}; divs.forEach(d => { const l = pool.filter(m => m.div === d.id); catPE[d.id] = l.length ? Math.max(...l.map(E)) : -INF; });
      const readyPO = m => { const deps = [m.hs, m.as].filter(sp => /^[WL]:/.test(sp || '')).map(sp => byId[sp.slice(2)]); return Math.max(catPE[m.div], poOpen, ...deps.map(x => x && isFinite(x.start) ? E(x) : INF)); };
      void poolEndOf;
      const runBefore = (t, s) => { const l = (busyT[t] || []).filter(x => x.stage === 'pool' && (x.home === t || x.away === t) && E(x) <= s + 4 * MN).sort((a, b) => b.start - a.start); let n = 0, cur = s; for (const x of l){ if (cur - E(x) < 5 * MN && schedDay(ev, x.start) === schedDay(ev, s)){ n++; cur = x.start; } else break; } return n; };
      let idlePool = 0, idlePO = 0, waitMax = 0, waits = 0, waitWave = 0, waitTog = 0, waitAlign = 0; const waitWho = [];
      const stepEnd = Math.min(lastEnd, open0 + 8 * 864e5), nCmax = evCourts(ev);
      for (let t = open0; t < stepEnd; t += 5 * MN){ if (W(t + MN) === W(t)) continue;
        const idleC = []; for (let c = 0; c < nCmax; c++) if (courtOk(c, t, t + 5 * MN) && free(byCourt['Court ' + (c + 1)], t, t + 5 * MN)) idleC.push(c); if (!idleC.length) continue;
        let rp = 0, ro = 0; const fits = (m, s) => { const e = s + mLen(m); return idleC.some(c => courtOk(c, s, e) && free(byCourt['Court ' + (c + 1)], s, e)); };
        for (const m of pool){ if (m.start <= t + 4 * MN || !m.home || !m.away) continue; const d = dOf[m.div], p = d && d.pools.find(q => q.id === m.pool); if (dayIndex(ev, t) === 0 && p && t < poolStart(d, p)) continue;
          const e = t + mLen(m); if (![m.home, m.away].every(x => free(busyT[x], t, e, m) && !(S.teams[x] && S.teams[x].notBefore && hm(t) < S.teams[x].notBefore) && runBefore(x, t) < mp)) continue; if (fits(m, t)) rp++; }
        for (const m of po){ if (m.start <= t + 4 * MN || readyPO(m) > t) continue; const e = t + mLen(m); if (![m.hs, m.as].every(k => !k || free(seatUse[m.div + '|' + k], t, e, m))) continue; if (fits(m, t)) ro++; }
        const k1 = Math.min(idleC.length, rp), k2 = Math.min(idleC.length - k1, ro); idlePool += k1 * 5; idlePO += k2 * 5; }
      po.forEach(m => { const r = readyPO(m); if (!isFinite(r)) return; for (let t = Math.ceil(r / (5 * MN)) * 5 * MN; t + 5 * MN <= m.start; t += 5 * MN){ const e = t + mLen(m);
          if (![m.hs, m.as].every(k => !k || free(seatUse[m.div + '|' + k], t, e, m))) continue; let c0 = -1; for (let c = 0; c < nCmax; c++) if (courtOk(c, t, e) && free(byCourt['Court ' + (c + 1)], t, e, m)){ c0 = c; break; }
          if (c0 >= 0){ const w = (m.start - t) / MN; waitMax = Math.max(waitMax, w); if (w >= 15){ waits++;
              /* why, as far as the schedule itself tells (the list is printed under --grid, for the one who has to explain each wait):
                 the match is in a later wave of its own round: it follows, on the same court, a match of that round (Chris, 7 Dec.: a
                 round on few courts, in waves); else it starts at the very time another match of its round does (Chris, 8 Dec.: the
                 matches of a wave start together); else a consolation match that starts when a main match of its category ends (Chris:
                 the consolation is counted back from the final and waits for the main round before it, so the two finals line up);
                 else neither */
              const mates = po.filter(x => x !== m && x.div === m.div && x.stage === m.stage && x.round === m.round);
              const why = mates.some(x => x.court === m.court && E(x) <= m.start) ? 'wave' : mates.some(x => x.start === m.start) ? 'together'
                : m.stage === 'cons' && po.some(x => x.div === m.div && x.stage === 'main' && E(x) === m.start) ? 'aligned' : 'other';
              if (why === 'wave') waitWave++; if (why === 'together') waitTog++; if (why === 'aligned') waitAlign++;
              waitWho.push(ev.divs.findIndex(d => d.id === m.div) + ':' + m.stage + ' ' + m.label + ' ' + tm(m.start) + ' on ' + m.court + ', court ' + (c0 + 1) + ' free at ' + tm(t) + ' (' + why + ')'); } break; } } });
      Object.assign(M, { idlePool, idlePO, poWaitMax: Math.round(waitMax), poWaits: waits, poWaitsWave: waitWave, poWaitsTogether: waitTog, poWaitWho: waitWho }); if (waitAlign) M.poWaitsAligned = waitAlign; }
  };

  /* ======================================================== operations after the build (critic additions, 18.92)
     Each one starts again from the schedule as built (JSON snapshot), runs one public entry point of js/sched/ the way the app
     does, then the hard checks. A rule broken more often than by the build itself is a failure of that operation (OP:<op>:<rule>). */
  const sigMs = (ev, list, noRef) => { const di = {}, ti = {}, byId = {}; ev.divs.forEach((d, i) => { di[d.id] = i; d.teams.forEach((t, k) => { ti[t] = i + '.' + k; }); }); S.matches.concat(list).forEach(m => { byId[m.id] = m; });
    const seat = x => !x ? '' : /^[WL]:/.test(x) ? x[0] + ':' + ((byId[x.slice(2)] || {}).label || '?') + '@' + ((byId[x.slice(2)] || {}).start || '') : x;
    return list.map(m => [di[m.div], m.stage, m.pool || '', m.label || '', m.swiss || '', ti[m.home] || seat(m.hs), ti[m.away] || seat(m.as), noRef ? '' : ti[m.ref] || seat(m.refSpec), m.start, m.court, mLen(m) / MN].join(',')).sort().join(';'); };
  /* The fingerprint of a schedule: every field a person sees or the app acts on, for every match. Ids are random draws, so a category is
     its position in the tournament, a team its position in its category as built (ids: taken right after the build, an absent team
     leaves its category later), a bracket seat the label and time of the match it comes from. Two different hashes of the sorted lines, side by side. */
  B.ids = function(ev){ const di = {}, ti = {}; ev.divs.forEach((d, i) => { di[d.id] = i; d.teams.forEach((t, k) => { ti[t] = i + '.' + k; }); }); return { di, ti }; };
  B.fp = function(ev, ids, also){ const list = S.matches.filter(m => m.ev === ev.id), byId = {}; list.forEach(m => { byId[m.id] = m; });
    const tm = t => t == null ? '' : ids.ti[t] || '?' + t, seat = x => x == null ? '' : /^[WL]:/.test(x) ? x[0] + ':' + ((byId[x.slice(2)] || {}).label || '?') + '@' + ((byId[x.slice(2)] || {}).start || '') : x;
    const r = ev.report, rep = r ? JSON.stringify([r.picked, r.me, (r.alts || []).map(a => [a.kind, a.m, a.rec]), r.slot, r.layout, (r.pri || []).map(id => ids.di[id]), r.opt]) : '';
    const text = list.map(m => [ids.di[m.div] ?? '?' + m.div, m.pool ?? '', m.stage, m.round ?? '', m.label ?? '', tm(m.home), tm(m.away), seat(m.hs), seat(m.as), tm(m.ref), seat(m.refSpec), m.court ?? '', m.start ?? '', m.dur ?? '', m.fmt ?? '', m.swiss ?? '', m.refDouble ? 'D' : '', m.refCoi ? 'C' : ''].join('|')).sort().join('\n') + '\nreport|' + rep + '\nalso|' + (also || '');
    let x = 2166136261, y = 40389; for (let i = 0; i < text.length; i++){ x = Math.imul(x ^ text.charCodeAt(i), 16777619) >>> 0; y = Math.imul(y ^ text.charCodeAt(text.length - 1 - i), 2246822519) >>> 0; y = (y << 13 | y >>> 19) >>> 0; }
    return list.length + ':' + x.toString(16).padStart(8, '0') + y.toString(16).padStart(8, '0'); };
  B.ops = function(spec, ev, out){
    const keepM = JSON.stringify(S.matches), keepEv = JSON.stringify(ev), base = Object.assign({}, out.counts), mine = () => S.matches.filter(m => m.ev === ev.id);
    const restore = () => { S.matches = JSON.parse(keepM); const o = JSON.parse(keepEv); Object.keys(ev).forEach(k => { if (!(k in o)) delete ev[k]; }); Object.assign(ev, o); };
    const flag = (op, rule, detail, n) => { const k = 'OP:' + op + ':' + rule; out.counts[k] = (out.counts[k] || 0) + (n || 1); if (out.fails.filter(f => f.rule === k).length < 4) out.fails.push({ rule: k, detail: (n > 1 ? '+' + n + ' ' : '') + (detail || '') }); };
    const hard = (op, skip) => { const r = { counts: {}, fails: [] };
      B.check(ev, r, (k, d) => { r.counts[k] = (r.counts[k] || 0) + 1; if (r.fails.filter(f => f.rule === k).length < 2) r.fails.push({ rule: k, detail: d }); }, { hardOnly: true, skip: new Set(skip || []) });
      if (spec.validate) out.vdiff = (out.vdiff || []).concat(B.vdiff(ev, r.counts, op, skip || []));
      Object.entries(r.counts).forEach(([k, n]) => { const extra = n - (base[k] || 0); if (extra > 0) flag(op, k, (r.fails.find(f => f.rule === k) || {}).detail, extra); }); };
    /* Not by the time the build took, as before 15 Dec. 2026: on a busy machine a scenario then skipped its two extra builds and its
       counts came out lower than the baseline's, with the same schedules (a reviewer of the reorganisation saw it once). A scenario
       that is too slow now fails loudly on the timeout instead. */
    const heavy = spec.heavy;
    out.ops = {};
    const op = (name, heavyOnly, f) => { if (heavyOnly && !heavy) return; const t0 = performance.now(); restore(); BUILD = null;
      try { const res = f() || { skipped: true }, also = res.also; delete res.also; out.ops[name] = Object.assign({ ms: 0 }, res); out.ops[name].ms = Math.round(performance.now() - t0); out.fp[name] = B.fp(ev, out.ids, also); }
      catch (e) { flag(name, 'EXCEPTION', String(e && e.stack || e).slice(0, 400)); out.ops[name] = { error: true }; out.fp[name] = 'EXCEPTION'; }
      finally { BUILD = null; } };
    const scheduled = () => ev.divs.filter(d => d.teams.length >= 2);
    /* the same tournament built twice gives the same schedule (schedPreview of organizer.js relies on it: the preview shown is the schedule the organizer then gets) */
    op('det', true, () => { const a = sigMs(ev, mine()); buildEvent(ev); const same = sigMs(ev, mine()) === a; if (!same) flag('det', 'NONDETERMINISTIC', 'a second build of the same tournament gives another schedule'); hard('det'); return { same }; });
    /* "Choices made": the option's signature rebuilds that option (actions.js:400) */
    op('pick', true, () => { const r = ev.report, a = r && (r.alts || []).find(x => !x.rec); if (!a) return { alts: 0 }; buildEvent(ev, r.base, a.sig); const R2 = ev.report;
      if (!R2.picked) flag('pick', 'PICK_LOST', 'option ' + a.kind + ' could not be rebuilt from its signature');
      else if (R2.me.end !== a.m.end || R2.me.noRef !== a.m.noRef || R2.me.changes !== a.m.changes || R2.me.teams3 !== a.m.teams3) flag('pick', 'PICK_DIFFERS', a.kind + ': shown ' + JSON.stringify(a.m) + ', got ' + JSON.stringify(R2.me));
      hard('pick'); return { kind: a.kind, picked: !!R2.picked }; });
    /* the quick search of capProbe / probeWith / probeStart (organizer.js:589, tournament.js:73) */
    op('lite', false, () => { buildEvent0(ev, undefined, null, true); hard('lite'); return { n: mine().length }; });
    /* « Start later » (delayTries and probeStart, which findDelays runs in the background of the schedule page and no build runs): the
       later starts it would try, and what the first two give with the quick search; a trial leaves no trace */
    op('delays', true, () => { const a = JSON.stringify(S.matches) + JSON.stringify(ev), tries = delayTries(ev), got = tries.slice(0, 2).map(t => probeStart(ev, ev.divs.find(d => d.id === t.div), t.to, true));
      if (JSON.stringify(S.matches) + JSON.stringify(ev) !== a) flag('delays', 'TRIAL_TRACE', 'trying a later start changed the schedule or the tournament');
      return { tries: tries.length, also: JSON.stringify([tries.map(t => [out.ids.di[t.div], t.from, t.to, t.k]), got]) }; });
    /* « build the playoffs » alone (actions.js:48,815,819): the pool matches never move */
    op('po', false, () => { const pools = () => sigMs(ev, mine().filter(m => m.stage === 'pool')), a = pools(), poA = sigMs(ev, mine().filter(m => m.stage !== 'pool'));
      rebuildPlayoffs(ev); if (pools() !== a) flag('po', 'POOLS_MOVED', 'rebuildPlayoffs moved a pool match'); hard('po'); return { same: sigMs(ev, mine().filter(m => m.stage !== 'pool')) === poA }; });
    /* « redo this category only » after a longer match length (actions.js:223,231): the other categories do not move */
    op('relay', false, () => { const d = scheduled().sort((a, b) => b.teams.length - a.teams.length)[0]; if (!d) return null; const others = () => sigMs(ev, mine().filter(m => m.div !== d.id), true), a = others();
      d.mlen = Math.min(240, catLen(ev, d) + 10); const p = relayApply(ev, d); if (!p){ flag('relay', 'NO_PLAN', 'relayApply returned nothing'); return null; } if (p.refused){ flag('relay', 'REFUSED', 'the safety net refused it: ' + p.refused.join()); return { refused: p.refused }; }
      if (others() !== a) flag('relay', 'OTHERS_MOVED', 'redo of one category moved a match of another'); hard('relay'); return { n: p.n, moved: p.moved }; });
    /* « fill the missing referees » (actions.js:402, grid.js:118) after a third of the duties were cleared */
    op('fill', false, () => { let cleared = 0; mine().filter(m => !played(m)).sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court)).forEach((m, i) => { if (i % 3 === 1 && (m.ref || m.refSpec)){ m.ref = null; m.refSpec = null; cleared++; } });
      const n = fillMissingRefs(ev); hard('fill'); return { cleared, n, left: mine().filter(noRefM).filter(m => !(m.swiss && !m.home)).length }; });
    /* « will not be there » (actions.js:432) on the last seed of the biggest pool of the biggest category */
    op('absent', false, () => { const d = scheduled().filter(x => x.teams.length >= 3 && x.pools.length).sort((a, b) => b.teams.length - a.teams.length)[0]; if (!d) return null;
      const p = d.pools.slice().sort((a, b) => b.teams.length - a.teams.length)[0], X = p.teams[p.teams.length - 1], r = absentTeam(ev, d, X); if (r.refused){ flag('absent', 'REFUSED', 'the safety net refused it: ' + r.refused.join()); return { refused: r.refused }; }
      if (mine().some(m => !played(m) && (m.home === X || m.away === X || m.ref === X))) flag('absent', 'ABSENT_STILL_IN', 'the absent team still plays or referees');
      hard('absent', ['POOL_COUNT', 'POOL_EXTRA', 'POOL_MISSING'].concat(r.bracket === 'redrawn' ? [] : ['BRACKET'])); return { bracket: r.bracket, changes: r.changes.length, noRef: r.noRef.length }; });
    /* « play this pool in 3 sets » (actions.js:419-428): the trial leaves no trace, the applied version keeps the rules */
    op('absent3', false, () => { let d = null, p = null; for (const x of ev.divs) for (const q of x.pools) if (!d && q.teams.length >= 4 && !isSwiss(x, q) && F(poolFmt(x, q)).n < 3){ d = x; p = q; } if (!d) return null;
      const X = p.teams[p.teams.length - 1], a = JSON.stringify(S.matches) + JSON.stringify(ev), t = absent3Plan(ev, d, X, false);
      if (JSON.stringify(S.matches) + JSON.stringify(ev) !== a) flag('absent3', 'TRIAL_TRACE', 'the trial changed the schedule or the tournament'); if (!t) return { offered: false };
      const r = absent3Plan(ev, ev.divs.find(x => x.id === d.id), X, true); if (!r){ flag('absent3', 'APPLY_FAILED', 'offered by the trial, refused on apply'); return { offered: true }; } if (r.refused){ flag('absent3', 'REFUSED', 'the safety net refused it: ' + r.refused.join()); return { offered: true, refused: r.refused }; }
      hard('absent3', ['POOL_COUNT', 'POOL_EXTRA', 'POOL_MISSING', 'BRACKET']); return { offered: true, n: r.placed.length }; });
    /* « adjust the schedule » once started (actions.js:234-242): a third under way, 10 minutes more per pool match, a 30-minute pause later that day */
    op('adjust', false, () => { ui.orgEv = ev.id; const ms = mine().sort((a, b) => a.start - b.start); if (ms.length < 3) return null; const cut = ms[Math.floor(ms.length / 3)].start;
      ms.forEach(m => { if (m.start < cut) m.live = [[1, 0]]; }); const fz = () => sigMs(ev, mine().filter(m => m.live)), a = fz(); ev.started = true;
      pinLen(ev); ev.slot = Math.min(120, (ev.slot || 30) + 10);
      const liveEnd = Math.max(...mine().filter(m => m.live).map(mEnd)), d0 = schedDay(ev, liveEnd), c0 = ev.dayCfg[d0], ps = Math.ceil((liveEnd + 30 * MN) / (5 * MN)) * 5 * MN;
      let pause = false; if (c0 && dayIndex(ev, ps) === d0 && ps + 30 * MN < at(dayTs(ev, d0), c0.end) && hm(ps) < hm(ps + 30 * MN)){ c0.pauses = (c0.pauses || []).concat([{ start: hm(ps), end: hm(ps + 30 * MN), label: 'bench' }]); pause = true; }
      syncDays(ev); const p = adjustApply(ev); if (p && p.refused) flag('adjust', 'REFUSED', 'the safety net refused it: ' + p.refused.join()); if (fz() !== a) flag('adjust', 'FROZEN_MOVED', 'a match under way moved or changed');
      hard('adjust'); mine().forEach(m => { delete m.live; }); return p ? { n: p.n, moved: p.moved, pause } : { n: 0, pause }; });
    /* Swiss: round 1 played, round 2 paired by syncSwiss (views.js:619) */
    op('swiss', false, () => { const r1 = mine().filter(m => m.swiss === 1 && m.home && m.away); if (!r1.length) return null; r1.forEach(m => { m.status = 'posted'; m.sets = [[21, 10], [21, 12]]; }); syncSwiss(notifyTeams);
      const pend = mine().filter(m => m.swiss === 2 && !(m.home && m.away)); if (pend.length) flag('swiss', 'NOT_PAIRED', pend.length + ' round-2 matches not paired');
      hard('swiss', ['POOL_COUNT']); return { r2: mine().filter(m => m.swiss === 2).length }; });
    restore(); };

  /* --selftest: break a good schedule on purpose, one way at a time, and verify the checker names the broken rule */
  B.selftest = function(spec){
    const L = m => mLen(m), pick = (ev, f) => S.matches.filter(m => m.ev === ev.id && f(m)).sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court));
    const pool = ev => pick(ev, m => m.stage === 'pool'), po = ev => pick(ev, m => m.stage !== 'pool');
    const MUT = {
      COURT_CLASH: ev => { const [a, b] = pool(ev).filter(m => m.start !== pool(ev)[0].start).length ? [pool(ev)[0], pool(ev).find(m => m.start !== pool(ev)[0].start)] : []; b.start = a.start; b.court = a.court; },
      TEAM_TWICE: ev => { const a = pool(ev)[0], b = pool(ev).find(m => m.start !== a.start && m.home !== a.home && m.away !== a.home && m.court !== a.court); b.start = a.start; b.away = a.home; },
      REF_PLAYS: ev => { const a = pool(ev)[0], b = pool(ev).find(m => m.start === a.start && m !== a); a.ref = b.home; },
      REF_SELF: ev => { const a = pool(ev)[0]; a.ref = a.home; },
      PAUSE: ev => { const a = pool(ev)[3]; ev.dayCfg[0].pauses = [{ start: hm(a.start + 5 * MN), end: hm(a.start + 20 * MN) }]; },
      COURT_CLOSED: ev => { const a = pool(ev)[0]; a.start -= 120 * MN; },
      NO_COURT: ev => { pool(ev)[0].court = 'Court 99'; },
      MAX_IN_ROW: ev => { const t = pool(ev)[0].home, l = pool(ev).filter(m => m.home === t || m.away === t), s0 = at(dayTs(ev, 0), '23:00'); l.forEach((m, i) => { m.start = s0 + i * L(m); m.court = 'Court 1'; m.ref = null; }); },
      PO_BEFORE_POOLS: ev => { po(ev)[0].start = pool(ev)[0].start; },
      DEP_ORDER: ev => { const f = po(ev).find(m => m.label === 'F'); f.start -= 3 * L(f); },
      REF_STALE: ev => { const f = po(ev).find(m => m.label === 'F' && m.stage === 'main'), sf = S.matches.find(m => m.id === f.hs.slice(2)); f.refSpec = sf.hs; f.ref = null; },
      REF_EARLY: ev => { const sf = po(ev).find(m => /^SF/.test(m.label) && m.stage === 'main'), f = po(ev).find(m => m.label === 'F' && m.stage === 'main'); sf.refSpec = 'L:' + S.matches.find(m => m.id === f.as.slice(2)).id; },
      POOL_MISSING: ev => { const a = pool(ev)[2]; S.matches = S.matches.filter(m => m !== a); },
      BRACKET: ev => { const a = po(ev)[0]; S.matches = S.matches.filter(m => m !== a); },
      START_AT: ev => { const d = ev.divs[0]; d.startAt = hm(pool(ev)[0].start + 60 * MN); },
      NOT_BEFORE: ev => { const a = pool(ev)[0]; S.teams[a.home].notBefore = hm(a.start + 30 * MN); },
      REF_OVERCAP: ev => { ev.rules.refCourts = 1; const a = pool(ev)[0], b = pool(ev).find(m => m.start === a.start && m !== a), busy = new Set(pool(ev).filter(m => m.start < mEnd(a) && a.start < mEnd(m)).flatMap(m => [m.home, m.away])), t = ev.divs[0].teams.find(x => !busy.has(x)); a.ref = t; b.ref = t; },
      TEAM_MAYBE: ev => { const l = po(ev), a = l[0]; a.ref = ev.divs[0].teams[0]; a.refSpec = null; const b = l.find(m => m !== a && m.start < mEnd(a) && a.start < mEnd(m)); if (!b){ l[1].start = a.start; l[1].court = 'Court ' + (courtNo(a.court) === 1 ? 2 : 1); } },
      SWISS_ORDER: null };
    const out = [];
    for (const [rule, f] of Object.entries(MUT)){ if (!f) continue; let ev = null; const r = { id: rule, fails: [], counts: {} };
      try { ev = B.make(spec); buildEvent(ev); f(ev); B.check(ev, r, (k, d) => { r.counts[k] = (r.counts[k] || 0) + 1; }); if (spec.validate) r.vdiff = B.vdiff(ev, r.counts, rule, []); } catch (e) { r.counts.EXCEPTION = String(e.message || e); } finally { if (ev) B.clean(ev); }
      out.push({ mutation: rule, fired: Object.keys(r.counts), ok: !!r.counts[rule], vdiff: r.vdiff }); }
    { const ev = B.make(spec); buildEvent(ev); const r = { fails: [], counts: {} }; B.check(ev, r, (k) => { r.counts[k] = (r.counts[k] || 0) + 1; }); B.clean(ev); out.push({ mutation: 'none', fired: Object.keys(r.counts), ok: !Object.keys(r.counts).length }); }
    return out; };

  B.grid = function(ev){ const tm = tmOf(ev), ms = S.matches.filter(m => m.ev === ev.id), T = [...new Set(ms.map(m => m.start))].sort((a, b) => a - b), nC = evCourts(ev);
    return T.map(t => tm(t).padStart(8) + ' ' + Array.from({ length: nC }, (_, c) => { const m = ms.find(x => x.start === t && x.court === 'Court ' + (c + 1)), busy = ms.some(x => x.court === 'Court ' + (c + 1) && x.start < t && mEnd(x) > t);
      return (m ? (m.stage === 'pool' ? 'P' + (m.pool || '') : m.stage === 'cons' ? 'c' + (m.label || '') : (m.label || '?')) + ev.divs.findIndex(d => d.id === m.div) + (m.ref || m.refSpec ? '' : '!') : busy ? '..' : '').padEnd(7); }).join('|')); };
}

/* ---------------------------------------------------------------- runner */
async function bench(){
  if (process.env.TZ !== 'America/Toronto') console.warn('warning: run with TZ=America/Toronto (the schedules depend on the local time zone)');
  const { chromium } = require('playwright');
  let list = NAMED.slice(); if (!OPT.namedOnly) for (let i = 0; i < OPT.n; i++) list.push(genRandom(OPT.seed, i));
  if (OPT.only){ const re = /^\/.*\/$/.test(OPT.only) ? new RegExp(OPT.only.slice(1, -1)) : null, ids = OPT.only.split(','); list = list.filter(s => re ? re.test(s.id) : ids.includes(s.id)); }
  list.forEach((s, i) => { s.ops = OPT.ops; s.heavy = NAMED.includes(s) || +(/-(\d+)$/.exec(s.id) || [0, 1])[1] % 10 === 0; s.seed = hashS('seed', s.id) % 1e6 + 1; if (s.fixture) s.fixtureJson = fs.readFileSync(path.join(ROOT, s.fixture), 'utf8'); if (OPT.grid) s.grid = true; if (OPT.dump) s.dump = true; s.order = i; s.validate = OPT.validate; });
  if (!list.length){ console.log('no scenario'); return; }
  const browser = await chromium.launch(), url = 'file://' + path.join(ROOT, 'index.html'), t0 = Date.now();
  const openPage = async () => { const ctx = await browser.newContext(); await ctx.addInitScript(pageFreeze); const p = await ctx.newPage(); p.errs = []; p.on('pageerror', e => p.errs.push(String(e.message || e).slice(0, 300)));
    await p.goto(url); await p.waitForTimeout(500); p.bootErrs = p.errs.splice(0); await p.evaluate(`(${pageBench.toString()})()`); p.on('console', m => m.text().startsWith('KO') && console.log(m.text())); await p.evaluate(() => { const f = keepOrders; keepOrders = function(ev, divs, full){ if (window.__off) return; const show = (x, tag) => { let bad = []; divs.forEach((d, di) => d.pools.forEach(p => { const gp = poolMatches(d, p); if (!poolOrd(d, p, gp)) return; const pk = d.id + '/' + p.id, L = lastRoundOf(ev, divs, d, p), l = x.r.placed.filter(y => y.pk === pk).sort((a, b) => a.si - b.si); if (l.every((y, i) => !i || y.s >= l[i-1].s)) return; const before = Math.max(...l.filter(y => y.si < L).map(y => y.s)); bad.push(di + p.id + ' ' + p.teams.length + 't L' + L + (l.some(y => y.si >= L && y.s < before) ? ' MOVED ' : ' kept ') + l.map(y => y.s).join(',')); })); console.log('KO ' + tag + ' ' + hm(x.m.end) + ' v ' + x.v.map(Math.round).join('/') + ' | ' + bad.join(' ; ')); }; const b0 = bestOf(full); show(b0, 'before'); const l = full.slice().sort((a, b) => objCmp(a.v, b.v)); f(ev, divs, full); const b1 = bestOf(full); show(b1, 'after ' + full.length + '/' + l.length); l.filter(x => !full.includes(x) && objCmp(x.v, b1.v) < 0).slice(0, 3).forEach(x => show(x, 'dropped')); }; }); return { ctx, p }; };
  const results = [], queue = list.slice().sort((a, b) => weight(b) - weight(a)); let done = 0, bootErrs = [];
  const worker = async () => { let w = await openPage(); bootErrs.push(...w.p.bootErrs);
    while (queue.length){ const s = queue.shift(), { id, desc, order } = s, spec = Object.assign({}, s); delete spec.desc; let r;
      const tt = Date.now(); w.p.errs.length = 0;
      let timer; try { r = await Promise.race([w.p.evaluate(sp => BENCH.run(sp), spec), new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('TIMEOUT')), OPT.timeout * 1000); })]); }
      catch (e) { r = { id, fails: [{ rule: /TIMEOUT/.test(e.message) ? 'TIMEOUT' : 'EXCEPTION', detail: String(e.message).slice(0, 300) }], counts: { [/TIMEOUT/.test(e.message) ? 'TIMEOUT' : 'EXCEPTION']: 1 }, m: {} };
        try { await w.ctx.close(); } catch (_) {} w = await openPage(); }
      finally { clearTimeout(timer); }
      if (w.p.errs.length){ r.fails.push({ rule: 'PAGE_ERROR', detail: w.p.errs.slice(0, 3).join(' | ') }); r.counts.PAGE_ERROR = w.p.errs.length; }
      if (r.buildMs > OPT.slowMs){ r.fails.push({ rule: 'SLOW', detail: r.buildMs + ' ms' }); r.counts.SLOW = 1; }
      r.desc = desc; r.order = order; r.wallMs = Date.now() - tt; results.push(r); done++;
      if (process.stdout.isTTY) process.stdout.write(`\r${done}/${list.length} ${((Date.now() - t0) / 1000).toFixed(0)}s   `); }
    try { await w.ctx.close(); } catch (_) {} };
  await Promise.all(Array.from({ length: Math.min(OPT.workers, list.length) }, worker));
  await browser.close(); if (process.stdout.isTTY) process.stdout.write('\n');
  results.sort((a, b) => a.order - b.order);
  const wall = Math.round((Date.now() - t0) / 1000);
  let git = {}; try { const cp = require('child_process'); git = { head: cp.execSync('git rev-parse --short HEAD', { cwd: ROOT }).toString().trim(), dirty: cp.execSync('git status --short js', { cwd: ROOT }).toString().trim().split('\n').filter(Boolean) }; } catch (_) {}
  const summary = summarize(results);
  const doc = { label: OPT.label, fpv: FPV, at: new Date().toISOString(), git, args: { n: OPT.n, seed: OPT.seed, only: OPT.only, workers: OPT.workers }, wallSec: wall, bootErrors: [...new Set(bootErrs)], summary, scenarios: results };
  fs.mkdirSync(OPT.out, { recursive: true }); const file = path.join(OPT.out, 'bench-' + OPT.label + '.json'); fs.writeFileSync(file, JSON.stringify(doc, null, 1));
  printTable(results, OPT.table || !!OPT.only); printSummary(summary, wall, file);
  if (OPT.validate){ const vd = results.filter(r => (r.vdiff || []).length); console.log(`schedViolations() vs this checker: ${vd.length ? vd.reduce((a, r) => a + r.vdiff.length, 0) + ' differences in ' + vd.length + ' scenarios' : 'the same counts everywhere'}`);
    vd.slice(0, 20).forEach(r => console.log('  ' + r.id.padEnd(24) + r.vdiff.slice(0, 6).map(x => x.at + ':' + x.rule + ' bench ' + x.bench + ' app ' + x.app).join(', '))); }
  if (OPT.grid || OPT.dump) results.forEach(r => { if (r.grid){ console.log('\n--- grid ' + r.id); r.grid.forEach(l => console.log(l)); ((r.m || {}).poWaitWho || []).forEach(l => console.log('   waits beside a free court: ' + l)); } if (r.dump){ console.log('\n--- matches ' + r.id); r.dump.forEach(l => console.log(l)); } });
  if (has('--update-baseline')) writeBaseline(results, list.length);
  else if (!judge(results)) process.exitCode = 1;
}

/* ---------------------------------------------------------------- the committed baseline (tests/bench-baseline.json) */
/* a scenario that could not be judged at all: the generator or a tool threw, hung, or the page raised an error */
const BROKEN = /(^|:)(EXCEPTION|TIMEOUT|PAGE_ERROR)$/;
const brokenOf = rs => rs.filter(r => Object.keys(r.counts || {}).some(k => BROKEN.test(k))).map(r => r.id + ' [' + Object.keys(r.counts).filter(k => BROKEN.test(k)).join(', ') + ']');
function writeBaseline(rs, n){
  const whole = !OPT.only && !OPT.namedOnly && OPT.ops && OPT.n === 300 && OPT.seed === 1 && n === NAMED.length + 300, bad = brokenOf(rs);
  if (!whole || bad.length){ console.log('\nbaseline NOT written: ' + (whole ? 'a scenario threw, timed out or raised a page error: ' + bad.slice(0, 10).join(', ') : 'it is made from a whole run (no --only, --named-only, --no-ops, --n or --seed)')); process.exitCode = 1; return; }
  /* one scenario per line, so that a commit shows which schedules a change moved; SLOW depends on the machine and is left out */
  const row = r => ' ' + JSON.stringify(r.id) + ': ' + JSON.stringify({ counts: Object.fromEntries(Object.entries(r.counts || {}).filter(([k]) => k !== 'SLOW').sort(([a], [b]) => a < b ? -1 : 1)), fp: r.fp || {} });
  fs.writeFileSync(BASELINE, '{"fpv": ' + FPV + ', "scenarios": {\n' + rs.map(row).join(',\n') + '\n}}\n');
  console.log('\nbaseline written: ' + path.relative(ROOT, BASELINE) + ' (' + rs.length + ' scenarios). Commit it with the change, and say in the commit which schedules changed and why.');
}
/* Judges a run: true when nothing is broken and no hard rule is broken more often than the baseline says. Prints what differs. */
function judge(rs){
  let ok = true; const bad = brokenOf(rs), cut = (l, n) => l.slice(0, n).forEach(x => console.log('  ' + x)) || (l.length > n ? console.log('  ... and ' + (l.length - n) + ' more') : 0);
  console.log('');
  if (bad.length){ ok = false; console.log('BROKEN: ' + bad.length + ' scenario(s) threw, timed out or raised a page error'); cut(bad, 20); }
  let base = null; try { base = JSON.parse(fs.readFileSync(BASELINE, 'utf8')); } catch (_) {}
  if (!base){ console.log('baseline: ' + path.relative(ROOT, BASELINE) + ' is missing or unreadable, so only exceptions are judged (make it: --update-baseline)'); return ok; }
  if (base.fpv !== FPV){ console.log('baseline: made with fingerprint version ' + base.fpv + ', this bench writes version ' + FPV + ': make it again (--update-baseline) on the code it described'); return false; }
  const up = [], down = [], fpd = [], unknown = []; let n = 0;
  rs.forEach(r => { const b = base.scenarios[r.id]; if (!b){ unknown.push(r.id); return; } n++;
    const ks = [...new Set([...Object.keys(r.counts || {}), ...Object.keys(b.counts)])].filter(k => k !== 'SLOW' && (OPT.ops || !/^OP:/.test(k))), d = k => k + ' ' + (b.counts[k] || 0) + '->' + ((r.counts || {})[k] || 0);
    const u = ks.filter(k => ((r.counts || {})[k] || 0) > (b.counts[k] || 0)), dn = ks.filter(k => ((r.counts || {})[k] || 0) < (b.counts[k] || 0));
    if (u.length) up.push(r.id + ' [' + u.map(d).join(', ') + ']'); if (dn.length) down.push(r.id + ' [' + dn.map(d).join(', ') + ']');
    const f = Object.keys(r.fp || {}).filter(k => r.fp[k] !== b.fp[k]); if (f.length) fpd.push(r.id + ' [' + f.join(', ') + ']'); });
  console.log('baseline (' + path.relative(ROOT, BASELINE) + '): ' + n + ' scenarios of this run are in it' + (unknown.length ? ', ' + unknown.length + ' are not (only exceptions are judged for those)' : ''));
  if (up.length){ ok = false; console.log('hard rules broken MORE than the baseline: ' + up.length + ' scenario(s)'); cut(up, 40); }
  else console.log('hard rules: none broken more than the baseline');
  if (down.length){ console.log('hard rules broken less than the baseline: ' + down.length + ' scenario(s) (when meant: --update-baseline)'); cut(down, 40); }
  if (fpd.length){ console.log('schedules: ' + fpd.length + ' of ' + n + ' differ from the baseline (build = the schedule as generated, else after that operation)' + (has('--same') ? '' : '; meant: --update-baseline; not meant: find out why')); cut(fpd, 60); if (has('--same')) ok = false; }
  else console.log('schedules: identical to the baseline in all ' + n + ' scenarios, after the build and after every operation');
  console.log(ok ? 'BENCH OK' : 'BENCH FAILED: see above');
  return ok;
}
const weight = s => s.fixture ? 60 : (s.cats || []).reduce((a, c) => a + c.n, 0) * (s.cats || []).length;   /* biggest first, so the slowest scenario does not run last */

function summarize(rs){
  const byRule = {}; rs.forEach(r => Object.entries(r.counts || {}).forEach(([k, v]) => { byRule[k] = byRule[k] || { scenarios: 0, n: 0 }; byRule[k].scenarios++; byRule[k].n += v; }));
  const ok = rs.filter(r => r.m && r.m.gap !== undefined), sum = k => ok.reduce((a, r) => a + (r.m[k] || 0), 0), q = (l, p) => l.length ? l.slice().sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(p * l.length))] : 0;
  const bt = rs.map(r => r.buildMs || 0);
  return { scenarios: rs.length, failed: rs.filter(r => r.fails.length).length, byRule, gapSum: sum('gap'), gapMed: q(ok.map(r => r.m.gap), 0.5), gapP90: q(ok.map(r => r.m.gap), 0.9), gapRefSum: sum('gapRef'), finGapSum: sum('finGap'), finApart: sum('finApart'), lateScen: ok.filter(r => r.m.lateN).length, lateMin: sum('lateMin'),
    noRefPool: sum('noRefPool'), noRefPO: sum('noRefPO'), noRefAvoid: sum('noRefAvoid'), refUneven: sum('refUneven'), idlePool: sum('idlePool'), idlePO: sum('idlePO'), poWaits: sum('poWaits'), poWaitsWave: sum('poWaitsWave'), poWaitsTogether: sum('poWaitsTogether'), poWaitsAligned: sum('poWaitsAligned'), teamChg: sum('teamChg'), catChg: sum('catChg'), netChg: sum('netChg'), breaks: sum('breaks'), prefOver: sum('prefOver'), netOut: sum('netOut'),
    buildMsSum: bt.reduce((a, x) => a + x, 0), buildMsMax: Math.max(0, ...bt), buildMsP90: q(bt, 0.9),
    opsFailed: rs.filter(r => Object.keys(r.counts || {}).some(k => /^OP:/.test(k))).length, buildFailed: rs.filter(r => Object.keys(r.counts || {}).some(k => !/^OP:/.test(k))).length,
    ops: (() => { const o = {}; rs.forEach(r => Object.entries(r.ops || {}).forEach(([k, v]) => { const x = o[k] = o[k] || { run: 0, skipped: 0, fails: 0, ms: 0 }; if (v.skipped) x.skipped++; else x.run++; x.ms += v.ms || 0;
      if (Object.keys(r.counts || {}).some(c => c.startsWith('OP:' + k + ':'))) x.fails++; })); const po = rs.filter(r => r.ops && r.ops.po && r.ops.po.same === false).length, det = rs.filter(r => r.ops && r.ops.det && r.ops.det.same === false).length;
      o.notes = { poRebuildDiffers: po, nondeterministic: det }; return o; })() };
}
const pad = (x, n) => String(x === undefined ? '-' : x).padStart(n);
function printTable(rs, all){
  const head = 'scenario'.padEnd(22) + pad('teams', 6) + pad('C', 3) + pad('D', 2) + pad('build', 7) + pad('FAIL', 5) + pad('end', 9) + pad('gap', 5) + pad('gRef', 5) + pad('pool+', 6) + pad('poSl', 5) + pad('fin+', 6) + pad('late', 8) + pad('noR', 5) + pad('idleP', 6) + pad('idlePO', 7) + pad('wait', 5) + pad('tChg', 5) + pad('cChg', 5) + pad('net', 4) + pad('brk', 4);
  const row = r => { const m = r.m || {}; return r.id.slice(0, 21).padEnd(22) + pad(r.teams, 6) + pad(r.courts, 3) + pad(r.days, 2) + pad(((r.buildMs || 0) / 1000).toFixed(1), 7) + pad(r.fails.length ? Object.values(r.counts).reduce((a, x) => a + x, 0) : '', 5) + pad(m.end, 9) + pad(m.gap, 5) + pad(m.gapRef, 5) + pad(m.poolGap, 6) + pad(m.poSlack, 5) + pad(m.finGap, 6) + pad(m.lateN ? m.lateN + '/' + m.lateMin : '', 8) + pad((m.noRefPool || 0) + (m.noRefPO || 0), 5) + pad(m.idlePool, 6) + pad(m.idlePO, 7) + pad(m.poWaitMax, 5) + pad(m.teamChg, 5) + pad(m.catChg, 5) + pad(m.netChg, 4) + pad(m.breaks, 4); };
  const show = all ? rs : rs.filter(r => r.fails.length).concat(rs.filter(r => !r.fails.length && r.m && r.m.gap !== undefined).sort((a, b) => b.m.gap - a.m.gap).slice(0, 25));
  console.log('\n' + head); show.forEach(r => console.log(row(r)));
  console.log('(gap/gRef/pool+/poSl/fin+ in minutes of opening time: end vs lower bound, same with the referee bound, pool phase vs its bound, playoff time beyond the bracket path, finals vs their bound; late = matches after closing/minutes; noR = matches without referee; idleP/idlePO = court-minutes idle while a pool/playoff match could start; wait = longest wait of a playoff match with a free court)');
  const fl = rs.filter(r => r.fails.length); if (fl.length){ console.log('\nFAILURES'); fl.forEach(r => { console.log('  ' + r.id + '  ' + Object.entries(r.counts).map(([k, v]) => k + 'x' + v).join(' ') + '  [' + (r.desc || '') + ']'); r.fails.slice(0, 6).forEach(f => console.log('      ' + f.rule + ': ' + f.detail)); }); }
}
function printSummary(s, wall, file){
  console.log(`\n${s.scenarios} scenarios, ${s.failed} with a hard-rule failure${s.failed ? ': ' + Object.entries(s.byRule).map(([k, v]) => k + ' ' + v.scenarios + ' sc/' + v.n).join(', ') : ''}`);
  console.log(`gap to lower bound: sum ${s.gapSum} min, median ${s.gapMed}, p90 ${s.gapP90} | finals gap ${s.finGapSum}, consolation final apart from the main final ${s.finApart} min | after closing: ${s.lateScen} scenarios, ${s.lateMin} min | no referee: pool ${s.noRefPool} (${s.noRefAvoid} while a team of the category was free), playoffs ${s.noRefPO} | uneven referee duties ${s.refUneven}`);
  console.log(`idle court-min with a match ready: pool ${s.idlePool}, playoffs ${s.idlePO}; playoff waits >= 15 min ${s.poWaits} (${s.poWaitsWave} in a later wave of their round, ${s.poWaitsTogether} to start together with their round, ${s.poWaitsAligned} consolation matches waiting for the main round before them) | changes: team courts ${s.teamChg}, categories ${s.catChg}, nets ${s.netChg} | long breaks ${s.breaks} | off preferred courts ${s.prefOver}`);
  console.log(`build: total ${(s.buildMsSum / 1000).toFixed(0)} s, p90 ${(s.buildMsP90 / 1000).toFixed(1)} s, max ${(s.buildMsMax / 1000).toFixed(1)} s | wall ${wall} s | ${file}`);
  if (s.ops && Object.keys(s.ops).length > 1) console.log(`after-build operations: ${s.buildFailed} scenarios break a rule in the build itself, ${s.opsFailed} break one more in an operation | ` + Object.entries(s.ops).filter(([k]) => k !== 'notes').map(([k, v]) => `${k} ${v.fails}/${v.run}`).join(', ') + ` (failed/run) | playoffs rebuilt alone differ from the build: ${s.ops.notes.poRebuildDiffers}`);
}

async function selftest(){
  const { chromium } = require('playwright'), b = await chromium.launch(), ctx = await b.newContext(); await ctx.addInitScript(pageFreeze);
  const p = await ctx.newPage(); await p.goto('file://' + path.join(ROOT, 'index.html')); await p.waitForTimeout(500); await p.evaluate(`(${pageBench.toString()})()`);
  const spec = Object.assign({ seed: 7, validate: OPT.validate }, NAMED.find(s => s.id === 'a-cons-8-8-third')), r = await p.evaluate(sp => BENCH.selftest(sp), spec); await b.close();
  r.forEach(x => console.log((x.ok ? 'ok  ' : 'MISS') + ' ' + x.mutation.padEnd(16) + ' fired: ' + x.fired.join(' ') + (x.vdiff ? x.vdiff.length ? ' | schedViolations() differs: ' + x.vdiff.map(d => d.rule + ' ' + d.bench + '/' + d.app).join(', ') : ' | schedViolations() agrees' : '')));
  const bad = r.filter(x => !x.ok); console.log(bad.length ? bad.length + ' mutation(s) not caught' : 'every mutation caught, the clean schedule passes'); if (bad.length) process.exitCode = 1;
}
/* ---------------------------------------------------------------- compare two runs */
/* The owner's order of priorities (Rayan, 13 Dec. 2026): hard rules, minutes past closing, the end of the day, the finals, a referee for
   every match, court changes, fair breaks. The number of late matches only breaks a tie after the minutes. */
const KEY = r => { const m = r.m || {}; return [r.fails.length ? Object.values(r.counts).reduce((a, x) => a + x, 0) : 0, m.lateMin || 0, m.lateN || 0, m.endW ?? 1e9, m.finGap || 0, (m.noRefPool || 0) + (m.noRefPO || 0), (m.teamChg || 0) + (m.catChg || 0), m.breaks || 0]; };
const KEYN = ['fails', 'lateMin', 'lateN', 'end', 'finGap', 'noRef', 'changes', 'breaks'];
function compare(fa, fb){
  const A = JSON.parse(fs.readFileSync(fa, 'utf8')), B = JSON.parse(fs.readFileSync(fb, 'utf8')), ia = new Map(A.scenarios.map(r => [r.id, r])), out = { better: [], worse: [], same: [] };
  B.scenarios.forEach(b => { const a = ia.get(b.id); if (!a) return; const ka = KEY(a), kb = KEY(b), i = ka.findIndex((x, k) => x !== kb[k]);
    const d = KEYN.map((n, k) => kb[k] - ka[k]).map((x, k) => x ? KEYN[k] + (x > 0 ? '+' : '') + x : '').filter(Boolean).join(' ');
    (i < 0 ? out.same : kb[i] < ka[i] ? out.better : out.worse).push({ id: b.id, d, why: i >= 0 ? KEYN[i] : '', build: ((b.buildMs || 0) - (a.buildMs || 0)) }); });
  console.log(`${path.basename(fa)} -> ${path.basename(fb)}: ${out.better.length} better, ${out.worse.length} worse, ${out.same.length} same (first difference in: hard fails, minutes after closing, matches after closing, end, finals, referees, changes, breaks)`);
  for (const k of ['worse', 'better']){ if (!out[k].length) continue; console.log('\n' + k.toUpperCase()); out[k].sort((x, y) => KEYN.indexOf(x.why) - KEYN.indexOf(y.why)).forEach(x => console.log('  ' + x.id.padEnd(24) + ' [' + x.why + '] ' + x.d + (Math.abs(x.build) > 2000 ? '  build ' + (x.build > 0 ? '+' : '') + (x.build / 1000).toFixed(1) + 's' : ''))); }
  const common = new Set(B.scenarios.filter(b => ia.has(b.id)).map(b => b.id)), sa = summarize(A.scenarios.filter(r => common.has(r.id))), sb = summarize(B.scenarios.filter(r => common.has(r.id)));
  console.log('\n' + common.size + ' scenarios in both runs' + (common.size < Math.max(A.scenarios.length, B.scenarios.length) ? ' (the totals below count only those)' : ''));
  const keys = ['failed', 'gapSum', 'gapMed', 'gapP90', 'finGapSum', 'finApart', 'lateScen', 'lateMin', 'noRefPool', 'noRefPO', 'noRefAvoid', 'refUneven', 'idlePool', 'idlePO', 'poWaits', 'poWaitsWave', 'poWaitsTogether', 'poWaitsAligned', 'teamChg', 'catChg', 'netChg', 'breaks', 'prefOver', 'buildMsSum', 'buildMsMax'];
  console.log('\ntotals: ' + keys.map(k => k + ' ' + sa[k] + '->' + sb[k]).join(', '));
  const rules = new Set([...Object.keys(sa.byRule || {}), ...Object.keys(sb.byRule || {})]); if (rules.size) console.log('hard rules (scenarios): ' + [...rules].map(k => k + ' ' + ((sa.byRule[k] || {}).scenarios || 0) + '->' + ((sb.byRule[k] || {}).scenarios || 0)).join(', '));
  /* hard-rule counts, rule by rule and scenario by scenario (the totals above can hide a +1 here and a -1 there) */
  const cntDiff = []; B.scenarios.forEach(b => { const a = ia.get(b.id); if (!a) return; const ks = new Set([...Object.keys(a.counts || {}), ...Object.keys(b.counts || {})]), d = [...ks].filter(k => k !== 'SLOW' && ((a.counts || {})[k] || 0) !== ((b.counts || {})[k] || 0)); if (d.length) cntDiff.push(b.id + ' [' + d.map(k => k + ' ' + ((a.counts || {})[k] || 0) + '->' + ((b.counts || {})[k] || 0)).join(', ') + ']'); });
  console.log('hard-rule counts: ' + (cntDiff.length ? cntDiff.length + ' scenarios differ' : 'the same in every scenario')); cntDiff.slice(0, 40).forEach(x => console.log('  ' + x));
  /* every measure of the checker (not only the ones ranked above) */
  const mDiff = []; B.scenarios.forEach(b => { const a = ia.get(b.id); if (!a) return; const ma = a.m || {}, mb = b.m || {}, d = [...new Set([...Object.keys(ma), ...Object.keys(mb)])].filter(k => JSON.stringify(ma[k]) !== JSON.stringify(mb[k])); if (d.length) mDiff.push(b.id + ' [' + d.slice(0, 8).join(', ') + ']'); });
  console.log('measures: ' + (mDiff.length ? mDiff.length + ' scenarios differ' : 'the same in every scenario')); mDiff.slice(0, 40).forEach(x => console.log('  ' + x));
  /* fingerprints: the schedule itself, after the build and after each operation */
  const fpDiff = [], noFp = [A, B].filter(X => !X.scenarios.some(r => r.fp)), verOf = X => fpvOf(X) + (X.fpv ? '' : ' (not stamped: told by its operations)'), mixed = !noFp.length && fpvOf(A) !== fpvOf(B); let fpN = 0;
  if (mixed){ console.log('fingerprints: NOT COMPARABLE. ' + path.basename(fa) + ' holds fingerprint version ' + verOf(A) + ', ' + path.basename(fb) + ' version ' + verOf(B) + ': they do not describe a schedule with the same fields, so every scenario would look different. Run the older code again with this tests/stress.js.'); process.exitCode = 2; if (has('--same')) console.log('NOT THE SAME: the fingerprints could not be compared'); return; }
  B.scenarios.forEach(b => { const a = ia.get(b.id); if (!a || !a.fp || !b.fp) return; fpN++; const d = [...new Set([...Object.keys(a.fp), ...Object.keys(b.fp)])].filter(k => a.fp[k] !== b.fp[k]); if (d.length) fpDiff.push(b.id + ' [' + d.join(', ') + ']'); });
  if (noFp.length) console.log('fingerprints: none recorded in ' + noFp.map(X => X.label).join(' and ') + ' (made before the fingerprints existed)');
  else { console.log('fingerprints: ' + (fpDiff.length ? fpDiff.length + ' of ' + fpN + ' scenarios differ (build = the schedule as generated, else the operation)' : 'identical in all ' + fpN + ' scenarios, after the build and after every operation')); fpDiff.slice(0, 60).forEach(x => console.log('  ' + x)); }
  const pct = sa.buildMsSum ? (sb.buildMsSum - sa.buildMsSum) / sa.buildMsSum * 100 : 0, one = id => { const a = ia.get(id), b = B.scenarios.find(r => r.id === id); return a && b ? id + ' ' + ((a.buildMs || 0) / 1000).toFixed(2) + '->' + ((b.buildMs || 0) / 1000).toFixed(2) + ' s' : ''; };
  console.log('build time: total ' + (sa.buildMsSum / 1000).toFixed(1) + '->' + (sb.buildMsSum / 1000).toFixed(1) + ' s (' + (pct >= 0 ? '+' : '') + pct.toFixed(1) + ' %) | ' + ['vrs-test1', 'vrs-testx', 'vrs-facile1'].map(one).filter(Boolean).join(', '));
  if (has('--same')){ const bad = cntDiff.length + mDiff.length + fpDiff.length + noFp.length + (!has('--subset') && common.size < Math.max(A.scenarios.length, B.scenarios.length) ? 1 : 0);
    console.log(bad ? 'NOT THE SAME: see above' : 'SAME: every scenario has the same hard-rule counts, measures and fingerprints'); if (bad) process.exitCode = 1; }
}

if (require.main === module){
  if (has('--compare')){ const i = argv.indexOf('--compare'); compare(argv[i + 1], argv[i + 2]); }
  else if (has('--selftest')) selftest().catch(e => { console.error(e); process.exit(1); });
  else bench().catch(e => { console.error(e); process.exit(1); });
}
module.exports = { NAMED, genRandom };
