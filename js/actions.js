/* Sideout · js/actions.js
   Calendar export, organizer helpers, every click and typed value (the big switch on data-act), and the start of the app.
   Plain scripts loaded in order by index.html: everything declared at the top level is shared by all the files. */
/* ============ Calendar (.ics) ============ */
function ics(ms, name) {
  const z = t => {
    const d = new Date(t);
    return (
      d.getUTCFullYear() + pad(d.getUTCMonth() + 1) + pad(d.getUTCDate()) + 'T' + pad(d.getUTCHours()) + pad(d.getUTCMinutes()) + '00Z'
    );
  };
  const e = s =>
    String(s)
      .replace(/\\/g, '\\\\')
      .replace(/[,;]/g, c => '\\' + c)
      .replace(/\n/g, '\\n');
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Sideout//Tournaments//' + LANG.toUpperCase(),
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'X-WR-CALNAME:' + e(name)
  ];
  ms.forEach(m => {
    const ev = evById(m.ev),
      reff = name && m.ref && (onTeam(m.ref) || ms.pov === m.ref);
    lines.push(
      'BEGIN:VEVENT',
      'UID:' + m.id + '@sideout',
      'DTSTAMP:' + z(Date.now()),
      'DTSTART:' + z(m.start),
      'DTEND:' + z(mEnd(m)),
      'SUMMARY:' +
        e(
          (reff ? T('Ref') + ': ' : '') +
            (m.home ? tName(m.home) : slotLabel(m.hs, m)) +
            ' ' +
            T('vs') +
            ' ' +
            (m.away ? tName(m.away) : slotLabel(m.as, m)) +
            ' · ' +
            cName(m.court)
        ),
      'LOCATION:' + e([ev.venue, ev.city].filter(Boolean).join(', ')),
      'DESCRIPTION:' + e(ev.name + ' · ' + stageLabel(m) + ' · ' + T('Referee') + ': ' + refText(m)),
      'END:VEVENT'
    );
  });
  lines.push('END:VCALENDAR');
  return lines.join('\r\n') + '\r\n';
}
function download(filename, text, type, msg) {
  try {
    const b = new Blob([text], { type: type || 'text/calendar;charset=utf-8' }),
      u = URL.createObjectURL(b),
      a = document.createElement('a');
    a.href = u;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(u), 5000);
    toast(msg || T('Calendar file downloaded.'));
  } catch (err) {
    copy(text, T('Copied.'));
  }
}
const teamIcs = t => {
  const ms = S.matches.filter(m => m.ev === team(t).ev && (m.home === t || m.away === t || m.ref === t)).sort((a, b) => a.start - b.start);
  ms.pov = t;
  return ics(ms, tName(t));
};
async function copy(text, msg) {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg);
  } catch (e) {
    modal(`${head(T('Copy this'))}<textarea readonly style="min-height:160px">${esc(text)}</textarea>`);
    $('#modal textarea').select();
  }
}
function notifyTeams(ids, k, a, go) {
  const seen = new Set();
  ids.filter(Boolean).forEach(t =>
    (team(t)?.players || []).forEach(p => {
      if (!seen.has(p)) {
        seen.add(p);
        note(p, k, a, go);
      }
    })
  );
}

/* ============ Organizer helpers ============ */
function genTest(ev, div, n, p) {
  const R = rng(Date.now() % 1e9),
    pick = a => a[Math.floor(R() * a.length)];
  const start = div.teams.concat(div.wait).filter(t => team(t).test).length;
  for (let i = 0; i < n; i++) {
    const ps = Array.from({ length: p }, () => addUser(pick(FIRST), pick(LAST), { test: true }));
    const k = start + i,
      di = Math.max(0, ev.divs.indexOf(div)),
      tag = (div.name || T('Test')).split(/\s+/)[0];
    const usedN = new Set(ev.divs.flatMap(x => x.teams.concat(x.wait)).map(t => tName(t).split(' · ')[1] || ''));
    let ni = (k + di * 7) % TESTN.length,
      tries = 0;
    while (usedN.has(TESTN[ni]) && tries++ < TESTN.length) ni = (ni + 1) % TESTN.length;
    const id = addTeam(tag + ' ' + pad(k + 1) + ' · ' + TESTN[ni], ev.id, div.id, ps, {
      test: true,
      paid: !div.price,
      method: '—',
      strength: R()
    });
    div.teams.push(id);
  }
}
function rmTest(ev, div) {
  const ids = div.teams.concat(div.wait).filter(t => team(t).test);
  ids.forEach(t => {
    team(t).players.forEach(p => {
      if (S.users[p]?.test) delete S.users[p];
    });
    delete S.teams[t];
  });
  div.teams = div.teams.filter(t => S.teams[t]);
  div.wait = div.wait.filter(t => S.teams[t]);
  const bad = m => [m.home, m.away, m.ref].some(t => t && !S.teams[t]);
  if (S.matches.some(m => m.ev === ev.id && bad(m))) {
    S.matches = S.matches.filter(m => m.ev !== ev.id);
    ev.divs.forEach(d => (d.pools = []));
    if (!S.matches.some(m => m.ev === ev.id)) ev.started = false;
  }
  return ids.length;
}
function startEv(ev) {
  if (!ev.divs.some(d => d.teams.length >= 2)) {
    toast(T('A division needs at least 2 teams. Add teams or generate test teams.'));
    return;
  }
  takeWay(ev); /* issue #8: a start with no schedule yet builds it here */
  if (!S.matches.some(m => m.ev === ev.id) || stale(ev)) buildEvent(ev);
  else if (ev.poStale) rebuildPlayoffs(ev);
  ev.started = true;
  ev.published = true;
  ev.startedAt = Date.now();
  ev.regOpen = false;
  if (ev.listed === false) ev.listed = true;
  notifyTeams(
    ev.divs.flatMap(d => d.teams),
    '{0}: pools are out. See when and where you play.',
    [ev.name],
    '#ev-' + ev.id
  );
  ui.orgTab = 'schedule';
  toast(T('Tournament started. Schedule published, rosters locked.'));
  render();
}

