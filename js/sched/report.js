/* Sideout · js/sched/report.js
   Layer 11: what the organizer is told about the schedule he has.

   For:      the checks shown on the schedule page, worked out on the real schedule (after manual moves too).
   Offers:   fairness (teams that play too many in a row, referee too much or too little, wait too long), netShort (« Never change
             nets » asked with more net heights than courts).
   Uses:     contract.js (maxPlay, netMode, refCap), calendar.js, objective.js (breakRuns), utils.js (midnight), model.js.
   Does not: change anything, and writes no text: the pages (js/tournament.js, js/organizer.js) turn these lists into sentences. */

/* Rule check on the actual schedule (after manual moves too). A break = a time slot where the team neither plays nor referees. */
function fairness(ev) {
  const out = [];
  const cap = refCap(ev);
  const all = S.matches.filter(m => m.ev === ev.id);
  ev.divs.forEach(d =>
    d.teams.forEach(t => {
      /* "max in a row" is a pool rule: playoff rounds may follow each other */
      const mine = all.filter(m => m.stage === 'pool' && (m.home === t || m.away === t));
      const refs = all.filter(m => m.ref === t);
      const days = [...new Set(mine.map(m => midnight(m.start)))];
      days.forEach(dd => {
        const times = [...new Set(all.filter(m => midnight(m.start) === dd).map(m => m.start))].sort((a, b) => a - b);
        const idx = mine
          .filter(m => midnight(m.start) === dd)
          .map(m => times.indexOf(m.start))
          .sort((a, b) => a - b);
        let run = 1;
        let maxRun = 1;
        for (let i = 1; i < idx.length; i++) {
          if (idx[i] - idx[i - 1] === 1) {
            run++;
            maxRun = Math.max(maxRun, run);
          } else run = 1;
        }
        if (maxRun > maxPlay(ev)) out.push({ t, kind: 'play', n: maxRun });
      });
      const byTime = {};
      refs.forEach(m => (byTime[m.start] = (byTime[m.start] || 0) + 1));
      Object.entries(byTime).forEach(([ts, n]) => {
        if (n > cap) out.push({ t, kind: 'refcap', n, at: +ts });
      });
      refs.forEach(m => {
        if (all.some(x => x !== m && overlap(x, m) && (x.home === t || x.away === t))) out.push({ t, kind: 'refplay', at: m.start });
      });
    })
  );
  /* one definition of a break everywhere (Chris): refereeing counts as a break; 3 in a row is flagged */
  breakRuns(ev).forEach(r => out.push({ t: r.t, kind: 'break', n: r.run, at: r.from }));
  /* the referee waits for the winner of the match it referees */
  all.filter(m => m.refCoi && !played(m)).forEach(m => out.push({ t: m.ref || null, kind: 'refcoi', m: m.id, at: m.start }));
  return out;
}

/* 'never' asked but more net heights than courts: nothing can keep them apart (said on the page instead of failing quietly) */
const netShort = ev => {
  if (netMode(ev) !== 'never') return null;
  const n = new Set(ev.divs.filter(d => d.teams.length >= 2 || !S.matches.some(m => m.ev === ev.id)).map(netOf)).size;
  const c = evCourts(ev, true);
  return n > c ? { n, c } : null;
};
