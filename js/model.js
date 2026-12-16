/* Sideout · js/model.js
   The data: match formats, defaults, demo data, migrations of saved data, lookups (team, event, names) and standings.
   Plain scripts loaded in order by index.html: everything declared at the top level is shared by all the files. */
/* ============ Match formats ============
   A format is a short key: b3-25-15 = best of 3, sets to 25, final set to 15; f2-21 = exactly 2 sets to 21. */
const LEGACY = { bo3_25: 'b3-25-15', bo3_21: 'b3-21-15', two21: 'f2-21', one25: 'f1-25' };
const PRESETS = ['b3-25-15', 'b3-21-15', 'b5-25-15', 'f2-21', 'f2-25', 'f3-21-15', 'f1-25', 'f1-21'];
function F(key) {
  const k = LEGACY[key] || key || 'f2-21';
  const m = /^([bf])([1-5])-(\d{1,2})(?:-(\d{1,2}))?$/.exec(k) || [null, 'f', '2', '21'];
  const n = +m[2],
    to = +m[3],
    last = m[4] ? +m[4] : to;
  const arr = Array.from({ length: n }, (_, i) => (i === n - 1 && n > 1 ? last : to));
  return m[1] === 'b'
    ? { key: k, kind: 'b', n, pts: to, last, bestOf: n, to: arr }
    : { key: k, kind: 'f', n, pts: to, last, fixed: n, to: arr };
}
const fkey = (kind, n, to, last) => {
  n = clamp(+n || 1, 1, 5);
  if (kind === 'b' && n % 2 === 0) n++;
  to = clamp(+to || 25, 5, 50);
  last = clamp(+last || to, 5, 50);
  return kind + n + '-' + to + (n > 1 && last !== to ? '-' + last : '');
};
function fmtName(key) {
  const f = F(key),
    list = f.to.join(', ');
  if (f.bestOf && f.n > 1) return T('Best of {0} · sets to {1}', f.n, list);
  if (f.n === 1) return T('1 set to {0}', f.pts);
  return T('{0} sets to {1} (every set counts)', f.n, list);
}
/* r = division set rules: by2 (must win by 2, default yes), cap (0 = no cap; at the cap the first team there wins). */
function setOk(a, b, to, r) {
  const hi = Math.max(a, b),
    lo = Math.min(a, b);
  if (!Number.isInteger(a) || !Number.isInteger(b) || lo < 0) return false;
  const by2 = r?.by2 !== false,
    cap = +r?.cap || 0;
  if (!by2) return hi === to && lo < to;
  if (cap && cap > to && hi === cap) return lo < cap && lo >= to - 1;
  if (cap && hi > cap) return false;
  if (hi < to) return false;
  if (hi - lo < 2) return false;
  if (hi > to && hi - lo !== 2) return false;
  return true;
}
function validate(fk, sets, needWinner, r) {
  const f = F(fk);
  if (!sets.length) return T('Enter at least one set.');
  let h = 0,
    a = 0,
    hp = 0,
    ap = 0;
  for (let i = 0; i < sets.length; i++) {
    const [x, y] = sets[i],
      to = f.to[Math.min(i, f.to.length - 1)];
    if (f.bestOf && Math.max(h, a) >= Math.ceil(f.bestOf / 2)) return T('The match was already decided before set {0}.', i + 1);
    if (!setOk(x, y, to, r)) return T('Set {0}: first to {1}, win by 2 ({2} is not a finished set).', i + 1, to, x + '–' + y);
    x > y ? h++ : a++;
    hp += x;
    ap += y;
  }
  if (f.bestOf && Math.max(h, a) < Math.ceil(f.bestOf / 2))
    return T('Best of {0}: a team needs {1} sets.', f.bestOf, Math.ceil(f.bestOf / 2));
  if (f.fixed && sets.length !== f.fixed)
    return f.fixed === 1 ? T('This format is exactly 1 set.') : T('This format is exactly {0} sets.', f.fixed);
  if (needWinner && h === a && hp === ap) return T('A playoff match needs a winner. Points are tied too: play a deciding set.');
  return null;
}
/* Result of a match. A split (1–1 in a 2-set format) goes to the team with more total points by default; a division can choose to count it as a tie. Playoffs always need a winner. */
function res(m) {
  let hw = 0,
    aw = 0,
    hp = 0,
    ap = 0;
  (m.sets || []).forEach(([x, y]) => {
    x > y ? hw++ : aw++;
    hp += x;
    ap += y;
  });
  let winner = hw > aw ? m.home : aw > hw ? m.away : null;
  if (!winner && hw && hw === aw) {
    const d = divOf(m),
      rule = m.stage !== 'pool' ? 'points' : d?.split || 'points';
    if (rule === 'points' && hp !== ap) winner = hp > ap ? m.home : m.away;
  }
  return { hw, aw, hp, ap, winner, tie: !winner && hw > 0 && hw === aw };
}
const played = m => m.status === 'posted' || m.status === 'confirmed';
/* A forfeit by team `lose`: the other team wins every set it needed, to the format's points. Data only (the page that records one
   tells the teams); also used by the generator when a team is absent (absentTeam, js/sched/edits.js). */
function markForfeit(mm, lose) {
  const f = F(mm.fmt);
  const winSide = lose === mm.home ? 'away' : 'home';
  const n = f.fixed || Math.ceil(f.bestOf / 2);
  mm.sets = Array.from({ length: n }, (_, i) => (winSide === 'home' ? [f.to[i], 0] : [0, f.to[i]]));
  mm.status = 'confirmed';
  mm.live = null;
  mm.forfeit = lose;
  mm.log.push({ at: Date.now(), who: S.me, k: 'reported a forfeit by {0}', a: [tName(lose)] });
}
const setsText = s => (s || []).map(([a, b]) => a + '–' + b).join(', ');