/* ============ Events ============ */
/* A match-format editor edits the pool format or the playoff format. On a category page both are on screen, so the slot comes from the box the control sits in. */
document.addEventListener('click', e => {
  NAV.before = navSnap();
  try {
    onClick(e);
  } finally {
    NAV.before = null;
  }
});
function onClick(e) {
  if (!e.target.closest('#stalebar') && checkStale()) {
    e.preventDefault();
    e.stopPropagation();
    return;
  }
  const g = e.target.closest('[data-go]');
  const a0 = e.target.closest('[data-act]');
  if (g && !(a0 && g.contains(a0))) {
    /* a button inside the row wins; the sheet's backdrop (closeScrim) does not */ const id = g.dataset.id;
    if (g.dataset.tabto && id) ui.tab[id] = g.dataset.tabto;
    close();
    if (g.dataset.go === 'organize') S.mode = 'org';
    go(g.dataset.go, id);
    return;
  }
  const a = e.target.closest('[data-act]');
  if (!a) return;
  const act = a.dataset.act,
    id = a.dataset.id;
  if (act === 'closeScrim' && e.target !== a) return;
  if (a.tagName === 'SELECT' || (a.tagName === 'INPUT' && act !== 'rdiv' && a.type !== 'checkbox')) return;
  if (authAct(act, a)) return;
  if (act === 'install') {
    doInstall();
    return;
  }
  if (act === 'installLater') {
    S.instLater = Date.now();
    save();
    hideInstallBar();
    toast(T('You can install it any time from your profile.'));
    return;
  }
  if (needAccount(a)) return;
  superHook(act);
  liveHook(act, a);
  const m = id ? S.matches.find(x => x.id === id) : null;
  const OEV = () => evById(ui.orgEv),
    ODIV = () => OEV().divs.find(x => x.id === a.dataset.d);
  switch (act) {
    case 'close':
      leaveModal();
      break;
    case 'guardLeave':
      close();
      break;
    case 'guardStay': {
      const b = $('#modal .guardbar');
      if (b) b.remove();
      break;
    }
    case 'closeScrim':
      if (Date.now() - (ui.modalAt || 0) < 450) break;
      /* the 2nd tap of a double tap must not close the sheet it just opened */ leaveModal();
      break;
    case 'okAsk': {
      const f = ui.onOk,
        sameData = ui.askS === S;
      ui.onOk = null;
      close();
      if (f && !sameData && !f.byId) {
        toast(T('Another tab changed the data meanwhile: nothing was changed. Do it again.'));
        render();
        break;
      } /* never a silent success on outdated data */
      if (f) f();
      break;
    }
    case 'mode':
      S.mode = a.dataset.v;
      close();
      go(S.mode === 'org' ? 'organize' : 'home');
      toast(S.mode === 'org' ? T('Organizer view') : T('Player view'));
      break;
    case 'lang':
      S.lang = okLang(a.dataset.v || (LANG === 'fr' ? 'en' : 'fr'));
      LANG = S.lang;
      render();
      break;
    case 'notes':
      notesModal();
      render();
      break;
    case 'openNote': {
      const n = S.notes.find(x => x.id === id);
      close();
      if (n.go?.startsWith('#ev-')) go('ev', n.go.slice(4));
      else if (n.go) go(n.go.slice(1));
      break;
    }
    case 'match':
      matchModal(id);
      break;
    case 'score':
      if (!canScore(m)) {
        toast(T('Only the two teams, the referee team or the organizer can enter this score.'));
        break;
      }
      scoreModal(id);
      break;
    case 'quick': {
      const i = +a.dataset.i,
        sd = +a.dataset.side,
        f = F(S.matches.find(x => x.id === ui.draft.id).fmt),
        to = f.to[Math.min(i, f.to.length - 1)];
      /* 18.48 (Muse, audit 18.47, critical: "the 25 button fills the opponent's score with a stale 18"). The button used to write a
         made-up losing score (target − 7), so a score entered in the natural order, winner first, could be saved as 25–18 whatever
         the real one was. It now writes the winner's points only: the target, or 2 more than the other team once the set went past
         it (24 gives 26). The other team's points are typed, and a set with one side empty is refused. */
      readDraft();
      const s = ui.draft.sets[i],
        o = s[1 - sd] === '' ? null : Number(s[1 - sd]),
        r = divOf(S.matches.find(x => x.id === ui.draft.id))?.srules || {};
      let w = o !== null && r.by2 !== false && o > to - 2 ? o + 2 : to;
      if (r.cap && w > r.cap) w = r.cap;
      s[sd] = w;
      drawScore();
      if (o === null && finePointer()) $('#s' + i + (1 - sd))?.focus();
      break;
    }
    case 'step': {
      readDraft();
      const s = ui.draft.sets[+a.dataset.i],
        k = +a.dataset.k;
      s[k] = Math.max(0, (Number(s[k]) || 0) + Number(a.dataset.v));
      drawScore();
      pushLive();
      break;
    }
    case 'submitScore': {
      readDraft();
      const d = ui.draft,
        mm = S.matches.find(x => x.id === d.id);
      const half = d.sets.findIndex(s => (s[0] === '') !== (s[1] === ''));
      if (half >= 0) {
        const el = $('#scoreErr');
        el.textContent = T('Set {0}: enter the points of both teams.', half + 1);
        el.hidden = false;
        $('#s' + half + (d.sets[half][0] === '' ? 0 : 1))?.focus();
        break;
      }
      const sets = d.sets.filter(s => s[0] !== '' || s[1] !== '').map(s => [Number(s[0]), Number(s[1])]);
      if (!canScore(mm)) {
        close();
        toast(T('Only the two teams, the referee team or the organizer can enter this score.'));
        break;
      }
      const err = validate(mm.fmt, sets, mm.stage !== 'pool', divOf(mm)?.srules);
      if (err) {
        const el = $('#scoreErr');
        el.textContent = err;
        el.hidden = false;
        break;
      }
      const was = played(mm),
        myT = onTeam(mm.home) ? mm.home : onTeam(mm.away) ? mm.away : null;
      mm.sets = sets;
      mm.status = 'posted';
      mm.postedAt = Date.now();
      mm.postedBy = S.me;
      mm.postedTeam = myT;
      mm.live = null;
      mm.disputed = null;
      mm.log.push({
        at: Date.now(),
        who: S.me,
        k: was ? 'changed the score to {0}' : myT ? 'entered {0}' : onTeam(mm.ref) ? 'entered {0} (referee)' : 'entered {0} (organizer)',
        a: [setsText(sets)]
      });
      if (!myT || isAdmin(evById(mm.ev).org)) mm.status = 'confirmed';
      if (mm.status === 'confirmed') readMatchNotes(mm);
      const other = myT === mm.home ? mm.away : myT === mm.away ? mm.home : null;
      if (other && mm.status !== 'confirmed')
        note(
          team(other).captain,
          '{0} entered {1} vs {2}. Confirm or dispute within 24 hours.',
          [tName(myT), setsText(sets), tName(other)],
          '#home',
          null,
          mm.id
        );
      if (ui.drafts) delete ui.drafts[d.id];
      ui.draft = null;
      $('#modal').innerHTML = '';
      toast(T('Score saved'));
      render();
      break;
    }
    case 'forfeitT': {
      const mm = S.matches.find(x => x.id === ui.draft.id),
        lose = a.dataset.t;
      const mid = mm.id,
        ffGo = () => {
          const cur = S.matches.find(x => x.id === mid);
          if (cur) doForfeit(cur, lose);
          else toast(T('This match no longer exists. Reload the page.'));
        };
      ffGo.byId = true;
      ask(T('Record a forfeit by {0}? The other team wins.', esc(tName(lose))), T('Record the forfeit'), ffGo, true);
      break;
    } /* by id: the data may have been refreshed by another tab meanwhile */
    case 'forfeit': {
      const mm = S.matches.find(x => x.id === ui.draft.id),
        myT = onTeam(mm.home) ? mm.home : mm.away,
        f = F(mm.fmt);
      const win = myT === mm.home ? 'away' : 'home',
        n = f.fixed || Math.ceil(f.bestOf / 2);
      mm.sets = Array.from({ length: n }, (_, i) => (win === 'home' ? [f.to[i], 0] : [0, f.to[i]]));
      mm.status = 'confirmed';
      mm.forfeit = myT;
      mm.log.push({ at: Date.now(), who: S.me, k: 'reported a forfeit by {0}', a: [tName(myT)] });
      notifyTeams([mm.home === myT ? mm.away : mm.home], '{0} forfeited your match. You win by default.', [tName(myT)], '#home');
      close();
      toast(T('Forfeit recorded.'));
      render();
      break;
    }
    case 'confirm':
      m.status = 'confirmed';
      readMatchNotes(m);
      m.log.push({ at: Date.now(), who: S.me, k: 'confirmed', a: [] });
      note(m.postedBy, '{0} confirmed {1}.', [me().name, setsText(m.sets)], '#home');
      close();
      toast(T('Score confirmed.'));
      render();
      break;
    case 'dispute':
      modal(
        `${head(T('Dispute score'))}<span class="muted small">${esc(tName(m.home))} ${setsText(m.sets)} ${esc(tName(m.away))}</span><div class="field"><label for="dp">${T('What is wrong?')}</label><textarea id="dp" placeholder="${T('Set 2 was 25–23 for us')}"></textarea></div><button class="btn primary" data-act="doDispute" data-id="${m.id}">${T('Send to the organizer')}</button>`
      );
      break;
    case 'doDispute': {
      const why = $('#dp').value.trim() || T('Score is wrong');
      m.disputed = why;
      readMatchNotes(m);
      m.log.push({ at: Date.now(), who: S.me, k: 'disputed: {0}', a: [why] });
      S.orgs
        .find(o => o.id === evById(m.ev).org)
        .admins.forEach(u => note(u, 'Score disputed: {0} vs {1}. “{2}”', [tName(m.home), tName(m.away), why], '#organize'));
      close();
      toast(T('Sent to organizer'));
      render();
      break;
    }
    case 'evtab':
      ui.tab[ui.id] = a.dataset.v;
      ui.anim = 'tab';
      render();
      break;
    case 'team':
      teamModal(a.dataset.t);
      break;
    case 'teamCal':
      download(
        'sideout-' +
          tName(a.dataset.t)
            .toLowerCase()
            .normalize('NFD')
            .replace(/[^a-z0-9]+/g, '-') +
          '.ics',
        teamIcs(a.dataset.t)
      );
      break;
    case 'bracket':
      (ui.bracketD = ui.bracketD || {})[a.dataset.d] = a.dataset.v;
      render();
      break;
    case 'tiebreak':
      tbModal(a.dataset.d);
      break;
    case 'cal':
      calModal();
      break;
    case 'dlIcs':
      download('sideout-' + T('my-matches') + '.ics', ics(myMatches(), 'Sideout · ' + me().name));
      break;
    case 'copyFeed':
      if (calFeed) copy('https://' + calFeed, T('Calendar link copied.'));
      break;
    case 'calRetry':
      calFeedErr = false;
      calModal();
      break;
    case 'copyIcs':
      copy(ics(myMatches(), 'Sideout · ' + me().name), T('Calendar text copied.'));
      break;
    case 'shareReg':
      copy(location.href.split('#')[0] + '#reg-' + a.dataset.ev, T('Registration link copied'));
      break;
    case 'register':
      ui.reg = null;
      registerModal(a.dataset.ev);
      break;
    case 'faOpen':
      if (isGuest()) {
        authModal();
        break;
      }
      faModal(a.dataset.ev);
      break;
    case 'faJoin': {
      const ev = evById(a.dataset.ev),
        div = $('#fa-div').value,
        phone = fmtPhone($('#fa-phone').value),
        nt = $('#fa-note').value.trim(),
        er = $('#faErr');
      if (!phoneOk(phone)) {
        er.textContent = T('Enter a phone number with at least 10 digits.');
        er.hidden = false;
        $('#fa-phone').focus();
        break;
      }
      a.disabled = true;
      S.faPhone = phone;
      faJoin(ev, div, phone, nt)
        .then(() => {
          close();
          toast(T('You are on the list. The captains of {0} can now recruit you.', (ev.divs.find(d => d.id === div) || {}).name || ''));
          render();
        })
        .catch(e => {
          console.warn('faJoin', e);
          a.disabled = false;
          er.textContent = faErr(e);
          er.hidden = false;
        });
      break;
    } /* 18.75 (#21): the real error, for a report from a browser where the save fails before any request leaves */
    case 'faLeave': {
      const ev = evById(a.dataset.ev);
      faLeave(ev)
        .then(() => {
          toast(T('You left the list.'));
          render();
        })
        .catch(e => toast(faErr(e)));
      break;
    }
    case 'faRec': {
      const ev = evById(a.dataset.ev),
        u = a.dataset.u,
        tid = a.dataset.t || ($('#fat-' + u) || {}).value;
      if (!tid) break;
      a.disabled = true;
      faRecruit(ev, u, tid)
        .then(f => {
          render();
          const nm = (f && f.name) || T('Player');
          /* 18.62: the number is shown now, the moment the captain accepts the player */
          if (f && f.phone && !isAdmin(ev.org))
            modal(
              `${head(T('{0} joined {1}', esc(nm), esc(team(tid).name)))}<p style="margin:0">${T('Call or text {0} to welcome them to the team.', esc(nm))}</p><a class="btn primary" href="tel:${esc(f.phone.replace(/[^0-9+]/g, ''))}">${esc(fmtPhone(f.phone))}</a><span class="hint">${T('You will find this number again on the tournament page.')}</span>`
            );
          else toast(T('{0} joined {1}.', nm, team(tid).name));
        })
        .catch(e => {
          a.disabled = false;
          toast(faErr(e));
        });
      break;
    }
    case 'cancelReg': {
      const t = a.dataset.t,
        ev = evById(team(t).ev),
        nm = tName(t),
        /* MUSE-13: the waiting-list sentence only when a team is waiting behind this one */
        d = ev.divs.find(x => x.teams.includes(t)),
        next = d && d.wait.some(w => team(w));
      ask(
        next
          ? T(
              'Withdraw {0} from {1}? Your spot goes to the next team on the waiting list. You can register again while registration is open.',
              esc(nm),
              esc(ev.name)
            )
          : T('Withdraw {0} from {1}? You can register again while registration is open.', esc(nm), esc(ev.name)),
        T('Withdraw'),
        () =>
          withdrawTeam(ev, t)
            .then(() => {
              ui.reg = null;
              toast(T('{0} is withdrawn from {1}.', nm, ev.name));
              render();
            })
            .catch(e => toast(wdErr(e))),
        true
      );
      break;
    }
    case 'editTeam':
      ui.reg = null;
      registerModal(team(a.dataset.t).ev, a.dataset.t);
      break;
    case 'rdiv':
      ui.reg.div = a.value;
      ui.reg.name = $('#rg-name')?.value ?? ui.reg.name;
      registerModal(ui.reg.ev, ui.reg.edit);
      break;
    case 'rmP':
      ui.reg.players = ui.reg.players.filter(p => p !== a.dataset.v);
      ui.reg.name = $('#rg-name')?.value ?? ui.reg.name;
      registerModal(ui.reg.ev, ui.reg.edit);
      break;
    case 'addFav':
      ui.reg.players.push(a.dataset.v);
      ui.reg.name = $('#rg-name')?.value ?? ui.reg.name;
      registerModal(ui.reg.ev, ui.reg.edit);
      break;
    case 'addEmail': {
      const em = ($('#rg-q')?.value || $('#rg-email')?.value || '').trim().toLowerCase();
      ui.reg.name = $('#rg-name')?.value ?? ui.reg.name;
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(em)) {
        const el = $('#regErr');
        el.textContent = T('Enter a full email address. Email is how Sideout knows each player.');
        el.hidden = false;
        break;
      }
      let u = Object.values(S.users).find(x => x.email === em);
      if (!u) {
        const nm = em.split('@')[0].split(/[._-]/),
          idu = 'u' + uid();
        S.users[idu] = {
          id: idu,
          first: cap(nm[0]),
          last: cap(nm[1] || ''),
          name: (cap(nm[0]) + ' ' + cap(nm[1] || '')).trim(),
          email: em,
          gender: '',
          level: 'Intermediate',
          invited: true
        };
        u = S.users[idu];
      }
      if (!ui.reg.players.includes(u.id)) ui.reg.players.push(u.id);
      registerModal(ui.reg.ev, ui.reg.edit);
      break;
    }
    case 'addGuest': {
      const q = ($('#rg-q')?.value || '').trim().replace(/\s+/g, ' ');
      if (!q) break;
      ui.reg.name = $('#rg-name')?.value ?? ui.reg.name;
      const parts = q.split(' '),
        first = cap(parts[0]),
        last = parts.slice(1).map(cap).join(' '),
        id = 'u' + uid();
      S.users[id] = {
        id,
        first,
        last,
        name: (first + ' ' + last).trim(),
        email: '',
        gender: '',
        level: 'Intermediate',
        invite: true,
        by: S.me
      };
      ui.reg.players.push(id);
      registerModal(ui.reg.ev, ui.reg.edit);
      toast(T('{0} added as a guest.', S.users[id].name));
      break;
    }
    case 'surnames': {
      const ls = ui.reg.players.map(surOf).filter(Boolean);
      ui.reg.name = ls.join(' / ');
      registerModal(ui.reg.ev, ui.reg.edit);
      break;
    }
    case 'submitReg': {
      const R = ui.reg,
        ev = evById(R.ev),
        div = ev.divs.find(d => d.id === R.div),
        admin = isAdmin(ev.org);
      R.name = ev.teamNames === 'surnames' ? R.players.map(surOf).filter(Boolean).slice(0, 3).join(' / ') : $('#rg-name').value.trim();
      const norm = x =>
        (x || '')
          .toLowerCase()
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .replace(/\s+/g, ' ')
          .trim();
      const taken = ev.divs
        .flatMap(x => x.teams.concat(x.wait))
        .some(
          x => x !== R.edit && [tName(x), team(x)?.name, String(tName(x)).split(' · ').pop()].some(n => norm(n) === norm(R.name))
        ); /* also generated names like « Mixte 01 · Hiboux » */
      const err = !R.name
        ? T('Give your team a name, or tap “Use names”.')
        : taken
          ? T('“{0}” is already taken in this tournament. Pick another name.', R.name)
          : div.minReq && R.players.length < div.min && !admin
            ? T('{0} needs at least {1} players. Add {2} more by email.', div.name, div.min, div.min - R.players.length)
            : null;
      if (err) {
        const el = $('#regErr');
        el.textContent = err;
        el.hidden = false;
        break;
      }
      if (R.edit) {
        const t = team(R.edit);
        t.name = R.name;
        t.players = R.players.slice();
        t.captain = t.players.includes(t.captain) ? t.captain : t.players[0];
        close();
        toast(T('Roster saved.'));
        render();
        break;
      }
      const full = div.teams.length >= div.max;
      const tid = addTeam(R.name, ev.id, div.id, R.players.slice(), { paid: !div.price, method: ev.online ? 'PayPal' : 'Interac' });
      S.teams[tid].captain = S.me;
      (full ? div.wait : div.teams).push(tid);
      R.players
        .filter(p => p !== S.me)
        .forEach(p => note(p, '{0} added you to {1} for {2}.', [me().name, R.name, ev.name], '#ev-' + ev.id));
      S.favs[S.me] = [...new Set([...(S.favs[S.me] || []), ...R.players.filter(p => p !== S.me)])];
      close();
      ui.tab[ev.id] = 'divisions';
      if (full) {
        toast(T('Full · you are #{0} on the waiting list', div.wait.length));
        S.orgs
          .find(o => o.id === ev.org)
          .admins.forEach(u => note(u, '{0} joined the waiting list of {1} · {2}.', [R.name, ev.name, div.name], '#organize'));
      } else if (ev.online && div.price) {
        S.teams[tid].paid = true;
        toast(T('Registered and paid'));
      } else
        toast(
          !div.price
            ? T('Registered')
            : payMode(ev) === 'etransfer'
              ? T('Registered · pay by e-transfer')
              : T('Registered · pay at the door')
        );
      go('ev', ev.id);
      if (!full && div.price && !ev.online) payModal(tid);
      break;
    }
    case 'paypal':
      team(a.dataset.t).paid = true;
      team(a.dataset.t).method = 'PayPal';
      toast(T('Paid by PayPal. Your team is active.'));
      render();
      break;
    case 'as':
      S.me = a.dataset.v;
      if (!isOrgUser()) S.mode = 'player';
      toast(T('Now viewing as {0}', me().name));
      go('home');
      break;
    case 'skin':
      S.skin = a.dataset.v;
      render();
      break;
    case 'reset':
      ask(
        T('Reset all demo data on this device?') + ' ' + T('You will also be signed out.'),
        T('Reset'),
        () => {
          const l = S.lang;
          seed();
          S.lang = l;
          ui.tab = {};
          ui.orgEv = null;
          toast(T('Demo data reset.'));
          go('home');
        },
        true
      );
      break;
    // organizer
    case 'openConsole':
      ui.op = 'home';
      ui.orgEv = a.dataset.ev;
      ui.backTo = ui.route === 'ev' ? ui.id : null;
      close();
      go('organize');
      break;
    case 'backFromConsole':
      if (ui.backTo && evById(ui.backTo)) go('ev', ui.backTo);
      else {
        ui.orgEv = null;
        go('organize');
      }
      break;
    case 'orgMode':
      S.orgMode = S.orgMode || {};
      S.orgMode[S.me] = a.checked;
      toast(a.checked ? T('Organizer mode on') : T('Organizer mode off'));
      render();
      break;
    case 'orgList':
      ui.orgEv = null;
      go('organize');
      break;
    case 'opage': {
      const before = NAV.before || navSnap();
      ui.op = a.dataset.v;
      ui.anim = 'page';
      render();
      window.scrollTo(0, 0);
      navStep(before);
      break;
    }
    case 'ofilter':
      ui.ofilter = a.dataset.v;
      render();
      break;
    case 'odiv':
      ui.odiv = a.dataset.v;
      render();
      break;
    case 'ocat': {
      const before = NAV.before || navSnap();
      ui.odiv = a.dataset.d;
      ui.op = 'cat';
      ui.anim = 'page';
      render();
      window.scrollTo(0, 0);
      navStep(before);
      break;
    }
    case 'stp': {
      const ev = OEV0();
      const k = a.dataset.k;
      const dv = +a.dataset.v;
      /* going down to 1 court per referee team (not possible while each team takes 2 courts): say first what it would cost */
      if (k === 'rules:refCourts' && dv < 0 && refCap(ev) === 2 && !ev.rules.refPair) {
        const miss = refMissing(ev, 1);
        if (miss) {
          const go1 = () => {
            stepField(k, dv);
            render();
          };
          ask(
            T('Are you sure? {0} matches would have no referee with 1 court per referee team.', miss),
            T('Yes, 1 court'),
            go1,
            false,
            T('Keep 2 courts')
          );
          break;
        }
      }
      stepField(k, dv);
      render();
      break;
    }
    case 'listedTog':
      OEV().listed = !a.checked;
      render();
      break;
    case 'forfeitPtsTog': {
      const ev = OEV();
      ev.rules.forfeitPts = a.checked;
      toast(
        a.checked ? T('Forfeit points now count in the point difference.') : T('Forfeit points no longer count in the point difference.')
      );
      render();
      break;
    }
    case 'refOther': {
      const ev = OEV();
      ev.rules.refOther = a.checked;
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      render();
      break;
    } /* 18.67 */
    case 'refPair': {
      /* 18.87 (JF): « each team takes 2 courts » */
      const ev = OEV();
      ev.rules.refPair = a.dataset.v === '1';
      /* a referee team then covers at least 2 courts (refCap, js/sched/contract.js): the number kept is the one shown and used */
      if (ev.rules.refPair && ev.rules.refCourts < refCap(ev)) {
        ev.rules.refCourts = refCap(ev);
        ev.rules.refSet = true;
      }
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      render();
      break;
    }
    case 'refPrefTog': {
      const ev = OEV();
      ev.rules.refPreferBreak = a.checked;
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      render();
      break;
    }
    case 'by2':
      ODIV().srules.by2 = a.checked;
      render();
      break;
    case 'capTog': {
      const d = ODIV(),
        f = F(d.fmt);
      d.srules.cap = a.checked ? Math.max(f.pts + 5, 30) : 0;
      render();
      break;
    }
    case 'consTog': {
      const ev = OEV(),
        d = ODIV();
      d.cons = a.checked;
      if (a.checked && !d.consAdv) d.consAdv = 2;
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      render();
      break;
    }
    case 'divMinReq': {
      const d = ODIV();
      d.minReq = a.checked;
      if (d.minReq && d.min < 2) d.min = Math.max(2, +String(d.type)[0] || 2);
      render();
      break;
    }
    case 'divSet': {
      const d = ODIV(),
        f = a.dataset.f;
      d[f] = a.dataset.v;
      if (['gender', 'type', 'level'].includes(f)) d.name = autoName(d);
      render();
      break;
    }
    case 'fkind': {
      const ev = OEV(),
        d = ODIV(),
        f = F(d.fmt),
        k = a.dataset.v,
        last = f.last !== f.pts ? f.last : 15;
      const key =
        k === 'f1'
          ? fkey('f', 1, f.pts)
          : k === 'f2'
            ? fkey('f', 2, f.pts)
            : k === 'f3'
              ? fkey('f', 3, f.pts, last)
              : fkey('b', k === 'b5' ? 5 : 3, f.pts, last);
      /* 18.36: the length follows the format (Chris: "the time must also follow the length of the games") */
      if (key !== d.fmt) {
        const was = +d.mlen || ev.slot || 30,
          now = scaleLen(was, d.fmt, key);
        if (now !== was || d.mlen) {
          d.mlen = now;
          toast(T('Length of a match: {0} min. Change it below if needed.', now));
        }
        if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      }
      d.fmt = key;
      applyFormats(ev, d);
      render();
      break;
    }
    case 'draw': {
      const ev = OEV(),
        d = ODIV();
      d.drawMode = a.dataset.v;
      makePools(d);
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      render();
      break;
    }
    case 'redraw': {
      const ev = OEV(),
        d = ODIV(),
        go2 = () => {
          makePools(d);
          if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
          toast(T('New draw'));
          render();
        };
      if (S.matches.some(m => m.ev === ev.id))
        ask(T('Redo the draw for {0}? The pools change and the schedule must be generated again.', esc(d.name)), T('Redo the draw'), go2);
      else go2();
      break;
    }
    case 'neSet': {
      const d = ui.nev;
      readNe();
      if (a.dataset.f === 'max') d.max = clamp(d.max + Number(a.dataset.v), 2, 128);
      else if (a.dataset.f === 'courts') d.courts = clamp((d.courts || 4) + Number(a.dataset.v), 1, 30);
      else if (a.dataset.f === 'days') d.days = clamp((d.days || 1) + Number(a.dataset.v), 1, 7);
      else d[a.dataset.f] = a.dataset.v;
      newEvModal();
      break;
    }
    case 'nePreset': {
      const d = ui.nev;
      readNe();
      const pr = EV_PRESETS.find(x => x.id === a.dataset.v);
      d.preset = pr.id;
      d.type = pr.type;
      (d.cats || []).forEach(c => {
        c.type = pr.type;
      });
      newEvModal();
      break;
    }
    case 'neGen': {
      const d = ui.nev;
      readNe();
      const g = a.dataset.v,
        on = d.genders.includes(g);
      if (on && d.genders.length > 1) d.genders = d.genders.filter(x => x !== g);
      else if (!on) d.genders = d.genders.concat(g);
      newEvModal();
      break;
    }
    case 'netMode': {
      const ev = OEV();
      if (ev.started) break;
      ev.netMode = a.checked ? a.dataset.v : '';
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      render();
      break;
    } /* 18.59: one or the other */
    case 'pstartOn':
      (ui.pstart = ui.pstart || {})[a.dataset.d + ':' + a.dataset.i] = true;
      render();
      {
        const el = document.querySelector(`[data-planstart="${a.dataset.d}:${a.dataset.i}"]`);
        if (el) {
          el.focus();
          try {
            el.showPicker();
          } catch (e) {}
        }
      }
      break;
    case 'pstartOff': {
      const ev = OEV(),
        d = ODIV();
      if (!d) break;
      const x = (d.plan || [])[+a.dataset.i];
      delete (ui.pstart || {})[a.dataset.d + ':' + a.dataset.i];
      if (!x || !x.startAt) {
        render();
        break;
      }
      delete x.startAt;
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      toast(T('Pool {0} starts with its category.', LET[+a.dataset.i]));
      render();
      break;
    }
    case 'prefReset': {
      const ev = OEV();
      if (ev.started) break;
      ev.divs.forEach(d => {
        delete d.prefCourts;
        delete d.prefTxt;
      });
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      render();
      break;
    }
    case 'prefTog': {
      const ev = OEV(),
        d = ODIV();
      if (!d || ev.started) break;
      const c = +a.dataset.c,
        l = new Set(d.prefCourts || []);
      if (l.has(c)) l.delete(c);
      else l.add(c);
      d.prefCourts = [...l].sort((x, y) => x - y);
      delete d.prefTxt;
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      render();
      break;
    }
    case 'etMine': {
      const ev = OEV(),
        em = (me() || {}).email;
      if (em) {
        ev.etTo = em;
        ev.etBad = false;
        render();
        toast(T('Saved.'));
      }
      break;
    }
    case 'relaySee': {
      const ev = OEV(),
        d = ODIV();
      if (!d) break;
      const p = relayPlan(ev, d);
      if (!p) {
        toast(T('Nothing to place again in this category.'));
        break;
      }
      const late = p.end > p.closeT,
        worse = p.end > p.endWas,
        hm = fTime;
      modal(`${head(T('New schedule of {0}', esc(d.name)))}
        <p style="margin:0">${p.anyPlayed ? T('The {0} matches to come are placed again from now on. Played matches stay.', p.n) : T('The {0} matches of the category are made again from its current settings.', p.n)} ${T('The {0} other matches of the tournament do not move.', p.frozen)}</p>
        <div class="banner ${late ? 'bad' : worse ? 'warn' : ''}"><span class="grow">${p.poolEnd ? T('Pools end at {0} (now: {1}).', hm(p.poolEnd), p.poolEndWas ? hm(p.poolEndWas) : '–') + ' ' : ''}${T('Last match ends at {0} (now: {1}).', hm(p.end), hm(p.endWas))}${late ? ' ' + T('That is after closing time ({0}).', hm(p.closeT)) : ''}</span></div>
        <p class="muted small" style="margin:0">${T('{0} matches change time or court.', p.moved)}</p>
        <div class="olist">${p.placed
          .slice()
          .sort((x, y) => x.start - y.start || String(x.court).localeCompare(String(y.court), undefined, { numeric: true }))
          .map(
            q =>
              `<div class="orow" style="cursor:default"><span class="num" style="min-width:64px">${hm(q.start)}</span><span class="grow"><b>${esc(tName(q.home) || slotLabel(q.hs, q))} – ${esc(tName(q.away) || slotLabel(q.as, q))}</b><span class="tm2">${cName(q.court)}${q.stage === 'pool' ? ' · ' + T('Pool {0}', q.pool) : q.label ? ' · ' + esc(q.label) : ''}${q.ref ? ' · ' + T('Referee') + ' ' + esc(tName(q.ref)) : ''}</span></span></div>`
          )
          .join('')}</div>
        <div class="row"><button class="btn primary" data-act="relayGo" data-d="${d.id}">${T('Accept')}</button><button class="btn" data-act="close">${T('Cancel')}</button></div>`);
      break;
    }
    case 'relayGo': {
      const ev = OEV(),
        d = ODIV();
      if (!d) break;
      const p = relayApply(ev, d);
      close();
      if (!p) {
        toast(T('Nothing to place again in this category.'));
        break;
      }
      if (p.refused) {
        refusedNote(p);
        render();
        break;
      }
      if (isPub(ev)) notifyTeams(d.teams, 'Schedule modified: new times for {0}. Check your matches.', [d.name], '#ev-' + ev.id);
      toast(T('New schedule for {0}. The other categories did not move.', d.name));
      render();
      break;
    }
    case 'adjustSee': {
      const ev = OEV(),
        p = adjustPlan(ev);
      if (!p) {
        ev.schedStale = false;
        markBuilt(ev);
        toast(T('Nothing to place again: every match is played or under way.'));
        render();
        break;
      }
      ui.adj = { ev: ev.id, p };
      const late = p.end > p.closeT,
        worse = p.end > p.endWas,
        hm = fTime;
      modal(`${head(T('Adjust the schedule'))}
        <p style="margin:0">${T('Played matches and matches under way stay. The {0} matches to come keep their court and time when the new settings allow it; the others are placed again in the free court time.', p.n)}</p>
        <div class="banner ${late ? 'bad' : worse ? 'warn' : ''}"><span class="grow">${T('Last match ends at {0} (now: {1}).', hm(p.end), hm(p.endWas))}${late ? ' ' + T('That is after closing time ({0}).', hm(p.closeT)) : ''}</span></div>
        <p class="muted small" style="margin:0">${T('{0} matches change time, court or length.', p.moved)}</p>
        <div class="row"><button class="btn primary" data-act="adjustGo">${T('Accept')}</button><button class="btn" data-act="close">${T('Cancel')}</button></div>`);
      break;
    }
    case 'adjustGo': {
      const ev = OEV(),
        p = adjustApply(ev, ui.adj && ui.adj.ev === ev.id ? ui.adj.p : null);
      ui.adj = null;
      close();
      if (!p) {
        render();
        break;
      }
      if (p.refused) {
        refusedNote(p);
        render();
        break;
      }
      if (isPub(ev))
        p.divs.forEach(id => {
          const d = ev.divs.find(x => x.id === id);
          if (d) notifyTeams(d.teams, 'Schedule modified: new times for {0}. Check your matches.', [d.name], '#ev-' + ev.id);
        });
      toast(p.moved ? T('Schedule adjusted: {0} matches changed.', p.moved) : T('Schedule adjusted: no match moved.'));
      render();
      break;
    }
    case 'capFix': {
      close();
      ui.op = 'cats';
      render();
      const el = $('#capSec');
      if (el) el.scrollIntoView({ block: 'start' });
      else window.scrollTo(0, 0);
      break;
    } /* 18.81: the capacity is the end of Categories */
    case 'minWay': {
      const ev = OEV();
      ev.minWay = a.dataset.v || '';
      promiseChanged(ev);
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      render();
      break;
    }
    case 'capPick': {
      if (ui.cap) {
        ui.cap.pick = +a.dataset.i;
        capDraw();
      }
      break;
    }
    case 'capUse': {
      const n = +a.dataset.n,
        c = ui.cap;
      if (!c) break;
      if (c.key === 'ne') {
        readNe();
        ui.nev.cats.forEach(x => {
          x.max = n;
        });
        newEvModal();
      } else {
        const ev = evById(c.key),
          o = c.opts.find(x => x.nPer === n);
        ev.divs.forEach(d => {
          d.max = Math.max(n, d.teams.length);
          d.maxAuto = false;
          if (o && o.mode) d.minMode = o.mode;
        });
        if (o && o.ro) ev.rules.refOther = true;
        /* 18.67: the option was found with referees from another pool */ promiseChanged(ev);
        if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
        if ($('#modal').innerHTML) close();
        /* what was announced is what gets played (review, 18.49) */ toast(
          o && o.ro
            ? T('Maximums updated: {0} teams per category. Referees from another pool are on.', n)
            : T('Maximums updated: {0} teams per category.', n)
        );
        render();
      }
      break;
    }
    case 'neCreate': {
      const d = ui.nev;
      readNe();
      if (!d.name.trim()) {
        const el = $('#neErr');
        el.textContent = T('Give the tournament a name.');
        el.hidden = false;
        break;
      }
      if (d.date < dIn(Date.now())) {
        const el = $('#neErr');
        el.textContent = T('The date is in the past. Choose today or a later day.');
        el.hidden = false;
        break;
      } /* 18.43 (Rayan: "we cannot create a tournament in the past"): nothing refused it, and a mistyped year was saved as is */
      const cats =
        d.cats && d.cats.length ? d.cats : [{ gender: d.gender || 'Coed', type: d.type || '6x6', level: 'Intermediate', max: d.max || 16 }];
      if (!srcOf(d.from)) {
        const nm = cats.map(autoName),
          dup = nm.find((x, i) => nm.indexOf(x) !== i);
        if (dup) {
          const el = $('#neErr');
          el.textContent = T('Two categories are the same ({0}). Change the category, the level or the format of one of them.', dup);
          el.hidden = false;
          break;
        }
      }
      if (!myOrgs().length) S.orgs.push({ id: 'o' + uid(), name: me().name, admins: [S.me] });
      const ev = neBuild(d);
      ui.cap = null;
      S.events.push(ev);
      ui.orgEv = ev.id;
      ui.op = srcOf(d.from) ? 'home' : 'cats';
      close();
      toast(T('Tournament created'));
      go('organize');
      if (!srcOf(d.from)) {
        capKick(ev.id);
        if (ui.cap) ui.cap.bg = true;
      } /* issue #6 (Rayan: « always »): the maximums fit the day from the start, not only once Capacity is opened */
      break;
    }
    case 'useTpl': {
      ui.nev = null;
      newEvModal();
      ui.nev.from = 'tpl:' + a.dataset.v;
      const tp = srcOf(ui.nev.from);
      Object.assign(ui.nev, { city: tp.city || ui.nev.city, venue: tp.venue || '', days: tp.days || 1 });
      newEvModal();
      break;
    }
    case 'rmTpl': {
      const t = S.templates.find(x => x.id === a.dataset.v);
      ask(
        T('Delete the template {0}?', esc(t.name)),
        T('Delete'),
        () => {
          S.templates = S.templates.filter(x => x !== t);
          toast(T('Template deleted'));
          render();
        },
        true
      );
      break;
    }
    case 'saveTpl': {
      const ev = OEV();
      S.templates = S.templates || [];
      S.templates.push({ id: 'tp' + uid(), org: ev.org, name: ev.name, at: Date.now(), data: settingsOf(ev) });
      toast(T('Saved as a template: {0}', ev.name));
      render();
      break;
    }
    case 'dupEv': {
      const ev = OEV(),
        next = Math.max(ev.date + 7 * DAY, midnight(Date.now()) + 7 * DAY);
      const cp = eventFrom(settingsOf(ev), { org: ev.org, name: ev.name + ' ' + T('(copy)'), date: midnight(next + 6 * HOUR) });
      S.events.push(cp);
      ui.orgEv = cp.id;
      ui.op = 'home';
      toast(T('Copy created. Change its name and date in Info and dates.'));
      render();
      window.scrollTo(0, 0);
      break;
    }
    case 'finishEv': {
      const ev = OEV(),
        left = S.matches.filter(m => m.ev === ev.id && !played(m)).length;
      ask(
        left
          ? `<b>${left === 1 ? T('1 match is not played yet.') : T('{0} matches are not played yet.', left)}</b><br>${T('End the tournament anyway? These matches stay unplayed and a division only gets a champion if its final was played.')}`
          : T('End the tournament? It shows as finished and the champions are announced.'),
        left ? T('End anyway') : T('End the tournament'),
        () => {
          ev.finished = true;
          ev.keepOpen = false;
          ev._fin = true;
          ev.divs.forEach(d => {
            const c = champion(ev, d);
            if (c) notifyTeams(d.teams, '{0}: {1} wins {2}. Thanks for playing!', [ev.name, tName(c), d.name], '#ev-' + ev.id);
          });
          toast(T('Tournament finished'));
          render();
        }
      );
      break;
    }
    case 'reopenEv': {
      const ev = OEV();
      ev.finished = false;
      ev.keepOpen = true;
      ev._fin = false;
      toast(T('Tournament reopened.'));
      render();
      break;
    }
    case 'poMode': {
      const ev = OEV(),
        d = ODIV(),
        hadCons = d.consAll > 0;
      d.poMode = a.dataset.v;
      const hasCons = d.consAll > 0;
      if (hadCons && !hasCons) toast(T('Each structure has its own consolation setting: turn it on below if you want one.'));
      poChanged(ev);
      render();
      break;
    }
    case 'consTogAll': {
      const ev = OEV(),
        d = ODIV(),
        rest = (d.teams.length || d.max) - d.advAll;
      if (a.checked && rest < 2) {
        a.checked = false;
        toast(T('Not enough teams left for a consolation bracket: lower the number of teams in the main bracket.'));
        break;
      }
      d.consAll = a.checked ? clamp(Math.min(8, rest), 2, rest) : 0;
      poChanged(ev);
      render();
      /* 18.61 (Rayan: « si le tableau de consolation rentre en conflit avec l'horaire, l'organisateur doit le savoir »): checked at once on the capacity trial */
      if (a.checked && !ev.started && ui.op !== 'cats')
        setTimeout(() => {
          const r = capCheck(ev);
          if (r && r.over)
            ask(
              T(
                'With this consolation, the day would end at {0}, {1} after closing time. Find how to make it fit?',
                fTime(r.end),
                capDur(r.over)
              ),
              T('Find how to make it fit'),
              () => fitStart({ key: ev.id, counts: ev.divs.map(x => Math.max(x.max, x.teams.length)) })
            );
        }, 60);
      break;
    }
    case 'exportTeams': {
      const ev = OEV(),
        q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
      const rows = [[T('Division'), T('Team'), T('Player'), 'Email', T('Status'), T('Paid')].map(q).join(',')];
      ev.divs.forEach(d =>
        d.teams
          .concat(d.wait)
          .forEach(t =>
            team(t).players.forEach(p =>
              rows.push(
                [
                  d.name,
                  tName(t),
                  S.users[p]?.name,
                  S.users[p]?.email,
                  d.wait.includes(t) ? T('Waiting list') : T('Registered'),
                  d.price ? (team(t).paid ? T('paid') : T('unpaid')) : T('Free')
                ]
                  .map(q)
                  .join(',')
              )
            )
          )
      );
      download(
        ev.name.replace(/[^\p{L}\p{N}]+/gu, '-') + '-' + T('teams') + '.csv',
        '﻿' + rows.join('\r\n'),
        'text/csv;charset=utf-8',
        T('Teams exported.')
      );
      break;
    }
    case 'exportSched': {
      const ev = OEV(),
        q = v => '"' + String(v ?? '').replace(/"/g, '""') + '"';
      const rows = [
        [T('Day'), T('Time'), T('Court'), T('Division'), T('Stage'), T('Team') + ' A', T('Team') + ' B', T('Referee'), T('Score')]
          .map(q)
          .join(',')
      ];
      S.matches
        .filter(m => m.ev === ev.id)
        .sort((a2, b2) => a2.start - b2.start || a2.court.localeCompare(b2.court, undefined, { numeric: true }))
        .forEach(m =>
          rows.push(
            [
              fDate(m.start),
              hm(m.start),
              cName(m.court),
              divOf(m)?.name,
              m.stage === 'pool' ? T('Pool {0}', m.pool) : lab(m.label),
              m.home ? tName(m.home) : slotLabel(m.hs, m),
              m.away ? tName(m.away) : slotLabel(m.as, m),
              refText(m),
              setsText(m.sets)
            ]
              .map(q)
              .join(',')
          )
        );
      download(
        ev.name.replace(/[^\p{L}\p{N}]+/gu, '-') + '-' + T('schedule') + '.csv',
        '﻿' + rows.join('\r\n'),
        'text/csv;charset=utf-8',
        T('Schedule exported.')
      );
      break;
    }
    case 'print':
      window.print();
      break;
    case 'divOpen':
      ui.openDiv = ui.openDiv || {};
      ui.openDiv[a.dataset.d] = a.dataset.o ? a.dataset.o !== '1' : !ui.openDiv[a.dataset.d];
      ui.justOpen = ui.openDiv[a.dataset.d] ? a.dataset.d : null;
      render();
      ui.justOpen = null;
      break;
    case 'player':
      playerModal(a.dataset.u);
      break;
    case 'fav': {
      const u = a.dataset.u,
        l = (S.favs[S.me] = S.favs[S.me] || []);
      if (l.includes(u)) {
        S.favs[S.me] = l.filter(x => x !== u);
        toast(T('Removed from favorites'));
      } else {
        l.push(u);
        toast(T('{0} added to favorites', S.users[u].name));
      }
      playerModal(u);
      render();
      break;
    }
    case 'pickAddr':
      pickAddr(a.dataset.i, a.dataset.for);
      break;
    case 'addrOsm': {
      const inp = document.getElementById(a.dataset.for),
        q = inp && inp.value.trim();
      if (!q || q.length < 3 || addr.osmBusy || Date.now() - (addr.osmAt || 0) < 1000) break;
      addr.osmBusy = true;
      addr.osmAt = Date.now();
      /* OpenStreetMap's rule: at most one request a second (review of 18.69) */ const box = $('#sg-' + a.dataset.for);
      if (box) box.innerHTML = `<div class="sgnone">${T('Searching…')}</div>`;
      findAddr(q, a.dataset.for, true);
      break;
    }
    case 'pzAdd': {
      const ev = OEV(),
        c = ev.dayCfg[+a.dataset.day],
        l = c.pauses || [],
        a0 = hmMin(c.start),
        b0 = hmMin(c.end);
      const from = l.length ? hmMin(l[l.length - 1].end) + 60 : 720,
        s0 = Math.max(a0, Math.min(from, b0 - 60)),
        e0 = Math.min(b0, s0 + 60);
      if (e0 <= s0) {
        toast(T('The end must be after the start.'));
        break;
      }
      c.pauses = [...l, { start: minHm(s0), end: minHm(e0), label: '' }];
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      render();
      break;
    }
    case 'pzDel': {
      const ev = OEV(),
        c = ev.dayCfg[+a.dataset.day];
      c.pauses = (c.pauses || []).filter((_, k) => k !== +a.dataset.k);
      if (!c.pauses.length) delete c.pauses;
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      render();
      break;
    }
    case 'byCourtTog': {
      const ev = OEV(),
        c = ev.dayCfg[+a.dataset.day];
      c.byCourt = a.checked ? Array.from({ length: c.courts }, () => ({ start: c.start, end: c.end })) : undefined;
      if (!a.checked) delete c.byCourt;
      syncDays(ev);
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      render();
      break;
    }
    case 'lateT': {
      const t = a.dataset.t,
        T0 = team(t);
      modal(`${head(T('Start later'))}<p style="margin:0"><b>${esc(T0.name)}</b> · ${T('The schedule will not give this team a match before this time.')}</p>
       <div class="field"><label for="late-t">${T('Not before')}</label><input type="time" id="late-t" value="${T0.notBefore || hm(evById(T0.ev).start + (evById(T0.ev).slot || 45) * MIN)}"></div>
       <label class="switch srow2"><span class="grow"><b>${T('No refereeing before either')}</b><span class="hint" style="display:block">${T('Off: the team can still referee before its first match.')}</span></span><input type="checkbox" id="late-r" ${T0.lateRefs ? 'checked' : ''}><span class="sw" aria-hidden="true"></span></label>
       <button class="btn primary" data-act="lateSave" data-t="${t}">${T('Save')}</button>${T0.notBefore ? `<button class="btn ghost" data-act="lateClear" data-t="${t}">${T('No time limit')}</button>` : ''}`);
      break;
    }
    case 'lateSave':
    case 'lateClear': {
      const t = a.dataset.t,
        T0 = team(t),
        ev = evById(T0.ev);
      if (act === 'lateClear') {
        T0.notBefore = '';
        T0.lateRefs = false;
      } else {
        const v = $('#late-t').value;
        if (!/^\d{2}:\d{2}$/.test(v)) break;
        T0.notBefore = v;
        T0.lateRefs = $('#late-r').checked;
      }
      close();
      if (S.matches.some(m => m.ev === ev.id)) {
        ev.schedStale = true;
        toast(T('Saved. Regenerate the schedule to apply it.'));
      } else toast(T('Saved.'));
      render();
      break;
    }
    case 'org':
      orgModal(a.dataset.o);
      break;
    case 'seedAuto': {
      const ev = OEV(),
        d = ev.divs.find(x => x.id === a.dataset.d);
      if (!d) break;
      const R = d.teams.map(t => [t, seedRating(ev, d, t)]),
        known = R.filter(x => x[1]),
        rest = R.length - known.length;
      if (!known.length) {
        toast(T('No past result found for these teams: the order stays as it is.'));
        break;
      }
      ask(
        (rest
          ? T('{0} of {1} teams have results in your past tournaments.', known.length, R.length)
          : T('All {0} teams have results in your past tournaments.', R.length)) +
          ' ' +
          T('They are ordered by the level they played at and the place they reached, recent results first.') +
          (rest
            ? ' ' +
              (rest === 1
                ? T('The team without a result stays after them.')
                : T('The {0} teams without a result stay after them, in their current order.', rest))
            : '') +
          '<br><br>' +
          T('You can still drag any team afterwards.'),
        T('Apply the seeding'),
        () => {
          const o = known
            .slice()
            .sort((x, y) => y[1].v - x[1].v)
            .map(x => x[0])
            .concat(R.filter(x => !x[1]).map(x => x[0]));
          d.teams.splice(0, d.teams.length, ...o);
          if (!d.manual && d.drawMode !== 'random') makePools(d);
          if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
          toast(T('Seeding applied from past results.'));
          render();
        }
      );
      break;
    }
    case 'overFix': {
      const ev = OEV();
      if (!ev || ev.started) break;
      fitStart({ ev, key: ev.id });
      break;
    }
    case 'capFit': {
      const ev = OEV();
      if (!ev || ev.started) break;
      fitStart({ key: ev.id, counts: ev.divs.map(d => Math.max(d.max, d.teams.length)) });
      break;
    } /* 18.61: before the schedule, on the capacity trial */
    case 'fitApply': {
      const f = ui.fit,
        ev = f && evById(f.key);
      if (!ev) break;
      const v = a.dataset.i;
      ui.fit = null;
      close();
      /* review of 18.61: the levers point at categories by rank; if the tournament changed meanwhile, they could change the wrong one */
      if (fitSig(ev) !== f.sig) {
        toast(T('The tournament changed while the changes were being tried. Open « Make the day fit » again.'));
        render();
        break;
      }
      if (v === 'close') {
        const last = ev.days - 1,
          c = ev.dayCfg[last],
          old = c.end,
          to = Math.ceil(f.base.end / (5 * MIN)) * 5 * MIN,
          hmv = hm(to);
        c.end = hmv;
        (c.byCourt || []).forEach(x => {
          if (x.end === old) x.end = hmv;
        });
        toast(T('Closing time is now {0}.', fTime(to)));
      } else {
        const r = fitResults(f)[+v];
        if (!r) break;
        const undo = evSnap(ev);
        try {
          r.set.forEach(k => f.L[k].apply(ev));
          ev.divs.forEach(d => applyFormats(ev, d));
        } catch (e) {
          undo();
          toast(T('This change could not be applied. Nothing was changed.'));
          render();
          break;
        }
      }
      if (S.matches.some(m => m.ev === ev.id)) {
        buildEvent(ev);
        const o = overHours(ev);
        toast(
          o
            ? T('Applied, but {0} matches still end after closing time.', o.n)
            : T('Applied: the day now ends at {0}.', fTime(Math.max(...S.matches.filter(m => m.ev === ev.id).map(mEnd))))
        );
      } else if (v !== 'close') toast(T('Applied. The capacity is worked out again.'));
      render();
      break;
    }
    case 'divStartClear': {
      const ev = OEV(),
        d = ev.divs.find(x => x.id === a.dataset.d);
      if (d) {
        d.startAt = '';
        if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      }
      render();
      break;
    }
    case 'buildPo':
      doBuildPo(OEV());
      break;
    case 'pushOn':
      enablePush();
      break;
    case 'pushYes':
      $('#pushbar')?.remove();
      enablePush();
      break;
    case 'pushNo':
      pushNever();
      break;
    case 'pushOff':
      disablePush();
      break;
    case 'dataMode':
      if ((a.dataset.v === 'live') !== LIVE) setLive(a.dataset.v === 'live');
      break;
    case 'rgMore': {
      ui.rgAll = true;
      const box = $('#rg-res');
      if (box) box.innerHTML = playerResults($('#rg-q')?.value || '');
      break;
    }
    case 'orgPick':
      ui.orgQ = '';
      orgPicker();
      break;
    case 'orgSet':
      ui.disc.org = a.dataset.o || '';
      close();
      render();
      break;
    case 'tbExplain':
      tbExplain(a.dataset.ev, a.dataset.d, a.dataset.p);
      break;
    case 'thirdTog': {
      const ev = OEV(),
        d = ODIV();
      d.third = a.checked;
      poChanged(ev);
      render();
      break;
    }
    case 'theme':
      S.theme = a.dataset.v;
      render();
      break;
    case 'pubView':
      ui.pubView = a.dataset.v;
      render();
      break;
    case 'schedView':
      ui.schedView = a.dataset.v;
      render();
      break;
    case 'showPastOrg':
      ui.showPastOrg = a.dataset.v === '1';
      render();
      break;
    case 'showPast':
      ui.showPast = a.dataset.v === '1';
      ui.pastMine = false;
      render();
      break;
    case 'pastMine':
      ui.pastMine = !ui.pastMine;
      render();
      break;
    case 'hlTeam':
      ui.hlTeam = a.dataset.t && ui.hlTeam !== a.dataset.t ? a.dataset.t : null;
      render();
      break;
    case 'dndCancel':
      dndEnd();
      toast(T('Move cancelled'));
      break;
    case 'undoMove':
      undoMove();
      break;
    case 'daysModal':
      daysModal();
      break;
    case 'redoModal':
      redoModal();
      break;
    case 'planSet':
    case 'planSize':
    case 'planType':
    case 'planRm':
    case 'planAdd': {
      const ev = OEV(),
        d = ODIV(),
        P = ensurePlan(d),
        i = +a.dataset.i;
      if (act === 'planRm')
        Object.keys(ui.pstart || {}).forEach(k => {
          if (k.startsWith(d.id + ':')) delete ui.pstart[k];
        }); /* the pools after it move up a place */
      if (act === 'planSet' && a.dataset.mode) d.minMode = a.dataset.mode;
      if (act === 'planSet')
        d.plan = a.dataset.v.split(',').map(x => {
          const [sz, g] = x.split(':');
          return { size: parseInt(sz, 10), cross: /x/.test(sz), games: +g || 0 };
        });
      if (act === 'planSize') P[i].size = clamp((+P[i].size || 0) + Number(a.dataset.v), 2, 16);
      if (act === 'planType') {
        P[i].cross = a.dataset.v === '1';
        P[i].swiss = a.dataset.v === '2';
        if (P[i].swiss && !P[i].rounds) P[i].rounds = 4;
        P[i].games = 0;
        P[i].seq = null;
      }
      if (act === 'planRm') P.splice(i, 1);
      if (act === 'planAdd')
        P.push({ size: Math.max(2, d.teams.length - P.reduce((x, y) => x + (+y.size || 0), 0)) || 4, cross: false, games: 0 });
      if (act !== 'planType') d.plan.forEach(x => (x.seq = null));
      if (planOk(d)) makePools(d);
      if (d.minMode === 'po') coverAll(d);
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      render();
      break;
    }
    case 'allPlayoffs': {
      const ev = OEV(),
        d = ODIV(),
        mx = Math.max(...d.pools.map(p => p.teams.length));
      void mx;
      coverAll(d);
      poChanged(ev);
      toast(T('Every team now goes to the playoffs (main bracket or consolation).'));
      render();
      break;
    }
    case 'seqMove':
    case 'seqTop':
    case 'seqRm':
    case 'seqAdd':
    case 'seqReset': {
      const ev = OEV(),
        d = ODIV(),
        i = +a.dataset.i,
        p = d.pools[i],
        P = ensurePlan(d);
      if (!p || !P[i]) break;
      (ui.seqOpen = ui.seqOpen || {})[d.id + ':' + i] = true;
      if (act === 'seqReset') P[i].seq = null;
      else {
        const pos = t => p.teams.indexOf(t) + 1,
          L = P[i].seq && P[i].seq.length ? P[i].seq.slice() : poolMatches(d, p).map(([x, y]) => [pos(x), pos(y)]),
          k = +a.dataset.k;
        if (act === 'seqMove') {
          const j = k + Number(a.dataset.v);
          if (j >= 0 && j < L.length) [L[k], L[j]] = [L[j], L[k]];
        }
        if (act === 'seqTop' && k > 0) L.unshift(L.splice(k, 1)[0]); /* 18.24 (Chris, 1 Dec.: "put it in game 1") */
        if (act === 'seqRm') L.splice(k, 1);
        if (act === 'seqAdd') {
          const n = p.teams.length;
          let pr = null;
          for (let x = 1; x <= n && !pr; x++)
            for (let y = x + 1; y <= n && !pr; y++) if (!L.some(([u, v]) => (u === x && v === y) || (u === y && v === x))) pr = [x, y];
          L.push(pr || [1, 2]);
          toast(T('Match added at the end: change its teams in the boxes.'));
        }
        P[i].seq = L;
      }
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      render();
      break;
    }
    case 'pdCancel':
      pdEnd();
      break;
    case 'gridZoom':
      S.gridZoom = a.dataset.v;
      render();
      document.querySelectorAll('.gscroll').forEach(g => {
        g.scrollLeft = 0;
      });
      break; /* columns of another width: the kept position would land on an unrelated court */
    case 'gscroll': {
      const sc = $('#gs-' + a.dataset.d),
        col = sc?.querySelector('.gh:not(.gsticky)');
      if (sc) sc.scrollBy({ left: +a.dataset.v * ((col?.offsetWidth || 160) + 1), behavior: 'smooth' });
      break;
    }
    case 'spots':
      ui.disc.spots = !ui.disc.spots;
      render();
      break;
    case 'distance':
      distModal();
      break;
    case 'radius':
      S.radius = +a.dataset.v;
      distModal();
      render();
      break;
    case 'myLoc':
      myLoc();
      break;
    case 'fToggle':
      ui.fOpen = !ui.fOpen;
      render();
      break;
    case 'qOpen':
      ui.qOpen = true;
      render();
      setTimeout(() => $('#d-q')?.focus(), 30);
      break;
    case 'qClose':
      ui.qOpen = false;
      ui.disc.q = '';
      render();
      break;
    case 'clearDisc':
      ui.qOpen = false;
      if (S.loc) S.radius = 0;
      Object.assign(ui.disc, { org: '', q: '', city: '', days: 'any', level: '', type: '', gender: '', spots: false });
      render();
      break;
    case 'orgtab':
      ui.orgTab = a.dataset.v;
      render();
      break;
    case 'toggleReg': {
      const ev = OEV();
      ev.regOpen = !ev.regOpen;
      if (!ev.regOpen) ev.regEnd = Math.min(ev.regEnd, Date.now());
      else {
        ev.regEnd = Math.max(ev.regEnd, Date.now() + 7 * DAY);
        ev.divs.forEach(d => promoteNext(ev, d));
      }
      render();
      break;
    }
    case 'start': {
      const ev = OEV(),
        n = ev.divs.reduce((s, d) => s + d.teams.length, 0);
      ask(
        T(
          'Starting creates the pools and playoffs from the {0} registered teams, publishes the schedule to players, closes registration and locks rosters. You can still change settings and rebuild afterwards.',
          n
        ),
        T('Start the tournament'),
        () => startEv(ev)
      );
      break;
    }
    case 'unstart': {
      const ev = OEV(),
        scored = S.matches.some(x => x.ev === ev.id && played(x));
      ask(
        scored
          ? T(
              'Scores are already entered. Going back hides the schedule from players and unlocks rosters; scores are kept until you rebuild.'
            )
          : T('Go back to configuration? Players will no longer see the schedule and rosters unlock.'),
        T('Back to configuration'),
        () => {
          ev.started = false;
          toast(T('Back to configuration'));
          render();
        }
      );
      break;
    }
    case 'build': {
      const ev = OEV(),
        scored = S.matches.some(x => x.ev === ev.id && played(x));
      if (poOnly(ev)) {
        doBuildPo(ev);
        break;
      }
      takeWay(ev); /* issue #8: the schedule follows the way the status bar announced */
      const run = () => {
        toast(T('Building the schedule…'), null, true);
        setTimeout(run0, 40);
      }; /* let the message show before the work (a few seconds for a big tournament) */
      const run0 = () => {
        buildEvent(ev);
        refMissing(ev, refCap(ev), S.matches.filter(m => m.ev === ev.id && noRefM(m)).length);
        ui.orgTab = 'schedule';
        offerCut(ev);
        setTimeout(() => {
          findDelays(ev, delayRefresh);
          delayRefresh(ev)();
        }, 400);
        const miss = S.matches.filter(x => x.ev === ev.id && noRefM(x)).length;
        if (miss && refCap(ev) === 1)
          setTimeout(
            () =>
              ask(
                T('Are you sure? {0} matches have no referee with 1 court per referee team.', miss),
                T('Switch to 2 courts'),
                () => {
                  ev.rules.refCourts = 2;
                  buildEvent(ev);
                  toast(T('Schedule built · every match has a referee'));
                  render();
                },
                false,
                T('Keep 1 court')
              ),
            50
          );
        if (ev.started)
          notifyTeams(
            ev.divs.flatMap(d => d.teams),
            'Schedule modified: {0}. Check your new times.',
            [ev.name],
            '#ev-' + ev.id
          );
        toast(miss ? T('Schedule built · {0} matches need a referee', miss) : T('Schedule built · every match has a referee'));
        render();
      };
      const has = S.matches.some(x => x.ev === ev.id),
        seen = !!a.dataset.ok;
      if (seen) close(); /* from the preview window (18.91): it was the confirmation */
      scored
        ? ask(T('Rebuilding deletes the scores already entered for this tournament.'), T('Rebuild schedule'), run, true)
        : has && !seen
          ? ask(
              T('Rebuild the schedule? Matches you moved and referees you picked by hand will be replaced.'),
              T('Rebuild schedule'),
              run,
              true
            )
          : run();
      break;
    }
    case 'delayDiv':
    case 'undoDelay': {
      const ev = OEV(),
        r = ev.report || {},
        p = act === 'delayDiv' ? (r.delays || [])[+a.dataset.v] : r.undo,
        d = p && ev.divs.find(x => x.id === p.div);
      if (!d) break;
      const go = () => {
        const had = d.startAt || '',
          base = r.base;
        d.startAt = act === 'delayDiv' ? p.to : p.had || '';
        buildEvent(ev, base);
        if (act === 'delayDiv') ev.report.undo = { div: d.id, from: p.from, to: p.to, had };
        render();
        toast(T('{0} starts at {1}', d.name, (d.startAt || dayCfg(ev, 0).start).replace(/^0/, '').replace(':', ' h ')));
        setTimeout(() => {
          findDelays(ev, delayRefresh);
          delayRefresh(ev)();
        }, 400);
      };
      isPub(ev) ? ask(T('The schedule is published: the teams will see the new times.'), T('Apply'), go) : go();
      break;
    }
    case 'pickSched': {
      const ev = OEV(),
        al = ((ev.report || {}).alts || [])[+a.dataset.v];
      if (!al) break;
      const scored = S.matches.some(x => x.ev === ev.id && played(x));
      const go = () => {
        buildEvent(ev, ev.report.base, al.sig);
        if (ev.started)
          notifyTeams(
            ev.divs.flatMap(d => d.teams),
            'Schedule modified: {0}. Check your new times.',
            [ev.name],
            '#ev-' + ev.id
          );
        render();
        toast(ev.report.picked ? T('Option applied') : T('Recommended schedule restored'));
        setTimeout(() => {
          findDelays(ev, delayRefresh);
          delayRefresh(ev)();
        }, 400);
      }; /* back on the recommended schedule: its start-later proposals come back */
      scored
        ? ask(T('Rebuilding deletes the scores already entered for this tournament.'), T('Rebuild schedule'), go, true)
        : isPub(ev)
          ? ask(
              T('The schedule is published: the teams will see the new times.'),
              al.rec ? T('Back to the recommended schedule') : T('Take this option'),
              go
            )
          : go();
      break;
    }
    case 'fillRefs': {
      const n = fillMissingRefs(OEV());
      toast(n ? T('{0} referees assigned', n) : T('No free team found. Pick one by hand.'));
      render();
      break;
    }
    case 'fixRefs':
      if ($('#modal').innerHTML) close();
      ui.op = 'schedule';
      ui.onlyNoRef = true;
      ui.hlTeam = null;
      render();
      break; /* 18.83: a team picked earlier would hide the matches to fix */
    case 'genTest': {
      const ev = OEV(),
        d = ODIV(),
        room = d.max - d.teams.length,
        n = Math.min(room, clamp(+$('#gt-n-' + d.id).value || room, 1, 64)),
        p = clamp(+$('#gt-p-' + d.id).value || d.min, 1, 15);
      if (n <= 0) {
        toast(T('This division is full. Add spots to generate more test teams.'));
        break;
      }
      genTest(ev, d, n, p);
      toast(T('{0} test teams of {1} players added to {2}', n, p, d.name));
      render();
      break;
    }
    case 'rmTest': {
      const ev = OEV(),
        d = ODIV();
      ask(
        T('Remove the test teams from {0}? A schedule that uses them is cleared.', esc(d.name)),
        T('Remove'),
        () => {
          const n = rmTest(ev, d);
          toast(T('{0} test teams removed', n));
          render();
        },
        true
      );
      break;
    }
    case 'max': {
      const ev = OEV(),
        d = ODIV(),
        lo = Math.max(2, d.teams.length);
      if (d.max + Number(a.dataset.v) < lo) {
        toast(T('{0} teams are already registered.', d.teams.length));
        break;
      }
      d.max = d.max + Number(a.dataset.v);
      if (+a.dataset.v > 0) promoteNext(ev, d);
      render();
      break;
    }
    case 'paid': {
      const t = team(a.dataset.t);
      t.paid = !t.paid;
      if (a.closest('#paycard')) toast(t.paid ? T('{0} marked paid', t.name) : T('{0} marked unpaid', t.name));
      render();
      break;
    }
    case 'payPaid':
      ui.payPaid = !ui.payPaid;
      render();
      break;
    case 'payCfg':
      ui.op = 'info';
      render();
      window.scrollTo(0, 0);
      setTimeout(() => {
        const el = $('#ef-et') || $('#ef-pay');
        if (el) {
          el.scrollIntoView({ block: 'center' });
          el.focus();
        }
      }, 60);
      break;
    case 'payInfo':
      payModal(a.dataset.t);
      break;
    case 'copyEt':
      copy(a.dataset.v, T('Address copied.'));
      break;
    case 'emailsDue': {
      const ev = evById(ui.orgEv),
        list = [
          ...new Set(
            ev.divs
              .filter(d => d.price > 0)
              .flatMap(d => d.teams)
              .map(team)
              .filter(t => !t.paid)
              .flatMap(t => t.players)
              .map(p => S.users[p]?.email)
              .filter(Boolean)
          )
        ];
      copy(list.join(', '), T('{0} emails copied.', list.length));
      break;
    }
    case 'withdraw': {
      const t = a.dataset.t,
        ev = evById(team(t).ev),
        d = ev.divs.find(x => x.id === team(t).div);
      if (S.matches.some(m => m.ev === ev.id && [m.home, m.away, m.ref].includes(t))) {
        modal(`${head(T('{0} will not be there', esc(tName(t))))}<p style="margin:0">${T('Remove the team and adjust the schedule with as few changes as possible: every other team keeps its times, only some opponents change.')}</p>${(() => {
          const pl = S.matches.filter(m => m.ev === ev.id && played(m) && (m.home === t || m.away === t)).length,
            rf = S.matches.filter(m => m.ev === ev.id && !played(m) && m.ref === t).length;
          return pl || rf
            ? `<ul class="small" style="margin:0;padding-left:18px">${pl ? `<li>${T('Its {0} played matches stay in the history but no longer count in the standings.', pl)}</li>` : ''}${rf ? `<li>${rf === 1 ? T('Its referee duty goes to a free team (if none is free, the match is flagged).') : T('Its {0} referee duties go to free teams (a match with no free team is flagged).', rf)}</li>` : ''}</ul>`
            : '';
        })()}
         <button class="btn primary" data-act="absentGo" data-d="${d.id}" data-t="${t}">${T('Remove and adjust the schedule')}</button>
         ${(() => {
           const p3 = absent3Plan(ev, d, t, false);
           return p3
             ? `<div class="banner"><span class="grow">${T('Pool {0} would have {1} teams: {2} matches each instead of {3}. In 3 sets ({4}), every team plays about as much as planned, and no other match of the day moves.', p3.letter, p3.n, p3.n - 1, p3.nWas - 1, esc(shortFmt(p3.key)))}</span></div><button class="btn" data-act="absent3" data-t="${t}">${T('See the pool in 3 sets')}</button>`
             : '';
         })()}
         ${ev.started ? '' : `<button class="btn" data-act="withdrawOnly" data-d="${d.id}" data-t="${t}">${T('Remove only (the schedule will have to be generated again)')}</button>`}
         <button class="btn ghost" data-act="close">${T('Cancel')}</button>`);
        break;
      }
      ask(
        T('Remove {0} from {1}? If a team is waiting, it takes the spot.', esc(tName(t)), esc(d.name)),
        T('Remove'),
        () => {
          const w = d.wait[0];
          d.teams = d.teams.filter(x => x !== t);
          note(team(t).captain, '{0} was removed from {1}.', [tName(t), ev.name], '');
          promoteNext(ev, d);
          toast(w && d.teams.includes(w) ? T('Removed · {0} takes the spot', tName(w)) : T('Removed'));
          render();
        },
        true
      );
      break;
    }
    case 'absent3': {
      const t = a.dataset.t,
        ev = evById(team(t).ev),
        d = ev.divs.find(x => x.id === team(t).div),
        p3 = absent3Plan(ev, d, t, false);
      if (!p3) {
        toast(T('This pool can no longer switch to 3 sets.'));
        break;
      }
      modal(`${head(T('Pool {0} in 3 sets', p3.letter))}<p style="margin:0">${T('{0} is removed. The {1} matches of the pool are played in 3 sets ({2}, {3} min each). No other match of the day moves.', esc(tName(t)), p3.placed.length, esc(shortFmt(p3.key)), p3.L)}</p>
        <div class="olist">${p3.placed
          .slice()
          .sort((x, y) => x.start - y.start)
          .map(
            q =>
              `<div class="orow" style="cursor:default"><span class="num" style="min-width:64px">${fTime(q.start)}</span><span class="grow"><b>${esc(tName(q.home))} – ${esc(tName(q.away))}</b><span class="tm2">${cName(q.court)}${q.ref ? ' · ' + T('Referee') + ' ' + esc(tName(q.ref)) : ''}</span></span></div>`
          )
          .join('')}</div>
        <p class="muted small" style="margin:0">${T('The pool ends at {0} (it was planned to end at {1}).', fTime(p3.end), fTime(p3.endWas))}</p>
        <div class="row"><button class="btn primary" data-act="absent3Go" data-t="${t}">${T('Accept')}</button><button class="btn" data-act="withdraw" data-t="${t}">${T('Back')}</button></div>`);
      break;
    }
    case 'absent3Go': {
      const t = a.dataset.t,
        ev = evById(team(t).ev),
        d = ev.divs.find(x => x.id === team(t).div),
        name = tName(t),
        cap = team(t).captain,
        p3 = absent3Plan(ev, d, t, true);
      if (!p3) {
        toast(T('This pool can no longer switch to 3 sets.'));
        close();
        render();
        break;
      }
      if (p3.refused) {
        close();
        refusedNote(p3);
        render();
        break;
      }
      note(cap, '{0} was removed from {1}.', [name, ev.name], '');
      notifyTeams(p3.teams, 'Schedule modified: your pool now plays 3 sets ({0} is absent). Check your new times.', [name], '#ev-' + ev.id);
      close();
      toast(T('Pool {0} now plays in 3 sets.', p3.letter));
      render();
      break;
    }
    case 'withdrawOnly': {
      const t = a.dataset.t,
        ev = evById(team(t).ev),
        d = ev.divs.find(x => x.id === team(t).div);
      close();
      d.teams = d.teams.filter(x => x !== t);
      note(team(t).captain, '{0} was removed from {1}.', [tName(t), ev.name], '');
      promoteNext(ev, d);
      toast(T('Removed'));
      render();
      break;
    }
    case 'absentGo': {
      const t = a.dataset.t,
        ev = evById(team(t).ev),
        d = ev.divs.find(x => x.id === team(t).div),
        name = tName(t);
      const r = absentTeam(ev, d, t);
      if (r.refused) {
        close();
        refusedNote(r);
        render();
        break;
      }
      r.changes
        .filter(c => c.forfeit)
        .forEach(c =>
          notifyTeams(
            [c.m.home, c.m.away].filter(x => x !== t),
            '{0} forfeited your match. You win by default.',
            [name],
            '#home'
          )
        );
      const why = { merge: T('opponent who was already there'), morning: T('team already at the gym'), ref: T('team that was refereeing') };
      r.changes
        .filter(c => !c.cancel && !c.forfeit)
        .forEach(c =>
          notifyTeams(
            [c.m.home, c.m.away],
            'Schedule modified: {0} vs {1} at {2} ({3} is absent).',
            [tName(c.m.home), tName(c.m.away), `${fDay(c.m.start)} ${fTime(c.m.start)}, ${cName(c.m.court)}`, name],
            '#ev-' + ev.id
          )
        );
      (r.moved || []).forEach(m =>
        notifyTeams(
          [m.ref],
          'Referee duty: {0} vs {1}, {2}.',
          [
            tName(m.home) || slotLabel(m.hs, m),
            tName(m.away) || slotLabel(m.as, m),
            `${fDay(m.start)} ${fTime(m.start)}, ${cName(m.court)}`
          ],
          '#ev-' + ev.id
        )
      );
      r.changes
        .filter(c => c.lost)
        .forEach(c =>
          notifyTeams(
            [c.lost],
            'Schedule modified: your match at {0} is cancelled ({1} is absent).',
            [`${fDay(c.m.start)} ${fTime(c.m.start)}`, name],
            '#ev-' + ev.id
          )
        );
      modal(`${head(T('{0} removed', esc(name)))}
       <p style="margin:0">${T('Every other team keeps its times.')}</p>
       ${
         r.changes.length
           ? `<div class="stack" style="gap:6px">${r.changes
               .map(
                 c =>
                   `<div class="banner ${c.cancel ? '' : 'good'}"><span class="grow"><span class="lbl">${fDay(c.m.start)} ${fTime(c.m.start)} · ${esc(cName(c.m.court))}</span><br>${
                     c.forfeit
                       ? T('{0} wins by forfeit.', tl(c.m.home === t ? c.m.away : c.m.home))
                       : c.cancel
                         ? c.moved
                           ? T('Match removed: {0} now plays earlier (see above).', tl(c.moved))
                           : T('Match cancelled: {0} plays one game fewer.', tl(c.lost)) +
                             (() => {
                               const nx = S.matches
                                 .filter(
                                   m =>
                                     m.ev === ev.id &&
                                     !played(m) &&
                                     (m.home === c.lost || m.away === c.lost) &&
                                     midnight(m.start) === midnight(c.m.start) &&
                                     m.start > c.m.start
                                 )
                                 .sort((x, y) => x.start - y.start)[0];
                               return nx &&
                                 !S.matches.some(
                                   m =>
                                     m.ev === ev.id &&
                                     (m.home === c.lost || m.away === c.lost) &&
                                     midnight(m.start) === midnight(c.m.start) &&
                                     m.start < c.m.start
                                 )
                                 ? ' ' + T('Its first match is now at {0}.', fTime(nx.start))
                                 : '';
                             })()
                         : `<b>${tl(c.m.home)} ${T('vs')} ${tl(c.m.away)}</b><span class="hint" style="display:block">${T('{0} replaces {1}', tl(c.P), esc(name))} · ${why[c.how]}</span>`
                   }</span></div>`
               )
               .join('')}</div>`
           : `<span class="hint">${T('No match to change.')}</span>`
       }
       ${r.bracket === 'redrawn' ? `<span class="hint">${T('The playoff brackets were redrawn, each round at its own length.')}</span>` : ''}
       ${r.noRef.length ? `<div class="banner bad" style="flex-direction:column;align-items:flex-start"><b>${r.noRef.length === 1 ? T('1 match has no referee: no team is free at that time.') : T('{0} matches have no referee: no team is free at that time.', r.noRef.length)}</b><span class="small">${r.noRef.map(m => `${fDay(m.start)} ${fTime(m.start)} · ${esc(cName(m.court))}`).join('<br>')}</span><button class="btn sm" data-act="fixRefs">${T('Pick a referee')}</button></div>` : ''}
       ${r.doubled && r.doubled.length ? `<div class="banner warn" style="flex-direction:column;align-items:flex-start"><b>${T('No free team: some teams referee 2 courts at the same time.')}</b><span class="small">${r.doubled.map(m => `${esc(tName(m.ref))} · ${fDay(m.start)} ${fTime(m.start)} · ${esc(cName(m.court))}`).join('<br>')}</span><button class="btn sm" data-act="fixRefs">${T('Pick a referee')}</button></div>` : !r.noRef.length && r.refsMoved ? `<span class="hint">${r.refsMoved === 1 ? T('Its referee duty went to another team.') : T('Its {0} referee duties went to other teams.', r.refsMoved)}</span>` : ''}
       <span class="hint">${T('The teams concerned were notified.')}</span>
       <button class="btn primary" data-act="close">${T('OK')}</button>`);
      render();
      break;
    }
    case 'promote': {
      const ev = OEV(),
        d = ODIV(),
        t = a.dataset.t;
      if (d.teams.length >= d.max) {
        toast(T('This division is full. Add a spot or remove a team first.'));
        break;
      }
      d.wait = d.wait.filter(x => x !== t);
      d.teams.push(t);
      note(team(t).captain, '{0} is in {1} · {2}.', [tName(t), ev.name, d.name], '#ev-' + ev.id);
      render();
      break;
    }
    case 'emails': {
      const ev = OEV();
      const em = [
        ...new Set(
          ev.divs.flatMap(d =>
            d.teams.flatMap(t =>
              team(t)
                .players.map(p => S.users[p]?.email)
                .filter(Boolean)
            )
          )
        )
      ];
      copy(em.join(', '), T('{0} emails copied.', em.length));
      break;
    }
    case 'move':
      moveModal(id);
      break;
    case 'doMove': {
      const t = new Date($('#mv-t').value).getTime(),
        c = $('#mv-c').value;
      if (!t) {
        toast(T('Pick a date and a time.'));
        break;
      }
      const iss = moveIssues(m, t, c);
      if (iss.length && !a.dataset.force) {
        const el = $('#mvErr');
        el.innerHTML =
          iss.join('<br>') + ` <button class="btn sm" data-act="doMove" data-id="${m.id}" data-force="1">${T('Move anyway')}</button>`;
        el.hidden = false;
        el.scrollIntoView({ block: 'nearest' });
        toast(T('Not moved yet: see the conflict.'));
        break;
      }
      const was = `${fDay(m.start)} ${fTime(m.start)}, ${cName(m.court)}`;
      m.start = t;
      m.court = c;
      m.log.push({ at: Date.now(), who: S.me, k: 'moved the match from {0}', a: [was] });
      if (evById(m.ev).started)
        notifyTeams(
          [m.home, m.away, m.ref],
          'Schedule modified: {0} vs {1} moved from {2} to {3}.',
          [tName(m.home), tName(m.away), was, `${fDay(t)} ${fTime(t)}, ${cName(c)}`],
          '#ev-' + m.ev
        );
      close();
      toast(T('Moved · teams notified'));
      render();
      break;
    }
    case 'annDel': {
      const ev = OEV(),
        at = +a.dataset.v,
        an = S.ann.find(x => x.ev === ev.id && x.at === at);
      if (!an) break;
      ask(T('Delete this announcement? It disappears from the tournament page and from players’ notifications.'), T('Delete'), () => {
        S.ann = S.ann.filter(x => x !== an);
        S.notes = S.notes.filter(n => !(n.k === '{0}: {1}' && n.a && n.a[0] === ev.name && n.a[1] === an.text));
        toast(T('Announcement deleted.'));
        render();
      });
      break;
    }
    case 'announce': {
      const txt = $('#ann').value.trim();
      if (!txt) break;
      const ev = OEV();
      S.ann.push({ ev: ev.id, at: Date.now(), text: txt });
      notifyTeams(
        ev.divs.flatMap(d => d.teams),
        '{0}: {1}',
        [ev.name, txt],
        '#ev-' + ev.id
      );
      toast(T('Sent to every player.'));
      render();
      break;
    }
    case 'newEv':
      ui.nev = null;
      newEvModal();
      break;
    case 'orgStart':
      S.orgMode = S.orgMode || {};
      S.orgMode[S.me] = true;
      save();
      ui.nev = null;
      newEvModal();
      break;
    case 'addDiv': {
      const ev = OEV(),
        d0 = ev.divs[0],
        base = d0 ? JSON.parse(JSON.stringify(d0)) : {};
      ['id', 'name', 'teams', 'wait', 'pools', 'poolCount', 'poolSize', 'prefCourts', 'prefTxt', 'startAt'].forEach(k => {
        base[k] = undefined;
      });
      ev.divs.push(newDiv(ev, Object.fromEntries(Object.entries(base).filter(([, v]) => v !== undefined))));
      const nd = ev.divs[ev.divs.length - 1];
      nd.name = autoName(nd);
      {
        const used = ev.divs.filter(x => x !== nd).map(x => x.name);
        if (used.includes(nd.name)) {
          const g = ['Coed', 'Men', 'Women'].find(x => !used.includes(autoName(Object.assign({}, nd, { gender: x }))));
          if (g) {
            nd.gender = g;
            nd.name = autoName(nd);
          }
        }
        let k = 2,
          nm = nd.name;
        while (used.includes(nm)) nm = nd.name + ' ' + k++;
        nd.name = nm;
      }
      if (ui.op !== 'divs' && ui.op !== 'cats') {
        ui.op = 'cat';
        ui.odiv = nd.id;
        window.scrollTo(0, 0);
      }
      render();
      break;
    }
    case 'rmDiv': {
      const ev = OEV();
      ev.divs = ev.divs.filter(d => d.id !== a.dataset.d);
      if (ui.op === 'cat') ui.op = 'home';
      render();
      break;
    }
    case 'rmEv': {
      const ev = evById(a.dataset.v || ui.orgEv);
      if (ev) ask(delMsg(ev), T('Delete the tournament'), () => rmTournament(ev.id), true);
      break;
    }
    case 'openReg': {
      const ev = OEV();
      if (!ev.venue.trim() || !ev.divs.length) {
        ui.op = ev.divs.length ? 'info' : 'home';
        render();
        window.scrollTo(0, 0);
        if (!ev.divs.length) {
        } else
          setTimeout(() => {
            const el = $('#ef-venue');
            if (el) {
              el.classList.add('need');
              el.scrollIntoView({ block: 'center' });
              el.focus({ preventScroll: true });
            }
          }, 0);
        toast(!ev.divs.length ? T('Add a division first') : T('Add a venue first'));
        break;
      }
      if (a.dataset.force) {
        if ($('#modal').innerHTML) close();
      } else {
        const c = capCheck(ev);
        if (c) {
          modal(
            `${head(T('The day does not fit yet'))}<p style="margin:0">${c.far ? T('With your maximums ({0}), there are far too many matches for the day ({1} pool matches for about {2} places).', c.cur.join(' + '), c.pool, c.room) : T('With your maximums ({0}), the final would end at {1}, {2} after closing time.', c.cur.join(' + '), fTime(c.end), capDur(c.over))}</p><p class="muted small" style="margin:0">${T('Teams sign up for a number of teams and a format. It is much easier to fix it now than once they are registered.')}</p><div class="row"><button class="btn primary" data-act="capFix">${T('See what fits')}</button><button class="btn" data-act="openReg" data-force="1">${T('Open anyway')}</button></div>`
          );
          break;
        }
      }
      takeWay(ev); /* issue #8: the way the status bar announced */
      const wasHidden = ev.listed === false;
      ev.listed = true;
      ev.autoListed = false;
      ev.regOpen = true;
      if (ev.regEnd < Date.now()) ev.regEnd = ev.start - DAY;
      toast(wasHidden ? T('Published. Registration is open.') : T('Registration is open.'));
      render();
      break;
    }
    case 'tbMove': {
      const d = ODIV(),
        i = +a.dataset.i,
        j = i + Number(a.dataset.v);
      [d.tb[i], d.tb[j]] = [d.tb[j], d.tb[i]];
      render();
      break;
    }
    case 'tbRm': {
      const d = ODIV();
      d.tb.splice(+a.dataset.i, 1);
      render();
      break;
    }
    case 'tbAdd': {
      const d = ODIV();
      d.tb.push(a.dataset.v);
      render();
      break;
    }
  }
}
const OEV0 = () => evById(ui.orgEv);
function readNe() {
  const d = ui.nev;
  if (!d) return;
  const dy = parseInt($('#ne-days')?.value, 10);
  if (dy) d.days = clamp(dy, 1, 7);
  const ct = parseInt($('#ne-courts')?.value, 10);
  if (ct) d.courts = clamp(ct, 1, 30);
  d.name = $('#ne-name')?.value ?? d.name;
  d.date = $('#ne-date')?.value || d.date;
  d.start = $('#ne-start')?.value || d.start || '09:00';
  d.end = $('#ne-end')?.value || d.end || '18:00';
  d.city = $('#ne-city')?.value || d.city;
  d.venue = $('#ne-venue')?.value ?? d.venue;
}
/* 18.46 (Rayan: "it should be in Capacity that we decide between 3 pool matches + 1 and 4 pool matches"): the pools nobody chose
   follow the number, the way and one category's own number set in the capacity card. "Whichever ends first" leaves each category's
   way to the option the card picked (capUse, or the automatic maximums). */
