/* Sideout · js/sched/referees.js
   Layer 5: who referees.

   For:      sharing the refereeing fairly among the teams of a pool or a category, and finding the referee of a playoff match.
   Offers:   pool matches: evenRefs (duties move from the teams that referee the most to those that referee the least), pairRefs (two
             neighbouring courts share one referee team); playoffs: bracketTokens and pickBracketRef (while a bracket is being placed),
             refBracketFixed (a bracket whose times are set); fillMissingRefs (matches left without a referee).
   Uses:     contract.js (refCap), pools-model.js, calendar.js (overlap, tooEarly), model.js (S, refBad, maybeIn).
   Does not: choose a time or a court.
   Known limit, for the pass on the objective and the referees: the first referee of a pool match is not picked here yet. It is drawn
   inside the two pool placers (packPools and packTape of place-pools.js, twice the same way), and a third way by placeFree (edits.js)
   for the matches it places after the build; adjustPlan (edits.js) takes a referee off with its own test of who is busy. */

/* How many duties the evening-out may move in one group of teams before it stops: a guard against a loop that never ends. The
   reason for this value was not recorded. */
const LEVEL_GUARD = 300;

/* 18.23 (Chris, 7 Dec.: "avoid teams that referee 3 games while others referee 1"). After the first draw, duties move from the teams
   that referee the most to the teams that referee the least: inside each pool first, then inside the category, one duty at a time or
   along a chain (A hands a match to B, B hands one to C). Never to a team that plays or referees at that time; among the teams that
   can take a duty, the one that plays just before or after (it stays at its court) and has no other duty beside it. */
function evenRefs(placed, slots, divs) {
  const playAt = {};
  const refAt = {};
  const by = {};
  placed.forEach(x => {
    [x.h, x.a].forEach(t => (playAt[t] = playAt[t] || new Set()).add(x.s));
    if (x.ref) {
      (refAt[x.ref] = refAt[x.ref] || new Set()).add(x.s);
      (by[x.ref] = by[x.ref] || []).push(x);
    }
  });
  const n = t => (by[t] || []).length;
  const has = (o, t, s) => !!(o[t] && o[t].has(s));
  const can = (t, x) => !has(playAt, t, x.s) && !has(refAt, t, x.s) && !tooEarly(t, slots[x.s].t, true);
  const suits = (t, x) =>
    (has(playAt, t, x.s - 1) ? 4 : 0) + (has(playAt, t, x.s + 1) ? 3 : 0) - (has(refAt, t, x.s - 1) || has(refAt, t, x.s + 1) ? 5 : 0);
  const move = (x, to) => {
    const from = x.ref;
    by[from].splice(by[from].indexOf(x), 1);
    refAt[from].delete(x.s);
    x.ref = to;
    (by[to] = by[to] || []).push(x);
    (refAt[to] = refAt[to] || new Set()).add(x.s);
  };
  const level = (teams, mine) => {
    if (teams.length < 2) return;
    for (let guard = 0; guard < LEVEL_GUARD; guard++) {
      const cnt = teams.map(n);
      if (Math.max(...cnt) - Math.min(...cnt) < 2) return;
      let moved = false;
      for (const src of teams.slice().sort((a, b) => n(b) - n(a))) {
        if (n(src) - Math.min(...cnt) < 2) break;
        /* shortest chain from this team to a team with at least 2 duties fewer */
        const prev = new Map([[src, null]]);
        const q = [src];
        let end = null;
        while (q.length && !end) {
          const a = q.shift();
          const opts = [];
          for (const x of by[a] || []) {
            if (!mine(x)) continue;
            for (const b of teams) if (!prev.has(b) && can(b, x)) opts.push({ b, x, f: suits(b, x) });
          }
          opts.sort((u, v) => v.f - u.f);
          for (const o of opts) {
            if (prev.has(o.b)) continue;
            prev.set(o.b, { a, x: o.x });
            if (n(o.b) <= n(src) - 2) {
              end = o.b;
              break;
            }
            q.push(o.b);
          }
        }
        if (!end) continue;
        const steps = [];
        for (let b = end; prev.get(b); b = prev.get(b).a) steps.push([prev.get(b).x, b]);
        steps.forEach(([x, to]) => move(x, to));
        moved = true;
        break;
      }
      if (!moved) return;
    }
  };
  divs.forEach(d => {
    const ps = d.pools.filter(p => !isSwiss(d, p) && p.teams.length >= 2);
    ps.forEach(p => {
      const pk = d.id + '/' + p.id;
      level(p.teams, x => x.pk === pk);
    });
    if (ps.length > 1)
      level(
        ps.flatMap(p => p.teams),
        x => x.div === d.id
      );
  });
}