/* ============ Defaults ============ */
/* The default of every rule of the organizer, read by js/sched/contract.js. maxBreak 2: 3 breaks in a row (refereeing included) is flagged. */
const DEF_RULES = { maxPlay: 2, maxBreak: 2, refCourts: 2, refPreferBreak: true };
const DEF_TB = ['pts', 'setDiff', 'pointDiff', 'h2h'];
const NEW_TB = ['setPct', 'h2hSets', 'h2hPts', 'pointRatio'];
const SWISS_TB = [
  'wins',
  'owp',
  'setPct',
  'pointRatio'
]; /* Swiss: record, then strength of the opponents faced */ /* default for new tournaments (like MyTeamClick) */
const OLD_TB = 'wins,setRatio,pointRatio,h2h';
const ALL_TB = ['setPct', 'pts', 'wins', 'setDiff', 'setRatio', 'pointDiff', 'pointRatio', 'h2h', 'h2hSets', 'h2hPts'];
const TBN = {
  owp: 'Strength of opponents (their win %)',
  setPct: 'Set ratio (won ÷ played)',
  h2hSets: 'Head to head: set ratio between the tied teams',
  h2hPts: 'Head to head: point ratio between the tied teams',
  pts: 'Match points (win 2, tie 1, loss 0)',
  wins: 'Matches won (tie = ½)',
  setRatio: 'Set ratio (won ÷ lost)',
  setDiff: 'Set difference',
  pointRatio: 'Point ratio (won ÷ lost)',
  pointDiff: 'Point difference',
  h2h: 'Head to head'
};
const TBS = {
  owp: 'Opponents',
  setPct: 'Sets %',
  h2hSets: 'Head to head (sets)',
  h2hPts: 'Head to head (points)',
  pts: 'Pts',
  wins: 'W',
  setDiff: 'Set ±',
  setRatio: 'Set ratio',
  pointDiff: 'Point ±',
  pointRatio: 'Point ratio',
  h2h: 'Head to head',
  name: 'Alphabetical order'
};
const LEVELS = [
  'Open',
  'A',
  'B+',
  'B',
  'C+',
  'C',
  'D+',
  'D',
  '21U',
  '18U',
  '17U',
  '16U',
  '15U',
  '14U',
  '13U',
  '12U',
  'Competitive',
  'Intermediate',
  'Recreational'
];
const GENDERS = ['Coed', 'Men', 'Women', 'Open'];
const TYPES = ['6x6', '4x4', '2x2'];
const LET = 'ABCDEFGHIJKLMNOP';
function normDiv(d) {
  d.fmt = LEGACY[d.fmt] || d.fmt || 'f2-21';
  const b = LEGACY[d.bfmt] || d.bfmt || d.fmt;
  if (!d.rfmt) d.rfmt = { early: b, qf: b, sf: b, f: b, cons: b };
  delete d.bfmt;
  if (!d.rfmt.qf) d.rfmt.qf = d.rfmt.early;
  ['early', 'qf', 'sf', 'f', 'cons'].forEach(k => (d.rfmt[k] = LEGACY[d.rfmt[k]] || d.rfmt[k] || b));
  d.type = d.type || ((d.min ?? 6) <= 2 ? '2x2' : (d.min ?? 6) >= 6 ? '6x6' : '4x4');
  d.min = d.min ?? 1;
  d.poolCount = d.poolCount ?? 0;
  d.poolSize = d.poolSize || 4;
  d.adv = d.adv ?? 2;
  d.cons = d.cons ?? true;
  d.consAdv = d.consAdv ?? 2;
  d.tb = d.tb || DEF_TB.slice();
  d.split = d.split || 'points';
  d.minMode = d.minMode || 'pool';
  delete d.minGames; /* per-category number removed in 18.42 (now ev.minGames and d.minOwn) */
  d.poMode = d.poMode || 'pool';
  if (!d.poV2 && d.advAll === undefined) {
    d.advAll = 8;
    d.consAll = 0;
    d.poV2 = true;
  }
  d.advAll = d.advAll || 8;
  d.consAll = d.consAll > 1 ? d.consAll : 0;
  d.srules = d.srules || { by2: true, cap: 0 };
  d.drawMode = d.drawMode || 'snake';
  d.gamesPer = d.gamesPer || 0;
  d.manual = !!d.manual;
  d.teams = d.teams || [];
  d.wait = d.wait || [];
  delete d.invites;
  /* 18.79: no more invitations, the next team joins at once */ d.pools = d.pools || [];
  d.pools.forEach(p => delete p.name);
  return d;
}
/* Division title built from its choices (it is rebuilt when a choice changes; the organizer can still edit it). */
/* A player's family name for a team name. An account with a single name (« Rayan ») or a guest typed as one line has no
   separate last name: use the last word of the full name, then the first name, so the team name is never empty. */
const surOf = p => {
  const u = S.users[p];
  return u ? String(u.last || (u.name || '').trim().split(/\s+/).pop() || u.first || '').trim() : '';
};
const autoName = d => [T(d.gender), d.type, T(d.level)].filter(Boolean).join(' ');
const newDiv = (ev, o) =>
  normDiv(
    Object.assign(
      {
        id: ev.id + 'd' + uid(),
        name: T('Division {0}', ev.divs.length + 1),
        level: 'Intermediate',
        gender: 'Coed',
        type: '6x6',
        fmt: 'b3-25-15',
        max: 16,
        price: 0,
        min: 1
      },
      o || {}
    )
  );
function dayCfg(ev, d) {
  return (ev.dayCfg || [])[d] || (ev.dayCfg || [])[ev.dayCfg.length - 1] || { start: '09:00', end: '18:00', courts: 4 };
}
const dayTs = (ev, d) => midnight(ev.date + d * DAY + 6 * HOUR);
function syncDays(ev) {
  ev.days = clamp(+ev.days || 1, 1, 7);
  ev.dayCfg = ev.dayCfg || [];
  while (ev.dayCfg.length < ev.days)
    ev.dayCfg.push(Object.assign({}, ev.dayCfg[ev.dayCfg.length - 1] || { start: '09:00', end: '18:00', courts: 4 }));
  ev.dayCfg.length = ev.days;
  ev.dayCfg.forEach(fitDayToCourts);
  ev.start = at(ev.date, ev.dayCfg[0].start);
  const n = Math.max(...ev.dayCfg.map(c => c.courts));
  ev.courts = Array.from({ length: n }, (_, i) => 'Court ' + (i + 1));
}
const lastDay = ev => dayTs(ev, ev.days - 1);
const dayIndex = (ev, t) => Math.round((midnight(t) - midnight(ev.date)) / DAY);
/* 18.41 (Muse, audit 18.38: a playoff match was missing from the schedule). A last day that runs past midnight still belongs to that
   day: its matches are placed, counted and shown with it, never on a day the tournament does not have. */
const schedDay = (ev, t) => clamp(dayIndex(ev, t), 0, ev.days - 1);

/* ============ Demo data (all fictional) ============ */
const FIRST = [
  'Alex',
  'Sam',
  'Jordan',
  'Morgan',
  'Camille',
  'Olivier',
  'Léa',
  'Mathis',
  'Chloé',
  'Gabriel',
  'Noémie',
  'Félix',
  'Sarah',
  'Thomas',
  'Emma',
  'Nathan',
  'Rosalie',
  'Samuel',
  'Laurence',
  'William',
  'Maya',
  'Antoine',
  'Zoé',
  'Hugo',
  'Jade',
  'Louis',
  'Clara',
  'Raphaël',
  'Alice',
  'Émile',
  'Juliette',
  'Xavier',
  'Florence',
  'Victor',
  'Élodie',
  'Charles',
  'Mia',
  'Arnaud',
  'Inès',
  'Adam',
  'Kim',
  'Priya',
  'Diego',
  'Ana',
  'Malik',
  'Nina',
  'Omar',
  'Lina',
  'Ravi',
  'Sofia'
];
const LAST = [
  'Tremblay',
  'Nguyen',
  'Lee',
  'Roy',
  'Gagnon',
  'Côté',
  'Bouchard',
  'Gauthier',
  'Morin',
  'Lavoie',
  'Fortin',
  'Gagné',
  'Ouellet',
  'Pelletier',
  'Bélanger',
  'Lévesque',
  'Bergeron',
  'Leblanc',
  'Paquette',
  'Girard',
  'Simard',
  'Boucher',
  'Caron',
  'Beaulieu',
  'Cloutier',
  'Dubé',
  'Poirier',
  'Fournier',
  'Lapointe',
  'Leclerc',
  'Lefebvre',
  'Poulin',
  'Thibault',
  'St-Pierre',
  'Nadeau',
  'Martin',
  'Landry',
  'Martel',
  'Bédard',
  'Grenier',
  'Lessard',
  'Bernier',
  'Richard',
  'Hébert',
  'Desjardins',
  'Couture',
  'Turcotte',
  'Lachance',
  'Parent',
  'Vachon'
];
const TESTN = [
  'Hiboux',
  'Castors',
  'Orignaux',
  'Huards',
  'Renards',
  'Ratons',
  'Bernaches',
  'Carcajous',
  'Lynx',
  'Marmottes',
  'Faucons',
  'Bélugas',
  'Wapitis',
  'Grizzlis',
  'Pics',
  'Loups',
  'Hérons',
  'Bisons',
  'Moufettes',
  'Cerfs',
  'Aigles',
  'Phoques',
  'Écureuils',
  'Truites'
];
let S;
let userSeq = 0;
function addUser(first, last, extra = {}) {
  const id = extra.id || 'u' + uid();
  S.users[id] = {
    id,
    first,
    last,
    name: first + ' ' + last,
    email:
      (first + '.' + last)
        .toLowerCase()
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/[^a-z.]/g, '') +
      (extra.id ? '' : '.' + ++userSeq) +
      '@example.com',
    gender: extra.gender || '',
    level: extra.level || 'Intermediate',
    test: !!extra.test
  };
  return id;
}
function addTeam(name, ev, div, players, extra = {}) {
  const id = 't' + uid();
  S.teams[id] = {
    id,
    name,
    ev,
    div,
    captain: players[0],
    players,
    strength: extra.strength ?? Math.random(),
    paid: extra.paid ?? true,
    method: extra.method || 'Interac',
    note: '',
    at: extra.at || Date.now(),
    test: !!extra.test
  };
  return id;
}
function fakeSets(R, fk, sa, sb) {
  const f = F(fk),
    pa = 0.5 + (sa - sb) * 0.45,
    sets = [];
  let h = 0,
    a = 0;
  for (let i = 0; i < f.n; i++) {
    const to = f.to[i],
      homeWins = R() < pa,
      lo = Math.floor(to * (0.55 + R() * 0.35)),
      deuce = R() < 0.12;
    const w = deuce ? to + 1 + Math.floor(R() * 3) : to,
      l = deuce ? w - 2 : Math.min(lo, to - 2);
    sets.push(homeWins ? [w, l] : [l, w]);
    homeWins ? h++ : a++;
    if (f.bestOf && Math.max(h, a) === Math.ceil(f.bestOf / 2)) break;
  }
  return sets;
}
function note(to, k, a, go, atTs, mid) {
  if (typeof LIVE !== 'undefined' && LIVE) {
    cloudNote(to, k, a, go, mid);
    return;
  }
  S.notes.unshift({ id: uid(), to, k, a: a || [], go: go || '', at: atTs || Date.now(), read: false, mid: mid || null });
}
const readMatchNotes = m => {
  S.notes.forEach(n => {
    if (n.mid === m.id) n.read = true;
  });
  if (typeof LIVE !== 'undefined' && LIVE) cloudReadMatch(m.id);
};
const noteText = n => (n.k ? (FR[n.k] ? T(n.k, ...(n.a || [])) : legacyText(T(n.k, ...(n.a || [])))) : legacyText(n.text || ''));
/* Notifications saved as plain English text by older versions: find the sentence pattern and show it translated. */
let LEGACY_RX = null;
function legacyText(s) {
  if (!s) return s;
  LEGACY_RX =
    LEGACY_RX ||
    Object.keys(FR)
      .filter(k => /\{\d\}/.test(k) && k.length > 14)
      .concat(['{0}: pools are out. {1} plays in Pool {2} on Court {3}.'])
      .sort((a, b) => b.length - a.length)
      .map(k => [
        k,
        [...k.matchAll(/\{(\d)\}/g)].map(x => +x[1]),
        new RegExp('^' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\{\d\\\}/g, '(.+?)') + '$')
      ]);
  for (const [k, idx, rx] of LEGACY_RX) {
    const m = rx.exec(s.trim());
    if (m) {
      const a = [];
      idx.forEach((j, i) => (a[j] = m[i + 1]));
      return T(k, ...a);
    }
  }
  return s;
}
const logLine = l =>
  `${fDay(l.at)} ${fTime(l.at)} · ${l.who ? S.users[l.who]?.name || '' : 'Sideout'} ${l.k ? T(l.k, ...(l.a || [])) : l.what || ''}`;