function promiseChanged(ev) {
  ev.divs.forEach(d => {
    if (ownPools(d)) return;
    if (ev.minWay) d.minMode = ev.minWay;
    if (d.teams.length >= 2) makePools(d);
  });
}
/* +/− buttons on organizer screens. */
/* 18.81: once started, every match keeps the length it had until « Adjust the schedule » gives the ones to come their new length */
const pinLen = ev => {
  if (ev.started)
    S.matches.forEach(m => {
      if (m.ev === ev.id && !m.dur) m.dur = ev.slot || 30;
    });
};
function stepField(k, dv, exact) {
  const ev = OEV0();
  if (!ev) return;
  const p = k.split(':'),
    structural = () => {
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
    };
  if (p[0] === 'ev') {
    if (p[1] === 'days') {
      ev.days = clamp(ev.days + dv, 1, 7);
      syncDays(ev);
      if (ev.poDay >= ev.days) ev.poDay = 0;
      if (ev.days > 1 && !ev.poDaySet) ev.poDay = 1;
    }
    if (p[1] === 'slot') {
      pinLen(ev);
      ev.slot = clamp(ev.slot + dv * (exact ? 1 : 5), 10, 120);
    }
    if (p[1] === 'b3Min') {
      ev.b3Min = clamp(b3Shown(ev) + dv * (exact ? 1 : 5), 15, 180);
      poChanged(ev);
    }
    if (p[1] === 'minGames') {
      ev.minGames = clamp((minOf(ev) || 2) + dv, 2, 6);
      promiseChanged(ev);
    }
    structural();
    return;
  }
  if (p[0] === 'day') {
    const c = ev.dayCfg[+p[1]];
    c.courts = clamp(c.courts + dv, 1, 20);
    syncDays(ev);
    structural();
    return;
  }
  if (p[0] === 'rules') {
    const f = p[1];
    /* courts per referee team: one step from the number shown, which is the one the generator uses (refCap,
       js/sched/contract.js); never below 2 while each team takes 2 courts */
    if (f === 'refCourts') {
      ev.rules.refSet = true;
      ev.rules.refCourts = clamp(refCap(ev) + dv, ev.rules.refPair ? 2 : 1, 3);
    } else ev.rules[f] = clamp((+ev.rules[f] || 1) + dv, 1, 6);
    structural();
    return;
  }
  const d = ev.divs.find(x => x.id === p[1]);
  if (!d) return;
  if (p[0] === 'div' && p[2] === 'minOwn') {
    const v = clamp((minOf(ev, d) || 2) + dv, 2, 6);
    if (v === (minOf(ev) || 2)) delete d.minOwn;
    else d.minOwn = v;
    promiseChanged(ev);
    structural();
    return;
  }
  if (p[0] === 'div') {
    const f = p[2];
    if (f === 'max') {
      d.maxAuto = false;
      const lo = Math.max(2, d.teams.length);
      if (d.max + dv < lo) toast(T('{0} teams are already registered.', d.teams.length));
      d.max = clamp(d.max + dv, lo, 128);
      if (dv > 0) promoteNext(ev, d);
    }
    if (f === 'advAll') {
      const all = d.teams.length || d.max;
      d.advAll = clamp(Math.min(d.advAll, all) + dv, 2, Math.max(2, all));
      poChanged(ev);
    } /* issue #2 (18.69): once the maximum dropped below it, a tap on − changed nothing visible */
    if (f === 'consAll') {
      const rest = (d.teams.length || d.max) - d.advAll;
      if (dv > 0 && rest >= 2 && d.consAll >= rest) toast(T('The consolation already takes every team left outside the main bracket.'));
      d.consAll = rest < 2 ? 0 : clamp(d.consAll + dv, 2, rest);
      poChanged(ev);
    } /* Duo (18.70): + at the limit did nothing, with no word */
    if (f === 'min') d.min = clamp(d.min + dv, 1, 20);
    if (f === 'mlen') {
      d.mlen = clamp((+d.mlen || ev.slot || 30) + dv * (exact ? 1 : 5), 5, 240);
      structural();
    }
    if (f === 'price') d.price = clamp(d.price + dv * (exact ? 1 : 5), 0, 9999);
    if (f === 'poolSize') {
      const cur = d.poolCount > 0 && d.pools.length ? Math.max(...d.pools.map(p => p.teams.length)) : d.poolSize || 4;
      d.poolSize = clamp(cur + dv, 2, Math.max(2, Math.min(16, d.teams.length || 16)));
      d.poolCount = 0;
      makePools(d);
      structural();
    }
    if (f === 'poolCount') {
      const auto = Math.max(1, Math.round(d.teams.length / (d.poolSize || 4)));
      d.poolCount = clamp((d.poolCount || auto) + dv, 1, Math.max(1, Math.floor(d.teams.length / 2)));
      makePools(d);
      structural();
    }
    if (f === 'adv') {
      d.adv = clamp(d.adv + dv, 0, 8);
      structural();
    }
    if (f === 'consAdv') {
      d.consAdv = clamp(d.consAdv + dv, 1, 8);
      structural();
    }
    return;
  }
  if (p[0] === 'plen') {
    const P = ensurePlan(d),
      x = P[+p[2]];
    if (!x) return;
    const auto = scaleLen(catLen(ev, d), d.fmt, x.fmt || d.fmt),
      v = (+x.len || auto) + dv * (exact ? 1 : 5),
      n = clamp(v, 5, 240);
    if ((exact && v < 5) || n === auto) delete x.len;
    else x.len = n;
    structural();
    return;
  } /* emptied, or back at the category's length: follows the category again (review 18.60) */ /* a pool's own match length (18.60: a stepper) */
  if (p[0] === 'fmt') {
    const f = F(d.fmt);
    const pts = p[2] === 'pts' ? clamp(f.pts + dv, 5, 50) : f.pts,
      last = p[2] === 'last' ? clamp(f.last + dv, 5, 50) : f.last;
    d.fmt = fkey(f.kind, f.n, pts, f.bestOf ? last : pts);
    applyFormats(ev, d);
    if (d.srules.cap && d.srules.cap <= pts) d.srules.cap = pts + 5;
    return;
  }
  if (p[0] === 'rf') {
    const k = p[2],
      part = p[3],
      f = F(rFmt(d, k));
    if (roundsDone(ev, d).has(k)) return;
    d.rfmt = d.rfmt || {};
    d.rfmtAuto = false; /* a playoff round (18.63, roundPath); not one already played, even if scored meanwhile on another phone */
    if (part === 'len') {
      const auto = kk => {
        const o = (d.rdur || {})[kk];
        if (d.rdur) delete d.rdur[kk];
        const a = roundMin(d, kk);
        if (o != null) d.rdur[kk] = o;
        return a;
      };
      const v = clamp(roundMin(d, k) + dv * (exact ? 1 : 5), 5, 240);
      setRound(
        ev,
        d,
        k,
        kk => {
          d.rdur = d.rdur || {};
          if (v === auto(kk)) delete d.rdur[kk];
          else d.rdur[kk] = v;
        },
        kk => rFmt(d, kk) + '|' + roundMin(d, kk)
      );
      poChanged(ev);
      return;
    }
    let key;
    if (part === 'shape') {
      const s = RSHAPES[clamp(RSHAPES.indexOf(kindOf(f)) + Math.sign(dv), 0, RSHAPES.length - 1)];
      key = fkey(s[0], +s[1], f.pts, f.last !== f.pts ? f.last : 15);
    } else {
      const pts = part === 'pts' ? clamp(f.pts + dv, 5, 50) : f.pts,
        last = part === 'last' ? clamp(f.last + dv, 5, 50) : f.last;
      key = fkey(f.kind, f.n, pts, f.n > 1 ? last : pts);
    }
    setRound(
      ev,
      d,
      k,
      kk => {
        d.rfmt[kk] = key;
        if (part === 'shape' && d.rdur) delete d.rdur[kk];
      },
      kk => rFmt(d, kk)
    ); /* another number of sets: a length typed for the old one no longer fits */
    applyFormats(ev, d);
    poChanged(ev);
    return;
  }
  if (p[0] === 'cap') {
    const f = F(d.fmt);
    d.srules.cap = clamp(d.srules.cap + dv, f.pts + 1, 60);
  }
}
/* While a match is being played, the score typed in the sheet is the live score everyone sees. */
function pushLive() {
  if (!ui.draft) return;
  readDraft();
  const m = S.matches.find(x => x.id === ui.draft.id);
  if (!m || played(m)) return; /* also a match that starts a bit early: typing a score means it is being played */
  const sets = ui.draft.sets.filter(s => s[0] !== '' || s[1] !== '').map(s => [Number(s[0]) || 0, Number(s[1]) || 0]);
  if (!sets.length) return;
  m.live = sets;
  save();
  if (LIVE && sbc && !isGuest() && !isAdmin(evById(m.ev)?.org)) liveScorePush(m);
}
/* (514) - xxx - xxxx while typing (18.62). Erasing a « ) » or a « - » erases the digit before it, otherwise the mask would put it back.
   A number that starts with « + » (outside North America) is left as typed. The cursor stays after the same digit when editing inside. */
