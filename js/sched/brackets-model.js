/* Sideout · js/sched/brackets-model.js
   Layer 2: what a category's playoffs ARE, before anything has a time or a court.

   For:      the brackets: their shape (rounds, byes), the seats of each match (a pool rank, the winner or loser of a match), the format
             and the length of each round, and the matches promised to every team.
   Offers:   bracketShape, leftOf, roundKey, rKey; rFmt, fmtForRound, fmtMinutes, isB3, roundMin; poSeeds, tierRank; consSeeds and
             bracketsOf (the brackets a category has: their matches made new, not placed, in the order they are placed); mkBracket
             (one bracket; outside this file only the bench calls it); guarantee.
   Inside:   seedOrder (who meets whom in the first round), FMT_MIN (the length of a format nobody gave a length to).
   Uses:     contract.js (mkMatch, evOfDiv, b3Of), pools-model.js (the playoff shares, Swiss rounds), utils.js (clamp), model.js
             (formats, standings).
   Does not: place a match or pick a referee (place-playoffs.js, referees.js). */

function seedOrder(N) {
  let a = [0, 1];
  while (a.length < N) {
    const L = a.length * 2;
    const n = [];
    a.forEach(x => n.push(x, L - 1 - x));
    a = n;
  }
  return a;
}

const leftOf = label => {
  const m = /^(R(\d+)|QF|SF|F)/.exec(label || '');
  return !m ? 2 : m[1] === 'F' ? 2 : m[1] === 'SF' ? 4 : m[1] === 'QF' ? 8 : +m[2];
};

/* The round of a bracket by the teams left in it: final, semi-finals, quarter-finals, earlier (the keys of d.rfmt and d.rdur). */
const roundKey = left => (left === 2 ? 'f' : left === 4 ? 'sf' : left === 8 ? 'qf' : 'early');

/* The rounds of a bracket of N teams, first to last: matches in each and teams left. The first round plays only what the byes leave. */
function bracketShape(N) {
  const out = [];
  if (N < 2) return out;
  let P = 1;
  while (P < N) P *= 2;
  out.push({ m: N === P ? N / 2 : N - P / 2, left: P });
  for (let k = P / 2; k >= 2; k /= 2) out.push({ m: k / 2, left: k });
  return out;
}

const rKey = (stage, label) => (stage === 'cons' ? 'cons' : label === 'B' ? 'f' : roundKey(leftOf(label)));

/* The format of a playoff round; a round with no format of its own plays the final's (review of 18.63: the path and the matches read the
   same). */
const rFmt = (d, k) => (d.rfmt || {})[k] || (d.rfmt || {}).f || d.fmt;

/* a quarter-final with no format of its own plays the earlier rounds' format before the final's */
function fmtForRound(div, stage, left) {
  const k = stage === 'cons' ? 'cons' : roundKey(left);
  return k === 'qf' ? (div.rfmt || {}).qf || rFmt(div, 'early') : rFmt(div, k);
}

/* The length of a match when nobody typed one, from its format, at about one minute per point: a fixed number of sets lasts the
   sum of its sets' points (2 sets to 21: 40 min after rounding), one set its points (25: 25 min, Chris), a best of 3 about 2.4 sets
   of its first set's points (to 25: 60 min, Chris's « 2 de 3 = 1 h »), a best of 5 about 4 sets. Rounded to 5 minutes, never under
   10 minutes (20 for a best of 3 or 5). Only « 25 points = 25 min » and « best of 3 = 1 h » were asked for (Chris); the reason for
   the other numbers was not recorded. */
const FMT_MIN = { step: 5, least: 10, leastBestOf: 20, setsBestOf3: 2.4, setsBestOf5: 4 };