function seed() {
  const R = rng(11),
    pick = a => a[Math.floor(R() * a.length)];
  S = {
    v: 7,
    templates: [],
    me: 'u1',
    mode: 'player',
    lang: S?.lang || 'fr',
    users: {},
    teams: {},
    events: [],
    matches: [],
    notes: [],
    ann: [],
    favs: { u1: ['u5', 'u6', 'u7'] },
    orgs: [
      { id: 'o1', name: 'Club Sideout Montréal', admins: ['u1', 'u4'] },
      { id: 'o2', name: 'Volley Démo Québec', admins: ['u90'] },
      { id: 'o3', name: 'Circuit Démo Outaouais', admins: ['u91'] }
    ]
  };
  addUser('Alex', 'Tremblay', { id: 'u1', gender: 'M' });
  addUser('Sam', 'Nguyen', { id: 'u2', gender: 'W' });
  addUser('Jordan', 'Lee', { id: 'u3', gender: 'W' });
  addUser('Morgan', 'Roy', { id: 'u4', gender: 'W', level: 'Competitive' });
  addUser('Camille', 'Gagnon', { id: 'u5', gender: 'W' });
  addUser('Olivier', 'Côté', { id: 'u6', gender: 'M' });
  addUser('Léa', 'Bouchard', { id: 'u7', gender: 'W' });
  addUser('Julie', 'Vachon', { id: 'u90' });
  addUser('Ian', 'Parent', { id: 'u91' });
  const used = new Set();
  const gen = k =>
    Array.from({ length: k }, () => {
      let f,
        l,
        n = 0;
      do {
        f = pick(FIRST.slice(4));
        l = pick(LAST.slice(4));
      } while (used.has(f + l) && ++n < 50);
      used.add(f + l);
      return addUser(f, l);
    });
  const today = midnight(Date.now());
  const mkEv = o => {
    const ev = Object.assign(
      {
        kind: 'tournament',
        season: '2026–27',
        slot: 30,
        days: 1,
        listed: true,
        published: false,
        started: false,
        regOpen: true,
        online: true,
        poDay: 0,
        rules: { ...DEF_RULES },
        divs: []
      },
      o
    );
    syncDays(ev);
    return ev;
  };

  /* Tournament happening today (started, live) */
  const now = Date.now(),
    tStart = Math.max(midnight(now) + 5 * MIN, Math.floor((now - 100 * MIN) / (5 * MIN)) * 5 * MIN);
  const T1 = mkEv({
    id: 't1',
    org: 'o1',
    name: 'Fall Smash 4x4',
    date: midnight(tStart),
    venue: 'Centre sportif des Érables',
    city: 'Montréal',
    regOpen: false,
    regEnd: today - 4 * DAY,
    dayCfg: [{ start: hm(tStart), end: '23:30', courts: 6 }]
  });
  const td = normDiv({
    id: 't1d1',
    name: 'Mixte 4x4 Ouvert',
    level: 'Intermediate',
    gender: 'Coed',
    type: '4x4',
    fmt: 'f2-21',
    bfmt: 'b3-21-15',
    max: 16,
    price: 160,
    min: 4
  });
  const TN = [
    'Sand Storm',
    'Bump Kings',
    'Ace Cadets',
    'Tip Top',
    'Hit Squad',
    'Net Ninjas',
    'Dig It',
    'Pancake House',
    'Roof Club',
    'Shank You',
    'Kong Block',
    'Spike Force',
    'Set Point',
    'Floaters',
    'Jump Servers',
    'Last Rally'
  ];
  TN.forEach((nm, i) =>
    td.teams.push(
      addTeam(nm, 't1', 't1d1', i === 0 ? ['u1', 'u5', 'u6', 'u7'] : i === 15 ? ['u2', ...gen(3)] : gen(4), {
        strength: R(),
        at: now - 40 * DAY + i * MIN
      })
    )
  );
  T1.divs = [td];
  S.events.push(T1);
  buildEvent(T1, 5);
  /* live demo: times follow the clock */ T1.started = true;
  T1.published = true;
  T1.startedAt = now - 2 * DAY;
  S.matches
    .filter(m => m.ev === 't1' && m.stage === 'pool')
    .forEach(m => {
      if (m.start + T1.slot * MIN <= now) {
        m.sets = fakeSets(R, m.fmt, S.teams[m.home].strength, S.teams[m.away].strength);
        m.status = 'confirmed';
        m.log.push({
          at: m.start + 26 * MIN,
          who: S.teams[m.ref]?.captain || S.teams[m.home].captain,
          k: 'entered {0} (referee)',
          a: [setsText(m.sets)]
        });
      } else if (m.start <= now && m.court !== 'Court 3') {
        const sc = fakeSets(R, 'f2-21', 0.5, 0.5);
        m.live = [
          [sc[0][0], sc[0][1]],
          [Math.floor(R() * 12), Math.floor(R() * 12)]
        ];
      }
    });

  /* Upcoming tournaments (discovery) */
  const mkT = (o, divs, mine) => {
    const st = today + o.inDays * DAY;
    const ev = mkEv(
      Object.assign(
        {
          date: st,
          regOpen: o.regEndIn > 0,
          regEnd: today + o.regEndIn * DAY,
          dayCfg: o.dayCfg || [{ start: '09:00', end: '18:00', courts: 4 }]
        },
        o
      )
    );
    delete ev.inDays;
    delete ev.regEndIn;
    syncDays(ev);
    divs.forEach(([dn, lvl, g, type, max, cnt, wait, price, fk, min], k) => {
      const dv = normDiv({ id: ev.id + 'd' + k, name: dn, level: lvl, gender: g, type, fmt: fk, bfmt: fk, max, price, min });
      for (let i = 0; i < cnt; i++) {
        const ps = gen(min);
        dv.teams.push(
          addTeam(S.users[ps[0]].last + ' / ' + S.users[ps[1]].last, ev.id, dv.id, ps, {
            paid: R() < 0.8,
            method: ev.online ? 'PayPal' : 'Interac',
            at: now - ((40 - i) * DAY) / 4
          })
        );
      }
      for (let i = 0; i < wait; i++) {
        const ps = gen(min);
        dv.wait.push(addTeam(S.users[ps[0]].last + ' / ' + S.users[ps[1]].last, ev.id, dv.id, ps, { paid: false }));
      }
      ev.divs.push(dv);
    });
    if (mine) ev.divs[0].teams.push(addTeam('Net Gains', ev.id, ev.divs[0].id, ['u1', 'u5', 'u6', 'u7'], { paid: true, method: 'PayPal' }));
    S.events.push(ev);
    return ev;
  };
  const t2 = mkT(
    {
      id: 't2',
      org: 'o1',
      name: 'Classique d’hiver de Montréal',
      city: 'Montréal',
      venue: 'Pavillon du Parc-Vert',
      inDays: 10,
      regEndIn: 7,
      days: 2,
      poDay: 1,
      dayCfg: [
        { start: '09:00', end: '18:00', courts: 6 },
        { start: '09:00', end: '16:00', courts: 4 }
      ]
    },
    [
      ['Mixte 4x4 Intermédiaire', 'Intermediate', 'Coed', '4x4', 12, 8, 0, 180, 'f2-21', 4],
      ['Masculin 4x4 Ouvert', 'Competitive', 'Men', '4x4', 8, 8, 2, 180, 'b3-21-15', 4],
      ['Féminin 4x4 Ouvert', 'Competitive', 'Women', '4x4', 8, 5, 0, 180, 'b3-21-15', 4]
    ],
    true
  );
  buildEvent(t2, 9);
  /* Past tournaments (fictional) the demo player played in: every match is played, the champion is known */
  [
    ['t20', 'o1', 'Classique d’automne de Montréal', 'Montréal', 'Centre sportif des Érables', -21],
    ['t21', 'o2', 'Omnium de l’Halloween', 'Québec', 'Gymnase Saint-Roch', -35]
  ].forEach(([id, org, name, city, venue, d], k) => {
    const ev = mkT(
      { id, org, name, city, venue, inDays: d, regEndIn: d - 7, dayCfg: [{ start: '09:00', end: '18:00', courts: 4 }] },
      [['Mixte 4x4 Intermédiaire', 'Intermediate', 'Coed', '4x4', 8, 7, 0, 160, 'f2-21', 4]],
      true
    );
    ev.divs[0].teams.forEach(t => {
      S.teams[t].strength = R();
    });
    buildEvent(ev, 13 + k);
    ev.started = true;
    ev.published = true;
    ev.regOpen = false;
    ev.startedAt = ev.date;
    for (let r = 0; r < 8; r++) {
      syncBrackets();
      S.matches
        .filter(m => m.ev === id && m.home && m.away && !played(m))
        .forEach(m => {
          m.sets = fakeSets(R, m.fmt, S.teams[m.home].strength ?? 0.5, S.teams[m.away].strength ?? 0.5);
          m.status = 'confirmed';
        });
    }
    syncBrackets();
  });
  /* More fictional tournaments so the public list looks like a real season */
  const MORE = [
    ['t8', 'o2', 'Tournoi des Neiges', 'Québec', 'Gymnase Saint-Roch', 17, '6x6', 'Recreational', 'Coed', 16, 11, 0],
    ['t9', 'o3', 'Défi mixte de Longueuil', 'Longueuil', 'Centre sportif du Fleuve', 20, '4x4', 'Intermediate', 'Coed', 12, 12, 3],
    ['t10', 'o1', 'Omnium de Laval', 'Laval', 'Gymnase des Pins', 33, '6x6', 'Competitive', 'Men', 12, 9, 0],
    ['t11', 'o2', 'Classique féminine de Québec', 'Québec', 'Centre multisport Capitale', 38, '6x6', 'Competitive', 'Women', 10, 7, 0],
    [
      't12',
      'o3',
      'Tournoi de la Saint-Valentin',
      'Gatineau',
      'Centre récréatif des Collines',
      52,
      '4x4',
      'Recreational',
      'Coed',
      16,
      10,
      0
    ],
    ['t13', 'o1', 'Défi 4x4 de Montréal', 'Montréal', 'Pavillon du Parc-Vert', 59, '4x4', 'Intermediate', 'Coed', 20, 14, 0],
    ['t14', 'o2', 'Coupe des Sucres', 'Sherbrooke', 'Aréna du Lac', 66, '6x6', 'Intermediate', 'Coed', 12, 12, 1],
    ['t15', 'o3', 'Tournoi du Printemps', 'Trois-Rivières', 'Complexe Riverain', 80, '6x6', 'Recreational', 'Coed', 14, 4, 0],
    ['t16', 'o1', 'Masculin AA de Montréal', 'Montréal', 'Centre sportif des Érables', 87, '6x6', 'Competitive', 'Men', 10, 6, 0],
    ['t17', 'o2', 'Mixte du Vieux-Québec', 'Québec', 'Gymnase Saint-Roch', 94, '4x4', 'Intermediate', 'Coed', 16, 8, 0],
    [
      't18',
      'o3',
      'Classique de Saint-Jean',
      'Saint-Jean-sur-Richelieu',
      'Aréna du Richelieu',
      101,
      '6x6',
      'Intermediate',
      'Coed',
      12,
      3,
      0
    ],
    ['t19', 'o1', 'Tournoi de fin de saison', 'Montréal', 'Pavillon du Parc-Vert', 115, '6x6', 'Recreational', 'Coed', 20, 5, 0]
  ];
  MORE.forEach(([id, org, name, city, venue, inDays, type, lvl, g, max, cnt, wait]) => {
    const min = type === '2x2' ? 2 : type === '4x4' ? 4 : 6,
      ev = mkEv({
        id,
        org,
        name,
        city,
        venue,
        date: today + inDays * DAY,
        regOpen: true,
        regEnd: today + (inDays - 5) * DAY,
        online: R() < 0.5
      });
    const dv = normDiv({
      id: id + 'd0',
      name: (g === 'Coed' ? 'Mixte ' : g === 'Men' ? 'Masculin ' : 'Féminin ') + type,
      level: lvl,
      gender: g,
      type,
      fmt: type === '6x6' ? 'b3-25-15' : 'f2-21',
      bfmt: type === '6x6' ? 'b3-25-15' : 'b3-21-15',
      max,
      price: 0,
      min
    });
    for (let i = 0; i < cnt; i++) {
      const ps = gen(2);
      dv.teams.push(addTeam(S.users[ps[0]].last + ' / ' + S.users[ps[1]].last, id, dv.id, ps, { paid: R() < 0.8 }));
    }
    for (let i = 0; i < wait; i++) {
      const ps = gen(2);
      dv.wait.push(addTeam(S.users[ps[0]].last + ' / ' + S.users[ps[1]].last, id, dv.id, ps, { paid: false }));
    }
    ev.divs.push(dv);
    S.events.push(ev);
  });
  mkT(
    { id: 't3', org: 'o1', name: 'Laval Récréatif 4x4', city: 'Laval', venue: 'Gymnase des Pins', inDays: 3, regEndIn: 1, online: false },
    [['Mixte récréatif', 'Recreational', 'Coed', '4x4', 10, 9, 0, 140, 'f2-21', 4]]
  );
  mkT(
    {
      id: 't4',
      org: 'o2',
      name: 'Omnium intérieur de Québec',
      city: 'Québec',
      venue: 'Centre multisport Capitale',
      inDays: 24,
      regEndIn: 18,
      days: 2,
      dayCfg: [
        { start: '08:30', end: '18:00', courts: 8 },
        { start: '08:30', end: '15:00', courts: 6 }
      ]
    },
    [
      ['Masculin AA', 'Competitive', 'Men', '6x6', 12, 12, 3, 220, 'b3-25-15', 6],
      ['Féminin AA', 'Competitive', 'Women', '6x6', 12, 7, 0, 220, 'b3-25-15', 6],
      ['Mixte B', 'Intermediate', 'Coed', '6x6', 16, 14, 0, 200, 'b3-25-15', 6]
    ]
  );
  mkT(
    {
      id: 't5',
      org: 'o1',
      name: 'Coupe des Fêtes de Sherbrooke',
      city: 'Sherbrooke',
      venue: 'Aréna du Lac',
      inDays: 30,
      regEndIn: 24,
      online: false
    },
    [['Mixte 6x6', 'Intermediate', 'Coed', '6x6', 16, 16, 2, 160, 'b3-25-15', 6]]
  );
  mkT(
    { id: 't6', org: 'o3', name: 'Ouverture plage de Gatineau', city: 'Gatineau', venue: 'Plage du Belvédère', inDays: 150, regEndIn: 140 },
    [
      ['Masculin 2x2', 'Competitive', 'Men', '2x2', 24, 3, 0, 90, 'f2-21', 2],
      ['Féminin 2x2', 'Competitive', 'Women', '2x2', 24, 5, 0, 90, 'f2-21', 2]
    ]
  );
  mkT(
    {
      id: 't7',
      org: 'o3',
      name: 'Hiver 6x6 de Trois-Rivières',
      city: 'Trois-Rivières',
      venue: 'Complexe Riverain',
      inDays: 45,
      regEndIn: 38,
      days: 2,
      dayCfg: [
        { start: '09:00', end: '18:00', courts: 5 },
        { start: '09:00', end: '17:00', courts: 5 }
      ]
    },
    [['Mixte 6x6', 'Intermediate', 'Coed', '6x6', 20, 11, 0, 450, 'b3-25-15', 6]]
  );

  S.templates.push({
    id: 'tp1',
    org: 'o1',
    name: 'Mixte 4x4 · samedi standard',
    at: now - 20 * DAY,
    data: {
      name: '',
      venue: 'Pavillon du Parc-Vert',
      city: 'Montréal',
      days: 1,
      dayCfg: [{ start: '09:00', end: '18:00', courts: 4 }],
      slot: 30,
      online: true,
      poDay: 0,
      rules: { ...DEF_RULES },
      divs: [
        {
          name: 'Mixte 4x4',
          level: 'Intermediate',
          gender: 'Coed',
          type: '4x4',
          fmt: 'f2-21',
          rfmt: { early: 'b3-21-15', qf: 'b3-21-15', sf: 'b3-21-15', f: 'b3-21-15', cons: 'b3-21-15' },
          max: 16,
          price: 160,
          min: 4
        }
      ]
    }
  });
  S.ann.push({
    ev: 't1',
    at: now - 3 * HOUR,
    text: 'Les séries éliminatoires commencent tout de suite après les poules. La fontaine du rez-de-chaussée est fermée.'
  });
  note('u1', '{0}: pools are out. See when and where you play.', ['Fall Smash 4x4'], '#ev-t1', now - 2 * DAY);
  note('u1', '{0}: {1} is registered and paid.', [t2.name, 'Net Gains'], '#ev-t2', now - 3 * DAY);
  return S;
}