function phoneMask(t, e) {
  if (t.value.trim().startsWith('+')) {
    t._digits = 0;
    return;
  }
  const v = t.value,
    at = t.selectionStart ?? v.length,
    before = v.slice(0, at).replace(/\D/g, '').length,
    n = v.replace(/\D/g, '').length,
    was = t._digits || 0;
  let d = v.replace(/\D/g, ''),
    keep = before;
  if (e.inputType === 'deleteContentBackward' && n === was && before) {
    d = d.slice(0, before - 1) + d.slice(before);
    keep = before - 1;
  }
  t.value = fmtPhone(d);
  t._digits = t.value.replace(/\D/g, '').length;
  let pos = 0,
    seen = 0;
  while (pos < t.value.length && seen < keep) {
    if (/\d/.test(t.value[pos])) seen++;
    pos++;
  }
  if (document.activeElement === t) t.setSelectionRange(pos, pos);
}
function readDraft() {
  if (!ui.draft) return;
  ui.draft.sets.forEach((s, i) =>
    [0, 1].forEach(k => {
      const el = $('#s' + i + k);
      if (el) s[k] = el.value === '' ? '' : Number(el.value);
    })
  );
}
const cap = s => (s ? s[0].toUpperCase() + s.slice(1) : '');
document.addEventListener('input', e => {
  const t = e.target;
  if (t.dataset && t.dataset.phone !== undefined) {
    phoneMask(t, e);
    const er = $('#faErr');
    if (er) er.hidden = true;
    return;
  } /* Muse (18.71): « at least 10 digits » stayed after the number was fixed */
  if (t.dataset && t.dataset.set !== undefined) {
    const er = $('#scoreErr');
    if (er) er.hidden = true;
  } /* 18.50 (Muse): the refusal stayed after the missing points were typed */
  if (t.dataset.set !== undefined && ui.draft) {
    const m = S.matches.find(x => x.id === ui.draft.id),
      pv = m?.sets?.[+t.dataset.set];
    if (pv) t.classList.toggle('chg', String(pv[+t.dataset.k]) !== t.value);
    clearTimeout(ui.liveT);
    ui.liveT = setTimeout(pushLive, 500);
  } /* typed points are live too, not only the +/− buttons */
  if (t.id === 'd-q') {
    ui.disc.q = t.value;
    if (ui.route === 'home') {
      /* refresh results only, so the field keeps focus and the keyboard stays open */
      const tmp = document.createElement('div');
      tmp.innerHTML = vHome();
      const fc = $('#app .fchips'),
        nf = tmp.querySelector('.fchips'),
        hr = $('#hres'),
        nr = tmp.querySelector('#hres');
      if (fc && nf) fc.innerHTML = nf.innerHTML;
      if (hr && nr) hr.innerHTML = nr.innerHTML;
    }
  } else if (t.dataset.disc && t.tagName === 'INPUT' && t.type !== 'checkbox') {
    ui.disc[t.dataset.disc] = t.value;
    if (ui.route === 'home') $('#app').innerHTML = vHome();
  }
  if (t.dataset.note) {
    team(t.dataset.note).note = t.value;
    save();
  }
  if (
    (t.dataset.evf || t.dataset.divf || t.dataset.dayf || t.dataset.pzf || t.dataset.rulef) &&
    t.tagName === 'INPUT' &&
    t.type !== 'checkbox'
  ) {
    setField(t);
    save();
  }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (!t.dataset || !t.dataset.catf) return;
  const ev = OEV0();
  if (!ev) return;
  const [id, f] = t.dataset.catf.split(':'),
    d = ev.divs.find(x => x.id === id);
  if (!d) return;
  d[f] = t.value;
  if (f === 'type' && !d.teams.length) {
    d.fmt = d.type === '6x6' ? 'f2-25' : 'f2-21';
    defaultRfmt(d);
  }
  d.name = autoName(d);
  if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
  save();
  render();
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.seqf) {
    const [did, i, k, side] = t.dataset.seqf.split(':'),
      ev = OEV0(),
      d = ev.divs.find(x => x.id === did),
      p = d.pools[+i],
      P = ensurePlan(d);
    if (!p || !P[+i]) return;
    const pos = x => p.teams.indexOf(x) + 1,
      L = P[+i].seq && P[+i].seq.length ? P[+i].seq.map(x => x.slice()) : poolMatches(d, p).map(([x, y]) => [pos(x), pos(y)]);
    L[+k][+side] = +t.value;
    if (L[+k][0] === L[+k][1]) toast(T('Pick two different teams.'));
    else if (L.some(([u, v], j) => j !== +k && ((u === L[+k][0] && v === L[+k][1]) || (u === L[+k][1] && v === L[+k][0]))))
      toast(T('These two teams already play each other in this pool.'));
    P[+i].seq = L;
    (ui.seqOpen = ui.seqOpen || {})[did + ':' + i] = true;
    if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
    render();
    return;
  }
  if (t.dataset.orgmail) {
    const o = S.orgs.find(x => x.id === t.dataset.orgmail);
    if (o) {
      o.email = t.value.trim();
      save();
      toast(T('Saved.'));
    }
    return;
  }
  if (t.dataset.planrounds) {
    const [did, i] = t.dataset.planrounds.split(':'),
      ev = OEV0(),
      d = ev.divs.find(x => x.id === did),
      P = ensurePlan(d);
    P[+i].rounds = +t.value || 4;
    if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
    render();
    return;
  }
  if (t.dataset.planstart) {
    const [did, i] = t.dataset.planstart.split(':'),
      ev = OEV0(),
      d = ev.divs.find(x => x.id === did),
      P = ensurePlan(d);
    P[+i].startAt = /^\d{1,2}:\d{2}$/.test(t.value) ? t.value : undefined;
    if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
    toast(
      P[+i].startAt
        ? T('Pool {0} starts at {1}.', LET[+i], P[+i].startAt.replace(/^0/, '').replace(':', ' h '))
        : T('Pool {0} starts with its category.', LET[+i])
    );
    render();
    return;
  }
  if (t.dataset.planfmt) {
    const [did, i] = t.dataset.planfmt.split(':'),
      ev = OEV0(),
      d = ev.divs.find(x => x.id === did),
      P = ensurePlan(d);
    P[+i].fmt = t.value || undefined;
    applyFormats(ev, d);
    if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
    render();
    return;
  }
  if (t.dataset.planf) {
    const [did, i] = t.dataset.planf.split(':'),
      ev = OEV0(),
      d = ev.divs.find(x => x.id === did),
      P = ensurePlan(d);
    P[+i].games = +t.value || 0;
    P[+i].seq = null;
    if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
    render();
    return;
  }
  if (t.dataset.move) {
    const [did, tid] = t.dataset.move.split(':');
    movePoolTeam(did, tid, t.value);
    return;
  }
  if (t.id === 'org-ev') {
    ui.orgEv = t.value;
    render();
    return;
  }
  if (t.dataset.stpk) {
    const dv = (parseInt(t.value, 10) || 0) - (parseInt(t.defaultValue, 10) || 0);
    t.defaultValue = t.value;
    if (dv) stepField(t.dataset.stpk, dv, true);
    clearTimeout(ptr.t);
    ptr.t = setTimeout(render, 350);
    return;
  }
  if (t.id === 'rad-in') {
    const v = parseInt(t.value, 10);
    if (v > 0) {
      S.radius = clamp(v, 1, 5000);
      setTimeout(() => {
        render();
        if ($('#rad-in')) distModal();
      }, 0);
    }
    return;
  }
  if (t.id === 'ne-from') {
    readNe();
    const d = ui.nev;
    d.from = t.value;
    const src = srcOf(d.from);
    if (src) {
      d.city = src.city || d.city;
      d.venue = src.venue || '';
      d.days = src.days || 1;
      if (t.value.startsWith('ev:')) d.name = src.name + ' ' + T('(copy)');
      else if (src.name && !d.name) d.name = src.name;
    }
    newEvModal();
    return;
  }
  if (t.id === 'mv-t' || t.id === 'mv-c') {
    moveWarn();
    return;
  }
  if (t.id === 'd-q') return;
  if (t.dataset.disc) {
    ui.disc[t.dataset.disc] = t.type === 'checkbox' ? t.checked : t.value;
    render();
    return;
  }
  if (t.dataset.ui) {
    ui[t.dataset.ui] = t.type === 'checkbox' ? t.checked : t.value;
    render();
    return;
  }
  if (t.dataset.ref) {
    const m = S.matches.find(x => x.id === t.dataset.ref);
    if (!m) return;
    if (t.value === 'spec') {
      m.refManual = false;
      syncBrackets();
    } else {
      if (t.value && (t.value === m.home || t.value === m.away)) {
        toast(T('{0} plays this match: pick another team.', tName(t.value)));
        t.value = m.ref || '';
        return;
      }
      if (t.value && maybeIn(m).has(t.value)) {
        toast(T('{0} may still play this match: pick another team.', tName(t.value)));
        t.value = m.ref || '';
        return;
      }
      if (t.value && playsNow(m).has(t.value)) {
        toast(T('{0} plays another match at this time: pick another team.', tName(t.value)));
        t.value = m.ref || '';
        return;
      }
      m.ref = t.value || null;
      m.refSpec = null;
      m.refManual = true;
      m.refCoi = false;
      m.refDouble = false;
    }
    m.log.push({ at: Date.now(), who: S.me, k: 'set the referee to {0}', a: [refText(m)] });
    const clash = m.ref && busyAt(m).has(m.ref);
    if (evById(m.ev).started && m.ref)
      notifyTeams(
        [m.ref],
        'Referee duty: {0} vs {1}, {2}.',
        [tName(m.home) || slotLabel(m.hs, m), tName(m.away) || slotLabel(m.as, m), `${fDay(m.start)} ${fTime(m.start)}, ${cName(m.court)}`],
        '#ev-' + m.ev
      );
    toast(
      !m.ref
        ? T('Referee removed. This match is flagged.')
        : maybeIn(m).has(m.ref)
          ? T('{0} may play this match. If it does, another referee is chosen automatically.', tName(m.ref))
          : clash
            ? T('{0} also plays or refs at this time.', tName(m.ref))
            : T('Referee: {0}', tName(m.ref))
    );
    if ($('#modal').innerHTML) matchModal(m.id);
    render();
    return;
  }
  if (t.dataset.evf || t.dataset.divf || t.dataset.dayf || t.dataset.cwf || t.dataset.pzf || t.dataset.rulef) {
    setField(t);
    if (t.tagName === 'INPUT' && t.type !== 'checkbox') renderSoon();
    else render();
  }
});
/* A text/number field commits on blur; if that blur came from tapping a button, re-render after the tap so the tap is not lost. */
const ptr = { down: false, pending: false };
document.addEventListener(
  'pointerdown',
  () => {
    ptr.down = true;
  },
  true
);
document.addEventListener(
  'pointerup',
  () => {
    ptr.down = false;
    if (ptr.pending) {
      ptr.pending = false;
      setTimeout(render, 0);
    }
  },
  true
);
function setField(t) {
  const ev = evById(ui.orgEv);
  if (!ev) return;
  const structural = () => {
    if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
  };
  if (t.dataset.evf) {
    const f = t.dataset.evf,
      v = t.value;
    if (f === 'name' || f === 'venue' || f === 'city') ev[f] = v;
    if (f === 'date' && v && v < dIn(Date.now()) && v !== dIn(ev.date)) {
      t.value = dIn(ev.date);
      toast(T('The date is in the past. Choose today or a later day.'));
      return;
    }
    if (f === 'date' && v) {
      const [y, mo, d] = v.split('-').map(Number),
        nd = new Date(y, mo - 1, d).getTime(),
        shift = nd - ev.date;
      ev.date = nd;
      syncDays(ev);
      S.matches.filter(m => m.ev === ev.id).forEach(m => (m.start += shift));
    }
    if (f === 'days') {
      ev.days = clamp(+v || 1, 1, 7);
      syncDays(ev);
      if (ev.poDay >= ev.days) ev.poDay = 0;
      if (ev.days > 1 && !ev.poDaySet) ev.poDay = 1;
      structural();
    }
    if (f === 'slot') {
      pinLen(ev);
      ev.slot = clamp(+v || 30, 10, 120);
      structural();
    }
    if (f === 'poDay') {
      ev.poDay = +v || 0;
      ev.poDaySet = true;
      structural();
    }
    if (f === 'regEnd' && v) {
      const [y, mo, d] = v.split('-').map(Number);
      ev.regEnd = new Date(y, mo - 1, d, 23, 59).getTime();
    }
    if (f === 'pay') {
      ev.online = v === 'paypal';
      ev.pay = v === 'etransfer' ? 'etransfer' : 'door';
    }
    if (f === 'etTo') {
      const x = String(v || '')
        .trim()
        .slice(0, 120);
      ev.etBad = !!x && !etOk(x);
      if (!ev.etBad) ev.etTo = x;
    }
    if (f === 'teamNames') ev.teamNames = v;
    if (f === 'listed') ev.listed = t.checked;
  } else if (t.dataset.cwf) {
    const [i, k, f] = t.dataset.cwf.split(':'),
      c = ev.dayCfg[+i];
    if (!c || !c.byCourt || !c.byCourt[+k] || !/^\d{1,2}:\d{2}$/.test(t.value)) return;
    const w = c.byCourt[+k],
      old = w[f];
    w[f] = t.value;
    if (w.start >= w.end) {
      w[f] = old;
      t.value = old;
      toast(T('The end must be after the start.'));
      return;
    }
    syncDays(ev);
    structural();
  } else if (t.dataset.pzf) {
    const [i, k, f] = t.dataset.pzf.split(':'),
      c = ev.dayCfg[+i],
      p = c && (c.pauses || [])[+k];
    if (!p) return;
    if (f === 'label') {
      c.pauses = c.pauses.map((x, j) => (j === +k ? Object.assign({}, x, { label: t.value.slice(0, 30) }) : x));
      return;
    }
    if (!/^\d{1,2}:\d{2}$/.test(t.value)) return;
    const np = Object.assign({}, p, { [f]: t.value });
    if (np.start >= np.end) {
      t.value = p[f];
      toast(T('The end must be after the start.'));
      return;
    }
    c.pauses = c.pauses.map((x, j) => (j === +k ? np : x));
    structural();
  } else if (t.dataset.dayf) {
    const [i, f] = t.dataset.dayf.split(':'),
      c = ev.dayCfg[+i];
    if (!c) return;
    if (f === 'courts') c.courts = clamp(+t.value || 1, 1, 20);
    else if (/^\d{1,2}:\d{2}$/.test(t.value)) c[f] = t.value;
    syncDays(ev);
    structural();
  } else if (t.dataset.rulef) {
    const f = t.dataset.rulef;
    if (f === 'refCourts') ev.rules.refSet = true;
    ev.rules[f] = t.type === 'checkbox' ? t.checked : f === 'refCourts' ? clamp(+t.value || 1, 1, 3) : clamp(+t.value || 1, 1, 6);
    structural();
  } else {
    const [id, f] = t.dataset.divf.split(':'),
      d = ev.divs.find(x => x.id === id);
    if (!d) return;
    if (['max', 'price', 'min'].includes(f)) {
      d[f] = Math.max(f === 'price' ? 0 : 1, +t.value || 0);
      if (f === 'max') d.maxAuto = false;
    } else if (['poolCount', 'poolSize', 'adv', 'gamesPer'].includes(f)) {
      d[f] = +t.value || 0;
      structural();
    } else if (f === 'startAt') {
      d.startAt = /^\d{1,2}:\d{2}$/.test(t.value) ? t.value : '';
      structural();
    } else if (f === 'prefCourts') {
      d.prefTxt = t.value;
      const l = parseCourts(t.value);
      if (l.join() !== (d.prefCourts || []).join()) {
        d.prefCourts = l;
        structural();
        const ev0 = OEV0();
        if (ev0 && !ev0.started && S.matches.some(m => m.ev === ev0.id))
          ask(
            T(
              'The schedule on screen was made before this change. Regenerate it now so {0} plays on the courts you asked for? Matches you moved by hand will be placed again.',
              esc(d.name)
            ),
            T('Regenerate now'),
            () => {
              buildEvent(ev0);
              toast(T('Schedule regenerated.'));
              render();
            },
            false,
            T('Later')
          );
      }
    } else if (f === 'net') {
      if (NETS.includes(t.value)) d.net = t.value;
      else delete d.net;
      structural();
    } /* 18.59: the height only matters to the schedule */ else if (f === 'consAdv') {
      d.consAdv = +t.value || 0;
      d.cons = d.consAdv > 0;
      structural();
    } else {
      d[f] = t.value;
      if (f === 'level') d.name = autoName(d);
    }
    if (f === 'max') promoteNext(ev, d);
  }
}
document.addEventListener(
  'toggle',
  e => {
    const d = e.target;
    if (d.dataset?.court !== undefined) ui.openCourt = d.open ? d.dataset.court : ui.openCourt === d.dataset.court ? null : ui.openCourt;
  },
  true
);
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && $('#modal').innerHTML) leaveModal();
  if (e.key === 'Enter' && e.target.id === 'rg-email') {
    e.preventDefault();
    $('[data-act=addEmail]').click();
  }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList?.contains('tl')) {
    e.preventDefault();
    e.target.click();
  }
});
window.addEventListener('hashchange', () => {
  fromHash();
  render();
});
window.addEventListener('popstate', navBack);
/* the « leave without finishing? » question (leaveModal): typing, picking or tapping an option in a marked form makes it worth asking */
['input', 'change'].forEach(t =>
  document.addEventListener(
    t,
    e => {
      if (ui.modalGuard && $('#modal').contains(e.target)) ui.modalDirty = true;
    },
    true
  )
);
document.addEventListener(
  'click',
  e => {
    const a = e.target.closest?.('#modal .sheet [data-act]');
    if (ui.modalGuard && a && !['close', 'closeScrim', 'guardLeave', 'guardStay'].includes(a.dataset.act)) ui.modalDirty = true;
  },
  true
);
window.addEventListener('beforeunload', e => {
  if (ui.modalGuard && ui.modalDirty) {
    e.preventDefault();
    e.returnValue = '';
  }
}); /* closing or reloading the page */