function fmtMinutes(fk) {
  const f = F(fk);
  const { step, least, leastBestOf } = FMT_MIN;
  if (f.fixed) return Math.max(least, Math.round(f.to.reduce((a, x) => a + x, 0) / step) * step);
  if (f.bestOf === 1) return Math.max(least, Math.round(f.to[0] / step) * step);
  return Math.max(leastBestOf, Math.round((f.to[0] * (f.bestOf === 3 ? FMT_MIN.setsBestOf3 : FMT_MIN.setsBestOf5)) / step) * step);
}

const isB3 = fk => {
  const f = F(fk);
  return !!f && !f.fixed && f.bestOf === 3;
};

/* 18.33: a playoff round lasts, in this order: the length typed for that round of that category; the tournament's length for a
   best of 3 (ev.b3Min, 0 or absent = by the format, as before 18.33); else the length of its format.
   Known limit, for the pass on the playoffs: the format is worked out here a second time, as rFmt does (the round's own, else the
   final's), not as fmtForRound does. A quarter-final with no format of its own therefore PLAYS the earlier rounds' format
   (fmtForRound) and is TIMED with the final's. Only a category saved before the quarter-finals had their own format is concerned
   (the app now writes one for every round). Left as found: making them agree changes the length of those quarter-finals. */
const roundMin = (d, k) => {
  const fk = (d.rfmt || {})[k] || (d.rfmt || {}).f || d.fmt;
  return clamp(+(d.rdur || {})[k] || (isB3(fk) && b3Of(evOfDiv(d))) || fmtMinutes(fk), 5, 240);
};

function poSeeds(d, stage) {
  const nT = d.teams.length;
  if (d.poMode === 'overall') {
    const from = stage === 'main' ? 1 : (d.advAll || 0) + 1;
    const n = stage === 'main' ? d.advAll : d.consAll || 0;
    return Array.from({ length: Math.max(0, Math.min(n, nT - from + 1)) }, (_, i) => '#' + (from + i));
  }
  // teams of the same pool rank are compared with each other (results per game) to decide who is seed 1, 2, 3…
  const { qm, qc } = poQuotas(d);
  const q = stage === 'main' ? qm : qc;
  const out = [];
  const mx = Math.max(0, ...q);
  const tag = stage === 'main' ? 'm' : 'c';
  for (let r = 1; r <= mx; r++) {
    const n = q.filter(x => x >= r).length;
    for (let k = 1; k <= n; k++) out.push('@' + tag + r + '.' + k);
  }
  return out;
}

function tierRank(ev, div, tag, r) {
  const { qm, qc } = poQuotas(div);
  const q = tag === 'm' ? qm : qc;
  const base = tag === 'm' ? div.pools.map(() => 0) : qm;
  const pools = div.pools.map((p, i) => [p, i]).filter(([, i]) => q[i] >= r);
  if (!pools.length || !pools.every(([p]) => poolDone(ev.id, p.id, div.id))) return null;
  const avg = (x, v) => (x.mp ? v / x.mp : 0);
  const rows = pools
    .map(([p, i]) => {
      const st = table(
        S.matches.filter(m => m.ev === ev.id && m.div === div.id && m.pool === p.id && m.stage === 'pool'),
        p.teams,
        div
      );
      return Object.assign({}, st[base[i] + r - 1], { pi: i });
    })
    .filter(x => x.t);
  return rows
    .sort(
      (a, b) =>
        avg(b, b.mpts) - avg(a, a.mpts) ||
        avg(b, b.sw - b.sl) - avg(a, a.sw - a.sl) ||
        avg(b, b.pw - b.pl) - avg(a, a.pw - a.pl) ||
        a.pi - b.pi
    )
    .map(x => x.t);
}