/* ============ Migration v5 → v6 ============ */
function migrate(o) {
  S = o;
  S.v = 6;
  S.lang = S.lang || 'fr';
  S.mode = 'player';
  const VEN = {
    'Complexe Sportif Marie-Victorin': 'Centre sportif des Érables',
    'Collège de Maisonneuve': 'Pavillon du Parc-Vert',
    'Cosmodôme Gym': 'Gymnase des Pins',
    'PEPS Université Laval': 'Centre multisport Capitale',
    'Université de Sherbrooke': 'Aréna du Lac',
    'Mooney’s Bay Beach': 'Plage du Belvédère',
    'Ryerson Athletic Centre': 'Complexe Riverain'
  };
  const ORG = { 'Volley Québec Plus': 'Volley Démo Québec', 'Ottawa Sand Series': 'Circuit Démo Outaouais' };
  S.orgs.forEach(g => {
    if (ORG[g.name]) g.name = ORG[g.name];
    delete g.paypal;
    delete g.tz;
  });
  S.events.forEach(ev => {
    if (VEN[ev.venue]) ev.venue = VEN[ev.venue];
    ev.days = ev.days || 1;
    ev.rules = Object.assign({}, DEF_RULES, ev.rules || {});
    ev.poDay = ev.poDay || 0;
    if (!ev.dayCfg)
      ev.dayCfg = Array.from({ length: ev.days }, () => ({ start: hm(ev.start), end: '18:00', courts: (ev.courts || []).length || 4 }));
    const has = S.matches.some(m => m.ev === ev.id);
    if (ev.started == null) ev.started = has;
    ev.divs.forEach(normDiv);
    syncDays(ev);
    if (has) ev.schedSig = sig(ev);
    if (has && ev.schedSet == null) markBuilt(ev); /* a schedule saved before the settings were kept: taken as up to date */
  });
  S.matches.forEach(m => {
    m.fmt = LEGACY[m.fmt] || m.fmt;
    if (m.refSpec === undefined) m.refSpec = null;
  });
  return S;
}