/* ============ Boot ============ */
try {
  history.scrollRestoration = 'manual';
} catch (e) {}
load();
LANG = okLang(S.lang);
migrateAuth();
if (!S.appV || verNum(S.appV) < verNum(APP_VERSION)) save();
/* stamp the new version right away so older open tabs lock */ fromHash();
setTimeout(showInstallBar, 1200);
/* 18.76 (#21, own QA): the first drawing threw for a signed-in player, which also skipped cloudStart: the tab then lived on its
   local copy with no server at all (a solo sign-up failed before any request left). The server connection no longer depends on it. */
try {
  const y0 = viewRestore();
  render();
  if (y0) requestAnimationFrame(() => window.scrollTo(0, y0));
} catch (e) {
  console.error('first render', e);
} finally {
  cloudStart();
}
setInterval(() => {
  if (!$('#modal').innerHTML && !document.activeElement?.matches('input,textarea,select')) render();
}, 60000);
/* Installable on phones: the site root serves manifest.webmanifest, sw.js and the icons. */
if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol))
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });

/* A tool of js/sched/edits.js that would break a hard rule of the schedule changes nothing (keepRules) and returns the rules: the
   organizer is told, in words (Rayan, 13 Dec. 2026: never a schedule at fault without the organizer knowing). */