/* JF (12 Dec.: « quand je configure qu'une équipe arbitre 2 matchs en même temps, ça ne le fait pas à l'horaire »): the referee
   setting was only a limit used when teams run short. With « Each team takes 2 courts » (Rayan), the pool matches of a category
   played at the same time on neighbouring courts share one referee team, so the other teams get a break. */
function pairRefs(ev, ms) {
  const cap = Math.max(2, refCap(ev));
  const by = {};
  const cn = m => courtNo(m.court);
  ms.filter(m => m.stage === 'pool' && m.ref).forEach(m => {
    const k = m.start + '|' + m.div;
    (by[k] = by[k] || []).push(m);
  });
  const tot = {};
  ms.forEach(m => {
    if (m.stage === 'pool' && m.ref) tot[m.ref] = (tot[m.ref] || 0) + 1;
  });
  Object.keys(by)
    .sort()
    .forEach(k => {
      const l = by[k].sort((a, b) => cn(a) - cn(b));
      const use = {};
      l.forEach(m => {
        use[m.ref] = (use[m.ref] || 0) + 1;
      });
      for (let i = 0; i + 1 < l.length; i++) {
        const a = l[i];
        const b = l[i + 1];
        if (a.ref === b.ref || cn(b) - cn(a) !== 1) continue; /* neighbouring courts only */
        const ov = (x, y) => x.start < mEnd(y) && y.start < mEnd(x);
        const free = t =>
          use[t] < cap && !ms.some(x => x !== a && x !== b && [x.home, x.away, x.ref].includes(t) && (ov(x, a) || ov(x, b)));
        /* the team that refereed least so far keeps both, if it is free during both */
        const ok = [a.ref, b.ref].filter(free).sort((x, y) => tot[x] - tot[y]);
        if (!ok.length) continue;
        i++;
        const keep = ok[0];
        const other = keep === a.ref ? b : a;
        use[other.ref]--;
        tot[other.ref]--;
        other.ref = keep;
        use[keep]++;
        tot[keep]++;
      }
    });
}

/* Who can referee a bracket match: one token per team-to-be (seed, pool rank that is out, winner/loser of a match). */
function bracketTokens(div, queue, t0) {
  const tok = new Map();
  const mk = () => ({ ready: t0, busy: 0, refs: 0 });
  if (poOverall(div)) div.teams.forEach((_, i) => tok.set('#' + (i + 1), mk()));
  else {
    /* a pool rank that goes to a bracket is the same team as one of the '@' seeds: only the ranks that are out can referee by name */
    const { qm, qc } = poQuotas(div);
    div.pools.forEach((p, pi) =>
      p.teams.forEach((_, i) => {
        if (i + 1 > (qm[pi] || 0) + (qc[pi] || 0)) tok.set(p.id + (i + 1), mk());
      })
    );
  }
  queue.forEach(m =>
    [m.hs, m.as].forEach(sp => {
      if (sp && sp[0] === '@' && !tok.has(sp)) tok.set(sp, mk());
    })
  );
  /* seeds with a bye: they referee round 1 */
  const byeSeeds = new Set(
    queue
      .filter(m => m.round > 1)
      .flatMap(m => [m.hs, m.as])
      .filter(sp => sp && !/^[WL]:/.test(sp))
  );
  /* the team that waits for the winner of a match should not referee it (it would referee the match that picks its next opponent) */
  const nextOpp = {};
  queue.forEach(n =>
    [
      [n.hs, n.as],
      [n.as, n.hs]
    ].forEach(([x, o]) => {
      if (/^W:/.test(x || '')) nextOpp[x.slice(2)] = o;
    })
  );
  return { tok, byeSeeds, nextOpp };
}

/* How pickBracketRef ranks the seats free to referee a playoff match (the highest total referees), in points:
     nextOpp  -80  the seat that plays the winner of this very match: last choice (it would referee its next opponent; when it is
                   picked all the same the match is marked refCoi and the pages say so);
     waits    -45  a seat whose own match of the round would wait for it (Chris: a team that still has to play in the round referees
                   only when nobody else can);
     duty     -10  for each match the seat already referees (duties shared equally, Chris);
     loser    +30  a team just eliminated (it is free for good);
     bye      +50  in the first round, a team that has a bye (it is waiting anyway);
     luck       2  times a random draw of the build, so that equal seats do not always fall the same way.
   Who asked for each rule is above; the sizes of the numbers were never recorded. They are the playoff referees' own ranking, apart
   from objective.js: the pass on the objective and the referees gives it one home. */
const REF_PICK = { nextOpp: 80, waits: 45, duty: 10, loser: 30, bye: 50, luck: 2 };