function migrate7(o) {
  S = o;
  S.v = 7;
  S.templates = S.templates || [];
  delete S.subs;
  delete S.subInv;
  Object.values(S.teams || {}).forEach(t => delete t.subIn);
  S.events.forEach(ev => {
    ev.rules = Object.assign({}, DEF_RULES, ev.rules || {});
    ev.rules.refCourts = clamp(+ev.rules.refCourts || DEF_RULES.refCourts, 1, 3);
    delete ev.rules.refDouble;
    ev.divs.forEach(d => {
      if (!d.tb || d.tb.join(',') === OLD_TB) d.tb = DEF_TB.slice();
    });
  });
  return S;
}

/* 8.5: the default for a 1–1 split became 'win to the team with more points'. */
function migratePo() {
  S.events.forEach(ev =>
    ev.divs.forEach(d => {
      if (d.poV2) return;
      d.poV2 = true;
      if (d.poMode !== 'overall') {
        const n = d.pools.length || Math.max(1, Math.round((d.teams.length || d.max) / (d.poolSize || 4)));
        d.advAll = (d.adv ?? 2) * n;
        d.consAll = d.cons && d.consAdv > 0 ? d.consAdv * n : 0;
      }
    })
  );
}
function migrateQf() {
  S.events.forEach(ev =>
    ev.divs.forEach(d => {
      if (d.rfmt && !d.rfmt.qf) d.rfmt.qf = d.rfmt.early;
    })
  );
}
function migrateSplit() {
  if (S.splitV2) return;
  S.events.forEach(ev =>
    ev.divs.forEach(d => {
      d.split = 'points';
    })
  );
  S.splitV2 = true;
}

/* ============ Lookups ============ */
const evById = id => S.events.find(e => e.id === id);
const team = id => S.teams[id];
const tName = id => (id ? S.teams[id]?.name || '?' : T('TBD'));
const divOf = m => evById(m.ev)?.divs.find(d => d.id === m.div);
/* published: registration was opened or the tournament started (18.4: the confirmations used only the second).
   18.29 (Rayan): a new tournament is on the public page from the start (autoListed), so being listed no longer means that registration
   was opened: it counts as published once registration opens. The tournaments made before 18.29 keep the former meaning. */
const isPub = ev => !!(ev.started || ev.published || (ev.listed !== false && (!ev.autoListed || ev.regOpen)));
const me = () => S.users[S.me];
const orgName = id => S.orgs.find(o => o.id === id)?.name || '';
const myTeamIds = () =>
  Object.values(S.teams)
    .filter(t => t.players.includes(S.me))
    .map(t => t.id);
/* 18.85 (Rayan, 11 Dec.): a platform admin (supabase/009) runs every tournament. SUPER only shows the tools; the server rules decide
   (private.is_org_admin). Never saved: each start asks the server (cloudPull), and demo mode has none.
   Automatic jobs (saving, promoting waiting teams, the finished notice) run on his own tournaments and on the ones he opened as
   organizer this session (SUPER_EV), so viewing the platform never rewrites another organizer's tournament. */