/* The words for each hard rule a tool would break (ledger.js, schedViolations; NET_NEVER: keepRules). A rule with no line here reads
   as « another rule », never as a wrong one. */
const RULE_WORDS = [
  [/^COURT_CLASH$/, 'two matches on one court at once'],
  [/^(TEAM_|REF_)/, 'a team in two places at once'],
  [/^MAX_IN_ROW$/, 'too many matches in a row'],
  [/^(COURT_CLOSED|LATE_|NO_COURT|PAUSE|BEFORE_DAY1)/, "a court's hours or a pause"],
  [/^(START_AT|NOT_BEFORE)$/, 'a start time'],
  [/^(BRACKET|PO_|SWISS_ORDER)/, 'the order of the matches'],
  [/^NET_NEVER$/, 'a court of another net height']
];
function refusedNote(r) {
  const words = code => T((RULE_WORDS.find(([re]) => re.test(code)) || [0, 'another rule'])[1]);
  toast(
    T(
      'Nothing was changed: the new schedule would break a rule ({0}). Generate the schedule again instead.',
      [...new Set(r.refused.map(words))].join(', ')
    )
  );
}

function doForfeit(mm, lose) {
  markForfeit(mm, lose);
  notifyTeams(
    [mm.home, mm.away].filter(x => x !== lose),
    '{0} forfeited your match. You win by default.',
    [tName(lose)],
    '#home'
  );
  close();
  toast(T('Forfeit recorded.'));
  render();
}