function pickBracketRef(K, m, st, end, R) {
  const { tok, byeSeeds, nextOpp } = K;
  let ref = null;
  let bs = -Infinity;
  tok.forEach((v, k) => {
    if (k === m.hs || k === m.as || v.ready > st || v.busy > st || (K.skip && K.skip.has(k))) return;
    /* K.wait: its own match of the round would wait for it */
    const sc =
      (nextOpp[m.id] === k ? -REF_PICK.nextOpp : 0) +
      R() * REF_PICK.luck -
      v.refs * REF_PICK.duty +
      (k.startsWith('L:') ? REF_PICK.loser : 0) +
      (m.round === 1 && byeSeeds.has(k) ? REF_PICK.bye : 0) -
      (K.wait && K.wait.has(k) ? REF_PICK.waits : 0);
    if (sc > bs) {
      bs = sc;
      ref = k;
    }
  });
  m.refSpec = ref;
  m.refCoi = !!ref && nextOpp[m.id] === ref;
  if (ref) {
    const v = tok.get(ref);
    v.refs++;
    v.busy = Math.max(v.busy, end);
  }
  tok.delete(m.hs);
  tok.delete(m.as);
  tok.set('W:' + m.id, { ready: end, busy: 0, refs: 0 });
  tok.set('L:' + m.id, { ready: end, busy: 0, refs: 0 });
}

/* Referees for a bracket whose matches already have their times (redrawn in place). */
function refBracketFixed(div, queue, R) {
  const q = queue.slice().sort((a, b) => a.start - b.start || courtNo(a.court) - courtNo(b.court));
  const K = bracketTokens(div, q, -Infinity);
  q.forEach(m => {
    m.ref = null;
    m.refManual = false;
    K.skip = new Set(q.filter(x => x !== m && overlap(x, m)).flatMap(x => [x.hs, x.as])); /* plays on another court at that time */
    pickBracketRef(K, m, m.start, mEnd(m), R);
  });
}

/* Fill referees for matches that have none (after manual moves or old data). */
function fillMissingRefs(ev) {
  syncBrackets();
  let n = 0;
  const ms = S.matches.filter(m => m.ev === ev.id);
  ms.filter(noRefM)
    .filter(m => !(m.swiss && !m.home))
    .forEach(m => {
      if (refBad(m)) {
        m.ref = null;
        m.refSpec = null;
      }
      const div = divOf(m);
      if (!div) return;
      const same = ms.filter(x => x.id !== m.id && overlap(x, m));
      const cap = refCap(ev);
      const refsNow = t => same.filter(x => x.ref === t).length;
      const busyT = new Set([...same.flatMap(x => [x.home, x.away]).filter(Boolean), ...div.teams.filter(t => refsNow(t) >= cap)]);
      const busyS = new Set(same.flatMap(x => [x.hs, x.as, x.refSpec]).filter(Boolean));
      [m.home, m.away].forEach(t => t && busyT.add(t));
      const pool = div.pools.find(p => p.id === m.pool);
      /* playoffs: the referees stay in the category (Rayan, Dec 9) */
      const evT =
        m.stage !== 'pool'
          ? []
          : evById(m.ev)
              .divs.flatMap(d => d.teams)
              .filter(t => !busyT.has(t) && !same.some(x => x.home === t || x.away === t || refsNow(t) >= cap));
      const cands = [...new Set([...(pool ? pool.teams : []), ...div.teams, ...evT])].filter(
        t => !busyT.has(t) && !maybeIn(m).has(t) && !tooEarly(t, m.start, true)
      );
      if (cands.length) {
        const cnt = t => ms.filter(x => x.ref === t).length;
        const free = cands.filter(t => !refsNow(t)); /* a team already refereeing at this time only as a last resort */
        /* 18.46 (Rayan: "if needed, the referees can come from the other categories"): only if needed. A team of the pool first, then of
         the category, then of another category; among equals, the one with the fewest duties. (It used to take the fewest duties
         of the whole tournament, so another category could referee while a team of the pool was free.) */
        const tier = t => (pool && pool.teams.includes(t) ? 0 : div.teams.includes(t) ? 1 : 2);
        m.ref = (free.length ? free : cands).sort((a, b) => tier(a) - tier(b) || cnt(a) - cnt(b))[0];
        m.refDouble = !free.length;
        n++;
        return;
      }
      if (m.stage !== 'pool') {
        const prior = ms
          .filter(x => x.div === m.div && x.stage !== 'pool' && mEnd(x) <= m.start)
          .map(x => 'L:' + x.id)
          .filter(sp => !busyS.has(sp) && sp !== m.hs && sp !== m.as);
        if (prior.length) {
          m.refSpec = prior[prior.length - 1];
          n++;
        }
      }
    });
  syncBrackets();
  return n;
}