let SUPER = false;
const SUPER_EV = new Set();
const isOwn = orgId => !!S.orgs.find(o => o.id === orgId)?.admins.includes(S.me);
const isAdmin = orgId => SUPER || isOwn(orgId);
const runsEv = ev => isOwn(ev.org) || (SUPER && SUPER_EV.has(ev.id));
const myOrgs = () => S.orgs.filter(o => o.admins.includes(S.me));
const onTeam = tid => !!tid && !!S.teams[tid]?.players.includes(S.me);
const myRole = m => (onTeam(m.home) ? 'home' : onTeam(m.away) ? 'away' : onTeam(m.ref) ? 'ref' : null);
const orgView = ev => isAdmin(ev.org) && ui.route === 'organize';
const orgOn = () => !!(S.orgMode || {})[S.me];
const canSeeSched = ev => ev.started || (orgOn() && isAdmin(ev.org));
const myMatches = () => {
  syncBrackets();
  return S.matches.filter(m => evById(m.ev)?.started && myRole(m)).sort((a, b) => a.start - b.start);
};
const eventEnd = (ev, ts) => {
  const ms = S.matches.filter(m => m.ev === ev.id && midnight(m.start) === midnight(ts));
  return Math.max(...ms.map(mEnd));
};
const canEditScore = m => {
  const ev = evById(m.ev);
  if (isAdmin(ev.org)) return true;
  return Date.now() < eventEnd(ev, m.start) + 2 * HOUR;
};
/* Who may enter a score: a player of either team or of the referee team (from 10 min before the match), or the tournament's organizer (any time). */
const canScore = m => {
  const ev = evById(m.ev);
  if (!m.home || !m.away || !ev?.started) return false;
  if (isAdmin(ev.org)) return true;
  return (onTeam(m.home) || onTeam(m.away) || onTeam(m.ref)) && Date.now() >= m.start - 10 * MIN;
};
/* End of tournament: every match played, or closed by the organizer. Champions = winners of each main final. */
const isFinished = ev =>
  !!ev.finished ||
  (ev.started && !ev.keepOpen && S.matches.some(m => m.ev === ev.id) && S.matches.filter(m => m.ev === ev.id).every(played));
function champion(ev, d, stage = 'main') {
  const ms = S.matches.filter(m => m.ev === ev.id && m.div === d.id && m.stage === stage);
  if (!ms.length) return null;
  const fin = ms.filter(m => m.label !== 'B').reduce((a, m) => (m.round > a.round ? m : a), ms.find(m => m.label !== 'B') || ms[0]);
  return played(fin) ? res(fin).winner : null;
}
/* [division, team, isConsolation]: the main champion, then the consolation champion (a separate title) */
const champList = ev =>
  ev.divs
    .flatMap(d => [
      [d, champion(ev, d), false],
      [d, champion(ev, d, 'cons'), true]
    ])
    .filter(x => x[1]);
const isLiveEv = ev => {
  const t = midnight(Date.now());
  return ev.started && !isFinished(ev) && t >= midnight(ev.start) && t <= lastDay(ev);
};
const spotsLeftDiv = d => Math.max(0, d.max - d.teams.length);
const spotsLeft = ev => ev.divs.reduce((n, d) => n + spotsLeftDiv(d), 0);
function divStatus(d) {
  const n = d.teams.length;
  if (n >= d.max) return { cls: 'bad', txt: T('Full'), col: 'var(--bad)' };
  if (n >= d.max - 2) return { cls: 'warn', txt: d.max - n === 1 ? T('1 spot left') : T('{0} spots left', d.max - n), col: 'var(--warn)' };
  return { cls: 'good', txt: T('Open'), col: 'var(--good)' };
}
const sig = ev => ev.divs.map(d => d.id + ':' + d.teams.join(',')).join('|');
/* Rayan, 15 Dec. 2026: ANY setting the schedule reads shows the « Rebuild schedule » button, whatever page changed it. One list of
   those settings, split in two: what places the pools (a change rebuilds the schedule) and what only shapes the playoffs (a change
   rebuilds the playoffs alone). The settings as they were at the last build are kept on the tournament (markBuilt); a page never
   has to remember to flag its own change. Names, prices, tie-breaks and other settings the schedule does not read are left out. */
const SCHED_EV_KEYS = ['days', 'dayCfg', 'slot', 'b3Min', 'minGames', 'minWay', 'netMode', 'poDay'];
const SCHED_POOL_KEYS = [
  'prefCourts',
  'net',
  'fmt',
  'min',
  'minReq',
  'minMode',
  'minOwn',
  'planAuto',
  'poolCount',
  'poolSize',
  'plan',
  'drawMode',
  'gamesPer',
  'mlen',
  'startAt'
];
const SCHED_PO_KEYS = ['third', 'rfmt', 'adv', 'cons', 'consAdv', 'poMode', 'advAll', 'consAll', 'advWant', 'advPut', 'consWant', 'rdur'];
const poolSet = ev => {
  const { forfeitPts, ...rules } = ev.rules || {};
  return JSON.stringify([SCHED_EV_KEYS.map(k => ev[k] ?? null), rules, ev.divs.map(d => [d.id, SCHED_POOL_KEYS.map(k => d[k] ?? null)])]);
};
const poSet = ev => JSON.stringify(ev.divs.map(d => [d.id, SCHED_PO_KEYS.map(k => d[k] ?? null)]));
/* the schedule now matches the settings: called wherever a schedule is built, adjusted or its playoffs rebuilt */
function markBuilt(ev) {
  ev.schedSet = poolSet(ev);
  ev.poSet = poSet(ev);
}
const stale = ev =>
  S.matches.some(m => m.ev === ev.id) && (ev.schedStale || sig(ev) !== ev.schedSig || (ev.schedSet != null && poolSet(ev) !== ev.schedSet));
/* only the playoff settings changed since the schedule was built: rebuild the playoffs alone */
const poOnly = ev => S.matches.some(m => m.ev === ev.id) && !stale(ev) && (!!ev.poStale || (ev.poSet != null && poSet(ev) !== ev.poSet));
/* 18.4 (Muse: 3 matches showed no referee while the banner said every match had one): a referee that no longer exists,
   that plays this match or plays at the same time counts as no referee, everywhere (banner, filter, grid, fill-in button) */
const refBad = m =>
  !!m.ref &&
  (!S.teams[m.ref] ||
    m.ref === m.home ||
    m.ref === m.away ||
    S.matches.some(x => x !== m && x.ev === m.ev && (x.home === m.ref || x.away === m.ref) && x.start < mEnd(m) && m.start < mEnd(x)));
const noRefM = m => (!m.ref && !m.refSpec) || refBad(m);