/* ============ Address suggestions (OpenStreetMap / Photon, free, no key) ============ */
const addr = { t: null, q: '', items: [] };
/* Tapping a number selects it, so what you type replaces it (also on phones, where the tap can undo a select made on focus). */
const selNum = e => {
  if (render.refocus) return;
  const t = e.target;
  if (t.classList?.contains('stpin')) {
    t.select();
    setTimeout(() => {
      if (document.activeElement === t) t.select();
    }, 0);
  }
};
/* 18.28 (Rayan): a click anywhere on a time or date field opens its picker, like its small icon does (typing the digits still works) */
let pickArm = null;
document.addEventListener(
  'pointerdown',
  e => {
    const i = e.target;
    pickArm = i && i.tagName === 'INPUT' && (i.type === 'time' || i.type === 'date') && document.activeElement === i ? i : null;
  },
  true
);
document.addEventListener('click', e => {
  const i = e.target;
  if (!i || i !== pickArm || i.disabled || i.readOnly || !i.showPicker) return;
  if (pk.el === i && pk.typed) return; /* 18.47: a click to correct what is being typed must not pop the picker over it */
  try {
    i.showPicker();
  } catch (err) {}
});
/* 18.41 (Muse, audit 18.38: "1030" typed in a time field gave 03:00, then 00:00). A time or a date is typed one part at a time and the
   browser reports a value after each part. Each one was saved and the page redrawn 350 ms later: the new field starts again on the
   hours, so the next digit replaced them. A typed value now counts once, when the field is left or on Enter; a value chosen in the
   picker (no key pressed) still counts at once. No delayed redraw runs while such a field has the focus (see renderSoon). */
const isPick = t => !!t && t.tagName === 'INPUT' && (t.type === 'time' || t.type === 'date');
const pk = { el: null, base: '', typed: false, done: false };
function pickCommit() {
  const t = pk.el;
  clearTimeout(pk.idle);
  if (!t || !pk.typed || !t.value) return;
  pk.typed = false;
  if (t.value === pk.base) return;
  /* 18.50 (Muse, audit 18.49: a time typed then Tab, Enter or a click elsewhere came back after a reload). Only "change" was sent,
     but the organizer fields are saved on "input": the value reached the screen and never the saved data. Both are sent now, then
     the tournament is saved at once (the redraw that usually saves waits while the field has the focus). */
  pk.base = t.value;
  pk.done = true;
  try {
    ['input', 'change'].forEach(k => t.dispatchEvent(new Event(k, { bubbles: true })));
  } finally {
    pk.done = false;
  }
  save();
}
document.addEventListener(
  'focusin',
  e => {
    const t = e.target;
    if (!isPick(t)) return;
    if (pk.el && pk.el !== t && !pk.el.isConnected && t.id && pk.el.id === t.id) {
      pk.el = t;
      return;
    } /* the same field after a redraw: what was typed is still to be saved */
    pk.el = t;
    pk.base = t.value;
    pk.typed = false;
  },
  true
);
/* 18.48 (Muse, audit 18.47: "a date typed then Tab is lost in silence"). Tab only moves to the field's own calendar button, so
   the field was never "left" and a reload lost the value. What was typed now also counts on Tab, 2 seconds after the last key,
   and when the page is closed or reloaded. The page is still not redrawn while the field has the focus. */