function mkBracket(ev, div, stage, seeds) {
  const n = seeds.length;
  const out = [];
  if (n < 2) return out;
  const size = bracketShape(n)[0].left;
  const order = seedOrder(size);
  let pairs = [];
  for (let i = 0; i < size; i += 2) {
    const a = order[i];
    const b = order[i + 1];
    pairs.push([seeds[a], b < n ? seeds[b] : null]);
  }
  let left = size;
  let round = 1;
  while (pairs.length) {
    const real = pairs.filter(p => p[1]).length;
    let idx = 0;
    const base = left === 2 ? 'F' : left === 4 ? 'SF' : left === 8 ? 'QF' : 'R' + left;
    const specs = pairs.map(([x, y]) => {
      if (!y) return x;
      const m = mkMatch({
        ev: ev.id,
        div: div.id,
        stage,
        round,
        label: base + (real > 1 ? (base[0] === 'R' ? '-' : '') + ++idx : ''),
        hs: x,
        as: y,
        fmt: fmtForRound(div, stage, left)
      });
      out.push(m);
      return 'W:' + m.id;
    });
    if (specs.length === 1) {
      // optional match for 3rd place between the two semifinal losers
      const fin = out[out.length - 1];
      if (stage === 'main' && div.third && fin && fin.label === 'F' && /^W:/.test(fin.hs || '') && /^W:/.test(fin.as || ''))
        out.push(
          mkMatch({
            ev: ev.id,
            div: div.id,
            stage,
            round,
            label: 'B',
            hs: 'L:' + fin.hs.slice(2),
            as: 'L:' + fin.as.slice(2),
            fmt: fmtForRound(div, stage, 2)
          })
        );
      break;
    }
    pairs = [];
    for (let i = 0; i < specs.length; i += 2) pairs.push([specs[i], specs[i + 1]]);
    left /= 2;
    round++;
  }
  return out;
}

/* Which brackets a category has: always the main one; a consolation when at least 2 teams go to it. consSeeds: the seats of the
   consolation (none when there is no consolation). bracketsOf: the matches of both, made new and not placed, in the order they are
   placed: round by round, the main bracket first. The one place that says it, for the playoff placer, for the bracket drawn again
   when a team is absent and for the check of the hard rules. */
const consSeeds = d => ((d.consAll || 0) > 1 ? poSeeds(d, 'cons') : []);

function bracketsOf(ev, d) {
  const main = mkBracket(ev, d, 'main', poSeeds(d, 'main'));
  const cons = mkBracket(ev, d, 'cons', consSeeds(d));
  return [...main, ...cons].sort((a, b) => a.round - b.round || (a.stage === 'main' ? -1 : 1));
}

function guarantee(d) {
  if (!d.pools.length) return null;
  const nT = d.teams.length;
  const ov = d.poMode === 'overall';
  // a rank plays at least one playoff game if it lands in a bracket of 2 teams or more
  let inBr;
  if (ov) {
    const m = Math.min(nT, d.advAll || 0);
    const c = Math.min(Math.max(0, nT - m), d.consAll || 0);
    inBr = r => (r <= m && m >= 2) || (r > m && r <= m + c && c >= 2);
  } else {
    const { qm, qc } = poQuotas(d);
    const mS = qm.reduce((a, x) => a + x, 0);
    const cS = qc.reduce((a, x) => a + x, 0);
    inBr = (r, pi) => (r <= qm[pi] && mS >= 2) || (r > qm[pi] && r <= qm[pi] + qc[pi] && cS >= 2);
  }
  let low = Infinity;
  let every = true;
  d.pools.forEach(p => {
    const c = {};
    if (isSwiss(d, p)) {
      const R = swissRounds(d, p);
      p.teams.forEach(t => (c[t] = p.teams.length % 2 ? R - 1 : R));
    } else
      poolMatches(d, p).forEach(([a, b]) => {
        c[a] = (c[a] || 0) + 1;
        c[b] = (c[b] || 0) + 1;
      });
    const pi = d.pools.indexOf(p);
    const all = ov
      ? Array.from({ length: nT }, (_, i) => i + 1).every(r => inBr(r))
      : Array.from({ length: p.teams.length }, (_, i) => i + 1).every(r => inBr(r, pi));
    if (!all) every = false;
    p.teams.forEach(t => {
      const g = (c[t] || 0) + (all ? 1 : 0);
      if (g < low) low = g;
    });
  });
  return { low, everyoneInPlayoffs: every };
}