/* ============ Standings ============ */
function table(matches, teamIds, div, log) {
  const row = {};
  teamIds.forEach(t => (row[t] = { t, mp: 0, w: 0, l: 0, tie: 0, sw: 0, sl: 0, pw: 0, pl: 0 }));
  const fptsOk = m => !m.forfeit || !!evById(m.ev)?.rules?.forfeitPts;
  matches.filter(played).forEach(m => {
    const r = res(m),
      H = row[m.home],
      A = row[m.away];
    if (!H || !A) return;
    H.mp++;
    A.mp++;
    H.sw += r.hw;
    H.sl += r.aw;
    A.sw += r.aw;
    A.sl += r.hw;
    if (fptsOk(m)) {
      H.pw += r.hp;
      H.pl += r.ap;
      A.pw += r.ap;
      A.pl += r.hp;
    }
    if (r.winner === m.home) {
      H.w++;
      A.l++;
    } else if (r.winner === m.away) {
      A.w++;
      H.l++;
    } else {
      H.tie++;
      A.tie++;
    }
  });
  const tb = matches.some(m => m.swiss) ? SWISS_TB : div?.tb || DEF_TB;
  // Ranking like MyTeamClick: sort by the first criterion; every group still tied is ranked by the next criterion,
  // computed again inside the group for head-to-head criteria (only when every tied team played every other one).
  const among = g => {
    const set = new Set(g.map(r => r.t)),
      ms = matches.filter(m => played(m) && set.has(m.home) && set.has(m.away)),
      st = {};
    g.forEach(r => (st[r.t] = { w: 0, sw: 0, sl: 0, pw: 0, pl: 0 }));
    ms.forEach(m => {
      const r = res(m);
      st[m.home].sw += r.hw;
      st[m.home].sl += r.aw;
      st[m.away].sw += r.aw;
      st[m.away].sl += r.hw;
      if (fptsOk(m)) {
        st[m.home].pw += r.hp;
        st[m.home].pl += r.ap;
        st[m.away].pw += r.ap;
        st[m.away].pl += r.hp;
      }
      if (r.winner) st[r.winner].w++;
    });
    const all = g.every((a, i) =>
      g.every((b, j) => j <= i || ms.some(m => (m.home === a.t && m.away === b.t) || (m.home === b.t && m.away === a.t)))
    );
    return { st, all };
  };
  const frac = (n, d) => ({ n, d, v: d ? n / d : n > 0 ? 99 : 0 });
  const V = {
    pts: r => ({ v: r.w * 2 + r.tie }),
    wins: r => ({ v: r.w + r.tie / 2 }),
    setDiff: r => ({ v: r.sw - r.sl }),
    pointDiff: r => ({ v: r.pw - r.pl }),
    setRatio: r => frac(r.sw, r.sl),
    pointRatio: r => frac(r.pw, r.pl),
    setPct: r => frac(r.sw, r.sw + r.sl),
    owp: r => {
      const opp = matches
        .filter(m => played(m) && (m.home === r.t || m.away === r.t))
        .map(m => (m.home === r.t ? m.away : m.home))
        .filter(o => row[o]);
      return { v: opp.length ? opp.reduce((a, o) => a + (row[o].mp ? (row[o].w + row[o].tie / 2) / row[o].mp : 0), 0) / opp.length : 0 };
    }
  };
  const H2H = {
    h2h: (r, a) => ({ v: a.st[r.t].w }),
    h2hSets: (r, a) => frac(a.st[r.t].sw, a.st[r.t].sw + a.st[r.t].sl),
    h2hPts: (r, a) => frac(a.st[r.t].pw, a.st[r.t].pl)
  };
  const key = x => Math.round(x * 1e9);
  function rank(g, ks, depth) {
    if (g.length < 2) return g;
    if (!ks.length) {
      const o = g.slice().sort((a, b) => tName(a.t).localeCompare(tName(b.t)));
      if (log) log.push({ depth, k: 'name', rows: o.map(r => ({ t: r.t })) });
      o.slice(1).forEach(r => (r.why = r.why || 'name'));
      return o;
    }
    const k = ks[0];
    let f = V[k];
    if (H2H[k]) {
      const a = among(g);
      if (!a.all) {
        if (log) log.push({ depth, k, na: true });
        return rank(g, ks.slice(1), depth + 1);
      }
      f = r => H2H[k](r, a);
    }
    if (!f) return rank(g, ks.slice(1), depth);
    const vals = new Map(g.map(r => [r, f(r)])),
      sorted = g.slice().sort((a, b) => vals.get(b).v - vals.get(a).v);
    if (log) log.push({ depth, k, rows: sorted.map(r => Object.assign({ t: r.t }, vals.get(r))) });
    const groups = [];
    sorted.forEach(r => {
      const last = groups[groups.length - 1];
      if (last && key(vals.get(last[0]).v) === key(vals.get(r).v)) last.push(r);
      else groups.push([r]);
    });
    const out = [];
    groups.forEach((gr, gi) => {
      if (gr.length > 1 && log) log.push({ depth, tie: gr.length, val: vals.get(gr[0]) });
      const o = rank(gr, ks.slice(1), depth + 1);
      if (gi) o[0].why = k;
      out.push(...o);
    });
    return out;
  }
  const all = Object.values(row);
  all.forEach(r => {
    r.why = null;
  });
  const out = rank(all, tb, 0);
  out.forEach((r, i) => {
    r.mpts = r.w * 2 + r.tie;
    if (!i) r.why = null;
  });
  return out;
}
/* Overall ranking across all pools (pools can differ in size, so per-match averages are compared), then pool rank. */
function overallRank(ev, d) {
  if (!d.pools.length || !d.pools.every(p => poolDone(ev.id, p.id, d.id))) return null;
  const rows = d.pools.flatMap(p =>
    table(
      S.matches.filter(m => m.ev === ev.id && m.div === d.id && m.pool === p.id && m.stage === 'pool'),
      p.teams,
      d
    ).map((r, i) => Object.assign({}, r, { prank: i }))
  );
  const avg = (r, v) => (r.mp ? v / r.mp : 0);
  return rows
    .sort(
      (a, b) =>
        avg(b, b.mpts) - avg(a, a.mpts) ||
        avg(b, b.sw - b.sl) - avg(a, a.sw - a.sl) ||
        avg(b, b.pw - b.pl) - avg(a, a.pw - a.pl) ||
        a.prank - b.prank ||
        tName(a.t).localeCompare(tName(b.t))
    )
    .map(r => r.t);
}
/* 18.24 (Chris, 1 Dec.: "an automatic seeding from past performances, and the chance to change it by hand because it is not always right").
   Final order of a finished category: how far each team went in the brackets (main before consolation), then its pool ranking. */