document.addEventListener(
  'keydown',
  e => {
    if (e.target !== pk.el) return;
    if (e.key === 'Enter' || e.key === 'Tab') pickCommit();
    else if (!['Escape', 'Shift', 'Control', 'Alt', 'Meta', 'ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
      /* moving between the parts of the field is not typing (review, 18.49) */
      pk.typed = true;
      clearTimeout(pk.idle);
      pk.idle = setTimeout(pickCommit, 2000);
    }
  },
  true
);
window.addEventListener('pagehide', () => pickCommit());
['input', 'change'].forEach(k =>
  document.addEventListener(
    k,
    e => {
      const t = e.target;
      if (!isPick(t) || pk.done) return;
      if (t === pk.el && pk.typed) {
        e.stopImmediatePropagation();
        return;
      }
      if (t === pk.el) pk.base = t.value;
      pk.pickAt = Date.now();
    },
    true
  )
);
document.addEventListener(
  'focusout',
  e => {
    if (e.target !== pk.el || render.busy || !pk.el.isConnected) return;
    pickCommit();
    pk.el = null;
  },
  true
);
/* 18.47 (Muse, audit 18.42: "the clock picker closes and the field keeps the old time"): a value chosen in the picker comes in
   several steps (hour, minutes, AM/PM). The redraw also waits 1.5 s after the last one, in case the browser takes the focus away
   from the field while its picker is open: a redraw would replace the field and close the picker. */
function renderSoon() {
  clearTimeout(ptr.t);
  const go = () => {
    if (isPick(document.activeElement) || Date.now() - (pk.pickAt || 0) < 1500) {
      ptr.t = setTimeout(go, 250);
      return;
    }
    render();
  };
  ptr.t = setTimeout(go, 350);
}
document.addEventListener('focusin', selNum);
document.addEventListener('pointerup', e => {
  if (e.target.classList?.contains('stpin') && !e.target.dataset.sel) {
    e.target.dataset.sel = 1;
    selNum(e);
  }
});
document.addEventListener('focusout', e => {
  if (e.target.dataset?.sel) delete e.target.dataset.sel;
});
document.addEventListener('input', e => {
  const t = e.target;
  if (!t.dataset.addr) return;
  if (t.dataset.addr === 'ne' && ui.nev) {
    ui.nev.venue = t.value;
    ui.nev.address = '';
    ui.nev.geo = null;
  }
  if (t.dataset.addr === 'ev') {
    const ev = evById(ui.orgEv);
    if (ev) {
      ev.address = '';
      ev.geo = null;
    }
  }
  clearTimeout(addr.t);
  const q = t.value.trim(),
    box = $('#sg-' + t.id);
  if (q.length < 3) {
    if (box) box.hidden = true;
    return;
  }
  addr.t = setTimeout(() => findAddr(q, t.id), 300);
});
/* 18.65 (Rayan: « ça ne remplit plus les endroits »): the box stayed empty and silent whether nothing matched or the free address
   service (Photon) did not answer; it now says which, and gives up after 6 s. */
/* 18.69 (Rayan, screenshot: « Qu'est-ce qui a brisé? »). The free service of the suggestions as you type (Photon, komoot's public
   server) stopped answering on 10 December 2026, for others too. OpenStreetMap's own search (Nominatim) still answers, but its rules
   forbid suggestions as you type: it is asked once, when the organizer taps « Search this address ». After a failure the typing
   no longer waits on Photon for 2 minutes. */
const fromPhoton = j =>
  (j.features || [])
    .filter(f => !f.properties.countrycode || ['CA', 'US'].includes(f.properties.countrycode))
    .map(f => {
      const p = f.properties;
      const street = [p.housenumber, p.street].filter(Boolean).join(' '),
        city = p.city || p.town || p.village || p.locality || p.county || '';
      const name = p.name && p.name !== street ? p.name : street || city;
      return {
        name,
        city,
        line: [name !== street ? street : '', city, p.state].filter(Boolean).join(', '),
        full: [p.name !== street ? p.name : '', street, city, p.state, p.postcode].filter(Boolean).join(', '),
        geo: f.geometry?.coordinates
      };
    });
const fromOsm = j =>
  (Array.isArray(j) ? j : []).map(r => {
    const a = r.address || {};
    const street = [a.house_number, a.road].filter(Boolean).join(' '),
      city = a.city || a.town || a.village || a.municipality || a.county || '';
    const name = r.name && r.name !== street ? r.name : street || city || String(r.display_name || '').split(',')[0];
    return {
      name,
      city,
      line: [name !== street ? street : '', city, a.state].filter(Boolean).join(', '),
      full: [r.name && r.name !== street ? r.name : '', street, city, a.state, a.postcode].filter(Boolean).join(', '),
      geo: [+r.lon, +r.lat]
    };
  });
async function findAddr(q, id, osm) {
  if (!osm && addr.osmBusy) return; /* a search asked by tapping is running: typing does not bring the button back (review of 18.69) */
  addr.q = q;
  let items = [],
    down = false;
  const ck = (osm ? 'o:' : 'p:') + q;
  addr.cache = addr.cache || {};
  if (addr.cache[ck]) items = addr.cache[ck]; /* the same words twice: no second request */
  else if (!osm && Date.now() - (addr.down || 0) < 120000) down = true;
  else
    try {
      const ac = new AbortController(),
        to = setTimeout(() => ac.abort(), osm ? 10000 : 6000);
      const url = osm
        ? 'https://nominatim.openstreetmap.org/search?format=jsonv2&addressdetails=1&limit=5&countrycodes=ca,us&accept-language=fr&q=' +
          encodeURIComponent(q)
        : 'https://photon.komoot.io/api/?limit=5&lang=fr&lat=45.5&lon=-73.6&q=' + encodeURIComponent(q);
      let j;
      try {
        const r = await fetch(url, { signal: ac.signal });
        if (!r.ok) throw new Error(r.status);
        j = await r.json();
      } finally {
        clearTimeout(to);
      }
      items = osm ? fromOsm(j) : fromPhoton(j);
      if (!osm) addr.down = 0;
      addr.cache[ck] = items;
    } catch (e) {
      items = [];
      down = true;
      if (!osm) addr.down = Date.now();
    } finally {
      if (osm) addr.osmBusy = false;
    }
  items = items.filter((x, i, l) => l.findIndex(y => y.name === x.name && y.line === x.line) === i);
  if (addr.q !== q) return;
  addr.items = items;
  const box = $('#sg-' + id);
  if (!box) return;
  const h = items.length
    ? items
        .map(
          (x, i) =>
            `<button type="button" class="sg" data-act="pickAddr" data-i="${i}" data-for="${id}"><b>${esc(x.name)}</b><span>${esc(x.line)}</span></button>`
        )
        .join('') + `<div class="sgnone sgosmc">© ${T('OpenStreetMap contributors')}</div>`
    : osm
      ? `<div class="sgnone">${down ? T('The address search does not answer either. Type the full address, it will be kept as typed.') : T('No address found. Try the street and the city.')}</div>`
      : down
        ? `<div class="sgnone">${T('Suggestions as you type are not available right now.')}</div><button type="button" class="sg sgosm" data-act="addrOsm" data-for="${id}"><b>${T('Search this address')}</b></button>`
        : `<div class="sgnone">${T('No address found. Try the street and the city.')}</div>`;
  if (box.innerHTML !== h) box.innerHTML = h; /* the same message again: left in place, so a tap on its button is not lost */
  box.hidden =
    !osm &&
    document.activeElement !==
      document.getElementById(
        id
      ); /* left the field while the service answered: nothing pops up under it (a search asked by tapping shows its answer) */
}
/* 18.59 (Rayan, video): a tap anywhere else hides the address suggestions; closing the keyboard (no tap) leaves them, and coming back to
   the field shows them again. */
document.addEventListener(
  'pointerdown',
  e => {
    document.querySelectorAll('.sugg:not([hidden])').forEach(box => {
      const inp = document.getElementById(box.id.slice(3));
      if (!box.contains(e.target) && e.target !== inp) box.hidden = true;
    });
  },
  true
);
document.addEventListener('focusin', e => {
  const t = e.target;
  if (!t.dataset || !t.dataset.addr) return;
  const box = $('#sg-' + t.id);
  if (box && box.querySelector('.sg') && t.value.trim().length >= 3) box.hidden = false;
}); /* only real suggestions come back, not a « nothing found » line */
function pickAddr(i, id) {
  const x = addr.items[+i];
  if (!x) return;
  const city = Object.keys(CITY).find(c => c.localeCompare(x.city, 'fr', { sensitivity: 'base' }) === 0);
  if (id === 'loc-q') {
    if (x.geo) setLoc({ name: x.city || x.name, lat: x.geo[1], lon: x.geo[0] });
    return;
  }
  if (id === 'ne-venue') {
    readNe();
    Object.assign(ui.nev, { venue: x.name, address: x.full, geo: x.geo });
    if (city || x.city) ui.nev.city = city || x.city;
    newEvModal();
  } else {
    const ev = evById(ui.orgEv);
    ev.venue = x.name;
    ev.address = x.full;
    ev.geo = x.geo;
    if (city || x.city) ev.city = city || x.city;
    render();
  }
  toast(T('Address saved'));
}
function setLoc(l) {
  S.loc = l;
  close();
  toast(T('Tournaments within {0} km of {1}', S.radius ?? 250, l.name));
  render();
}

function movePoolTeam(did, tid, pid) {
  const ev = OEV0(),
    d = ev && ev.divs.find(x => x.id === did);
  if (!d) return;
  const to = d.pools.find(p => p.id === pid);
  if (!to || to.teams.includes(tid)) return;
  d.pools.forEach(p => (p.teams = p.teams.filter(x => x !== tid)));
  to.teams.push(tid);
  d.manual = true;
  syncPlan(d);
  if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
  toast(T('{0} moved to pool {1}', tName(tid), pid));
  render();
}
/* Pools: drag a team (⠿) onto another pool. A tap on ⠿ picks it up; then tap the pool. */
const pd = { t: null, d: null, ghost: null, held: false, moved: false, x0: 0, y0: 0, over: null };
function pdEnd() {
  cancelAnimationFrame(pd.raf);
  pd.ghost?.remove();
  pd.over?.classList.remove('over');
  document.querySelectorAll('.pteam.lifted').forEach(x => x.classList.remove('lifted'));
  document.body.classList.remove('pdrag');
  $('#holdbar')?.remove();
  Object.assign(pd, { t: null, d: null, ghost: null, held: false, moved: false, over: null });
}
function pdOver(x, y) {
  const el = document.elementFromPoint(x, y),
    pool = el && el.closest('.pool[data-pool]');
  if (pd.over && pd.over !== pool) pd.over.classList.remove('over');
  if (pool) pool.classList.add('over');
  pd.over = pool;
  return pool;
}
function pdDrop(pool) {
  const tid = pd.t,
    did = pd.d;
  pd.eat = Date.now();
  pdEnd();
  if (pool && pool.dataset.div === did) movePoolTeam(did, tid, pool.dataset.pool);
}
document.addEventListener(
  'pointerdown',
  e => {
    if (pd.held) {
      if (e.target.closest('#holdbar')) return;
      e.preventDefault();
      pdDrop(e.target.closest('.pool[data-pool]'));
      return;
    }
    const g = e.target.closest('[data-pgrip]');
    if (!g) return;
    e.preventDefault();
    const row = g.closest('.pteam'),
      r = row.getBoundingClientRect(),
      gh = row.cloneNode(true);
    gh.classList.add('pghost');
    gh.style.width = r.width + 'px';
    document.body.appendChild(gh);
    Object.assign(pd, {
      t: g.dataset.pgrip,
      d: g.dataset.div,
      ghost: gh,
      moved: false,
      x0: e.clientX,
      y0: e.clientY,
      dx: e.clientX - r.left,
      dy: e.clientY - r.top
    });
    row.classList.add('lifted');
    document.body.classList.add('pdrag');
    gh.style.transform = `translate(${r.left}px, ${r.top}px)`;
    try {
      g.releasePointerCapture?.(e.pointerId);
    } catch (_) {}
    pd.lx = e.clientX;
    pd.ly = e.clientY;
    const auto = () => {
      if (!pd.t || pd.held) return;
      if (pd.ly < 90) window.scrollBy(0, -14);
      else if (pd.ly > innerHeight - 70) window.scrollBy(0, 14);
      pdOver(pd.lx, pd.ly);
      pd.raf = requestAnimationFrame(auto);
    };
    pd.raf = requestAnimationFrame(auto);
  },
  { passive: false }
);
document.addEventListener('pointermove', e => {
  if (!pd.t || pd.held) return;
  pd.lx = e.clientX;
  pd.ly = e.clientY;
  if (Math.hypot(e.clientX - pd.x0, e.clientY - pd.y0) > 6) pd.moved = true;
  pd.ghost.style.transform = `translate(${e.clientX - pd.dx}px, ${e.clientY - pd.dy}px)`;
  pdOver(e.clientX, e.clientY);
});
document.addEventListener('pointerup', e => {
  if (!pd.t || pd.held) return;
  if (!pd.moved) {
    pd.held = true;
    pd.ghost.style.opacity = '0';
    const bar = document.createElement('div');
    bar.id = 'holdbar';
    bar.innerHTML = `<div class="hb-row"><span class="grow"><b>${esc(tName(pd.t))}</b><br><span class="small">${T('Tap the pool where you want to put it.')}</span></span><button class="btn sm" data-act="pdCancel">${T('Cancel')}</button></div>`;
    document.body.appendChild(bar);
    return;
  }
  pdDrop(pdOver(e.clientX, e.clientY));
});
document.addEventListener(
  'click',
  e => {
    if (pd.eat && Date.now() - pd.eat < 400) {
      pd.eat = 0;
      e.stopPropagation();
      e.preventDefault();
    }
  },
  true
);

/* Remember which sequence lists are open, so editing never closes them. */
/* 18.45 (Rayan: "it flashes at every click"). A section drawn open also fires "toggle", so its content faded in again at every
   redraw. Only a section the person has just opened (a click on its title) fades in. */
let foldClick = null;
document.addEventListener(
  'click',
  e => {
    const s = e.target.closest && e.target.closest('summary');
    foldClick = s ? s.parentElement : null;
    if (s)
      setTimeout(() => {
        if (foldClick === s.parentElement) foldClick = null;
      }, 300);
  },
  true
);
document.addEventListener(
  'toggle',
  e => {
    const b = e.target;
    if (b && b.tagName === 'DETAILS' && b.open && b === foldClick) {
      b.classList.add('just');
      setTimeout(() => b.classList.remove('just'), 400);
    }
    if (b && b.dataset && b.dataset.seqbox) (ui.seqOpen = ui.seqOpen || {})[b.dataset.seqbox] = b.open;
  },
  true
);
/* Drag a match (⠿) up or down its sequence. */
const sq = { key: null, k: -1, row: null, y0: 0, over: -1 };
document.addEventListener(
  'pointerdown',
  e => {
    const g = e.target.closest('[data-sgrip]');
    if (!g) return;
    e.preventDefault();
    const [did, i, k] = g.dataset.sgrip.split(':');
    Object.assign(sq, { key: did + ':' + i, k: +k, row: g.closest('.seqrow'), y0: e.clientY, over: +k });
    sq.row.classList.add('lifted');
    document.body.classList.add('pdrag');
    try {
      g.releasePointerCapture?.(e.pointerId);
    } catch (_) {}
  },
  { passive: false }
);
document.addEventListener('pointermove', e => {
  if (!sq.key) return;
  const list = document.querySelector(`[data-seqlist="${sq.key}"]`);
  if (!list) return;
  const rows = [...list.querySelectorAll('.seqrow')];
  let over = rows.length - 1;
  for (let j = 0; j < rows.length; j++) {
    const r = rows[j].getBoundingClientRect();
    if (e.clientY < r.top + r.height / 2) {
      over = j;
      break;
    }
  }
  rows.forEach((r, j) => r.classList.toggle('dropbefore', j === over && over !== sq.k));
  sq.over = over;
  if (e.clientY < 90) window.scrollBy(0, -12);
  else if (e.clientY > innerHeight - 70) window.scrollBy(0, 12);
});
document.addEventListener('pointerup', () => {
  if (!sq.key) return;
  const { key, k, over } = sq;
  document.querySelectorAll('.seqrow').forEach(r => r.classList.remove('lifted', 'dropbefore'));
  document.body.classList.remove('pdrag');
  sq.key = null;
  if (over === k || over < 0) return;
  const [did, i] = key.split(':'),
    ev = OEV0(),
    d = ev.divs.find(x => x.id === did),
    p = d.pools[+i],
    P = ensurePlan(d);
  const pos = x => p.teams.indexOf(x) + 1,
    L = P[+i].seq && P[+i].seq.length ? P[+i].seq.map(x => x.slice()) : poolMatches(d, p).map(([x, y]) => [pos(x), pos(y)]);
  const [it] = L.splice(k, 1);
  L.splice(over > k ? over - 1 : over, 0, it);
  P[+i].seq = L;
  (ui.seqOpen = ui.seqOpen || {})[key] = true;
  if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
  render();
});

/* Seeding: drag a team (⠿) up or down the team list; the snake draft and the brackets follow this order. */
const sd = { did: null, t: null, over: -1 };
document.addEventListener(
  'pointerdown',
  e => {
    const g = e.target.closest('[data-tgrip]');
    if (!g) return;
    e.preventDefault();
    const [did, t] = g.dataset.tgrip.split(':');
    Object.assign(sd, { did, t, over: -1 });
    g.closest('tr').classList.add('lifted');
    document.body.classList.add('pdrag');
    try {
      g.releasePointerCapture?.(e.pointerId);
    } catch (_) {}
  },
  { passive: false }
);
document.addEventListener('pointermove', e => {
  if (!sd.did) return;
  const tb = document.querySelector(`[data-seedt="${sd.did}"] tbody`);
  if (!tb) return;
  const rows = [...tb.querySelectorAll('tr')];
  let over = rows.length;
  for (let j = 0; j < rows.length; j++) {
    const r = rows[j].getBoundingClientRect();
    if (e.clientY < r.top + r.height / 2) {
      over = j;
      break;
    }
  }
  rows.forEach((r, j) => r.classList.toggle('dropbefore', j === over));
  tb.classList.toggle('dropend', over === rows.length);
  sd.over = over;
  if (e.clientY < 90) window.scrollBy(0, -12);
  else if (e.clientY > innerHeight - 70) window.scrollBy(0, 12);
});
document.addEventListener('pointerup', () => {
  if (!sd.did) return;
  const { did, t, over } = sd;
  sd.did = null;
  document.body.classList.remove('pdrag');
  document.querySelectorAll('tr.lifted, tr.dropbefore').forEach(r => r.classList.remove('lifted', 'dropbefore'));
  document.querySelectorAll('tbody.dropend').forEach(x => x.classList.remove('dropend'));
  const ev = OEV0(),
    d = ev && ev.divs.find(x => x.id === did);
  if (!d || over < 0) return;
  const k = d.teams.indexOf(t);
  if (k < 0 || over === k || over === k + 1) return;
  d.teams.splice(k, 1);
  d.teams.splice(over > k ? over - 1 : over, 0, t);
  if (!d.manual && d.drawMode !== 'random') makePools(d);
  if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
  toast(T('{0} is now seed {1}.', tName(t), d.teams.indexOf(t) + 1));
  render();
});

/* Playoff settings changed: only the playoffs need rebuilding; the pool matches stay where they are. */
function poChanged(ev) {
  if (S.matches.some(m => m.ev === ev.id)) ev.poStale = true;
}
/* Chris: when the playoff first round lacks courts, suggest (pop-up) sending one team less in the division where it costs the least. */
function offerCut(ev) {
  const x = poShortage(ev);
  if (!x) return;
  const key = ev.id + ':' + ev.divs.map(d => d.advAll).join(',');
  if ((ui.cutAsked || {})[key]) return;
  (ui.cutAsked = ui.cutAsked || {})[key] = true;
  const d = x.cut.d,
    pct = v => Math.round(v * 100) + ' %',
    n = Math.min(d.advAll, d.teams.length);
  setTimeout(
    () =>
      ask(
        (x.late === 1
          ? T(
              'The playoffs lack courts: {0} first-round matches for the {1} courts free at that time, so 1 starts later and everything after shifts.',
              x.matches,
              x.courts
            )
          : T(
              'The playoffs lack courts: {0} first-round matches for the {1} courts free at that time, so {2} start later and everything after shifts.',
              x.matches,
              x.courts,
              x.late
            )) +
          '<br><br>' +
          T(
            'Suggestion: send one team less to the playoffs in {0} ({1} of {2} teams go, {3}){4}. Do you want this for an optimized schedule?',
            `<b>${esc(d.name)}</b>`,
            n,
            d.teams.length,
            pct(x.cut.share),
            x.other ? T(', compared with {0} in {1}', pct(x.other.share), esc(x.other.d.name)) : ''
          ),
        T('Cut one team'),
        () => {
          d.advAll = n - 1;
          rebuildPlayoffs(ev);
          toast(T('{0}: {1} teams go to the playoffs. Playoffs updated.', d.name, n - 1));
          render();
          offerCut(ev);
        },
        false,
        T('Keep as is')
      ),
    60
  );
}
function doBuildPo(ev) {
  if (S.matches.some(m => m.ev === ev.id && m.stage !== 'pool' && played(m))) {
    toast(T('Playoff scores are already entered: rebuild the whole schedule instead.'));
    return;
  }
  rebuildPlayoffs(ev);
  if (ev.started)
    notifyTeams(
      ev.divs.flatMap(d => d.teams),
      'Schedule modified: {0}. Check your new times.',
      [ev.name],
      '#ev-' + ev.id
    );
  toast(T('Playoffs updated · pool matches unchanged'));
  render();
  offerCut(ev);
}