const FO = { k: '', m: {} };
function finalOrder(ev, d) {
  const key = S.matches.length + ':' + S.events.length;
  if (FO.k !== key) {
    FO.k = key;
    FO.m = {};
  }
  const ck = ev.id + '/' + d.id;
  if (FO.m[ck]) return FO.m[ck];
  const base = overallRank(ev, d) || d.teams.slice(),
    val = {};
  S.matches
    .filter(m => m.ev === ev.id && m.div === d.id && m.stage !== 'pool' && played(m))
    .forEach(m => {
      const r = res(m);
      if (!r.winner) return;
      const lo = r.winner === m.home ? m.away : m.home,
        b = m.stage === 'main' ? 100 : 50,
        bronze = m.label === 'B';
      val[r.winner] = Math.max(val[r.winner] || 0, b + m.round * 2 + (bronze ? -1.5 : 1));
      if (lo) val[lo] = Math.max(val[lo] || 0, b + m.round * 2 + (bronze ? -2 : 0));
    });
  return (FO.m[ck] = d.teams.slice().sort((a, b) => (val[b] || 0) - (val[a] || 0) || base.indexOf(a) - base.indexOf(b)));
}
const levelPts = l => {
  const i = LEVELS.indexOf(l);
  return i >= 0 && i <= 7 ? 7 - i : l === 'Competitive' ? 5 : l === 'Intermediate' ? 3 : l === 'Recreational' ? 1 : 3;
};
/* Past results of a team: the finished tournaments of the same organization where a team has its name or at least half of its players. */
function pastResults(ev, t) {
  const T0 = team(t);
  if (!T0) return [];
  const nm = x => (x || '').trim().toLowerCase(),
    out = [];
  /* 18.26: a player listed on several teams of the category (an organizer who registers teams for others) is not counted */
  const cd = ev.divs.find(d => d.teams.includes(t)),
    dup = new Set();
  if (cd) {
    const seen = new Set();
    cd.teams.forEach(x =>
      ((team(x) || {}).players || []).forEach(p => {
        if (seen.has(p)) dup.add(p);
        seen.add(p);
      })
    );
  }
  const mine = new Set((T0.players || []).filter(p => !dup.has(p)));
  S.events.forEach(e => {
    if (e.id === ev.id || e.org !== ev.org || !isFinished(e) || (e.start || 0) >= (ev.start || Infinity)) return;
    e.divs.forEach(d => {
      const P = d.teams.find(x => {
        const X = team(x);
        if (!X) return false;
        const pl = X.players || [],
          sh = pl.filter(p => mine.has(p)).length;
        return (
          (mine.size > 0 && sh >= Math.max(1, Math.ceil(Math.min(mine.size, pl.length) / 2))) ||
          (!X.test && !T0.test && nm(X.name) && nm(X.name) === nm(T0.name))
        );
      });
      if (!P) return;
      const l = finalOrder(e, d),
        place = l.indexOf(P) + 1;
      if (place < 1 || l.length < 2) return;
      out.push({ ev: e, d, place, n: l.length, at: e.start || 0 });
    });
  });
  return out.sort((a, b) => b.at - a.at);
}
/* One number per team: the level it played at and the place it reached; each older result weighs 30 % less, the same format (6x6, 4x4, 2x2) counts double. */
function seedRating(ev, d, t) {
  const l = pastResults(ev, t);
  if (!l.length) return null;
  let v = 0,
    w = 0;
  l.slice(0, 6).forEach((r, i) => {
    const k = Math.pow(0.7, i) * (r.d.type === d.type ? 2 : 1);
    v += k * (levelPts(r.d.level) * 0.6 + 1 - (r.place - 1) / r.n);
    w += k;
  });
  return { v: v / w, last: l[0], n: l.length };
}
function poolDone(evId, poolId, divId) {
  const ms = S.matches.filter(m => m.ev === evId && m.div === divId && m.pool === poolId && m.stage === 'pool');
  return ms.length && ms.every(played);
}
function resolveSlot(ev, div, spec) {
  if (!spec || !div || spec.startsWith('SW')) return null;
  if (spec[0] === '@') {
    const mm = /^@([mc])(\d+)\.(\d+)$/.exec(spec);
    if (!mm) return null;
    const l = tierRank(ev, div, mm[1], +mm[2]);
    return l ? l[+mm[3] - 1] || null : null;
  }
  if (spec.startsWith('W:') || spec.startsWith('L:')) {
    const m = S.matches.find(x => x.id === spec.slice(2));
    if (!m || !played(m)) return null;
    const r = res(m);
    if (!r.winner) return null;
    return spec[0] === 'W' ? r.winner : r.winner === m.home ? m.away : m.home;
  }
  if (spec[0] === '#') {
    const o = overallRank(ev, div);
    return o ? o[Number(spec.slice(1)) - 1] || null : null;
  }
  const pool = div.pools.find(p => p.id === spec[0]);
  if (!pool || !poolDone(ev.id, pool.id, div.id)) return null;
  const st = table(
    S.matches.filter(m => m.ev === ev.id && m.pool === pool.id && m.div === div.id && m.stage === 'pool'),
    pool.teams,
    div
  );
  return st[Number(spec.slice(1)) - 1]?.t || null;
}
function lab(l) {
  if (l === 'B') return T('3rd place');
  const m = /^(R\d+?|QF|SF|F)-?(\d*)$/.exec(l || '');
  if (!m) return l || '';
  const base =
    m[1] === 'F'
      ? T('Final')
      : m[1] === 'SF'
        ? T('SF')
        : m[1] === 'QF'
          ? T('QF')
          : LANG !== 'en' && m[1] === 'R16'
            ? T('R16')
            : LANG !== 'en' && m[1] === 'R32'
              ? T('R32')
              : T('Round of {0}', m[1].slice(1));
  return base + (m[2] ? ' ' + m[2] : '');
}
/* 18.44 (Rayan: "the details of a match are strange"): with a single pool in the category, a seed is simply a rank of that pool
   ("3rd of the pool"), not "best 3rd of the pools". m: the match the label is written for. */
function slotLabel(spec, m) {
  if (!spec) return T('TBD');
  if (spec.startsWith('SW')) return T('Paired after round {0}', +spec.slice(2) - 1);
  if (spec[0] === '@') {
    const mm = /^@([mc])(\d+)\.(\d+)$/.exec(spec) || [];
    const r = +mm[2],
      k = +mm[3];
    const one = m && (divOf(m) || { pools: [] }).pools.length === 1;
    if (mm[1] === 'm' && one && k === 1) return T('{0} of the pool', ord(r));
    if (mm[1] === 'c')
      return r === 1
        ? T('Consolation seed: {0} best team out of the main bracket', ord(k))
        : T('Consolation seed: {0} best of tier {1} out of the main bracket', ord(k), r);
    return k === 1 ? T('Best {0} of the pools', ord(r)) : T('{0} best {1} of the pools', ord(k), ord(r));
  }
  if (spec.startsWith('W:') || spec.startsWith('L:')) {
    const m = S.matches.find(x => x.id === spec.slice(2));
    const l = (m?.stage === 'cons' ? T('Consolation') + ' ' : '') + lab(m?.label);
    return spec[0] === 'W' ? T('Winner {0}', l) : T('Loser {0}', l);
  }
  if (spec[0] === '#') return T('{0} overall', ord(Number(spec.slice(1))));
  return T('Pool {0}', spec[0]) + ' · ' + ord(Number(spec.slice(1)));
}
let syncing = false;
function syncBrackets() {
  if (syncing) return;
  syncing = true;
  const refill = new Set();
  try {
    S.matches.forEach(m => {
      if (!(m.hs || m.as || m.refSpec)) return;
      const ev = evById(m.ev);
      if (!ev) return;
      const div = ev.divs.find(d => d.id === m.div);
      if (m.status === 'scheduled') {
        if (m.hs) m.home = resolveSlot(ev, div, m.hs);
        if (m.as) m.away = resolveSlot(ev, div, m.as);
      }
      if (m.refSpec) m.ref = resolveSlot(ev, div, m.refSpec);
      // a referee who turns out to play this match is replaced automatically
      if (
        m.ref &&
        !played(m) &&
        (m.ref === m.home ||
          m.ref === m.away ||
          S.matches.some(x => x !== m && x.ev === m.ev && overlap(x, m) && (x.home === m.ref || x.away === m.ref)))
      ) {
        m.log.push({ at: Date.now(), who: null, k: '{0} plays this match: another referee was chosen', a: [tName(m.ref)] });
        m.ref = null;
        m.refSpec = null;
        m.refManual = false;
        refill.add(ev);
      }
    });
  } finally {
    syncing = false;
  }
  refill.forEach(ev => fillMissingRefs(ev));
}
/* Teams that are, or could still become, one of the two sides of a match (bracket seats not decided yet). */
function maybeIn(m, depth = 0) {
  const out = new Set(),
    ev = evById(m.ev),
    div = ev && ev.divs.find(d => d.id === m.div);
  if (!div || depth > 8) return out;
  const add = (t, spec) => {
    if (t) {
      out.add(t);
      return;
    }
    if (!spec) return;
    if (/^[WL]:/.test(spec)) {
      const src = S.matches.find(x => x.id === spec.slice(2));
      if (src) maybeIn(src, depth + 1).forEach(x => out.add(x));
      return;
    }
    if (spec[0] === '#' || spec[0] === '@') {
      div.teams.forEach(x => out.add(x));
      return;
    }
    const p = div.pools.find(q => q.id === spec[0]);
    (p ? p.teams : div.teams).forEach(x => out.add(x));
  };
  add(m.home, m.hs);
  add(m.away, m.as);
  return out;
}
/* Short division name that is unique inside the tournament ("Mixte", or the full name when two divisions start alike). */
function divShort(ev, d) {
  const w = x => (x.name || '').split(/\s+/)[0];
  return ev.divs.filter(x => w(x) === w(d)).length > 1 ? d.name : w(d);
}
/* One label for a match everywhere: [division ·] Pool A | QF 1 | Consolation · Final. withDiv: when the tournament has several divisions. */
function mTag(m, withDiv = true) {
  const ev = evById(m.ev),
    d = divOf(m),
    pre = withDiv && ev && d && ev.divs.length > 1 ? divShort(ev, d) + ' · ' : '';
  return (
    pre +
    (m.stage === 'pool'
      ? T('Pool {0}', m.pool) + (m.swiss ? ' · ' + T('Round {0}', m.swiss) : '')
      : (m.stage === 'cons' ? T('Consolation') + ' · ' : '') + lab(m.label))
  );
}
const stageLabel = m => {
  const ev = evById(m.ev),
    d = ev && ev.divs.length > 1 ? divOf(m) : null;
  return (
    (d ? d.name + ' · ' : '') +
    (m.stage === 'pool' ? T('Pool {0}', m.pool) : (m.stage === 'cons' ? T('Consolation') : T('Playoffs')) + ' · ' + lab(m.label))
  );
};
