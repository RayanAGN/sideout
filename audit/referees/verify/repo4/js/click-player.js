/* click-player.js · The buttons of the player screens: a tournament, its schedule, scores, standings, my team, registering.
   Called by onClick (actions.js) with what it found about the click (e, g, a0, a, act, id, m, OEV, ODIV).
   Returns false when the button is not one of this file's, so that onClick asks the next file;
   anything else means the click was handled. */
function clickPlayer(e, g, a0, a, act, id, m, OEV, ODIV) {
  switch (act) {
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
    }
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
        `${head(T('Dispute score'))}<span class="muted small">${esc(tName(m.home))} ${setsText(m.sets)} ` +
          `${esc(tName(m.away))}</span><div class="field"><label for="dp">${T('What is wrong?')}</label>` +
          `<textarea id="dp" placeholder="${T('Set 2 was 25–23 for us')}"></textarea></div>` +
          `<button class="btn primary" data-act="doDispute" data-id="${m.id}">${T('Send to the organizer')}</button>`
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
    }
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
    case 'skin':
      S.skin = a.dataset.v;
      render();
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
    case 'divOpen':
      ui.openDiv = ui.openDiv || {};
      ui.openDiv[a.dataset.d] = a.dataset.o ? a.dataset.o !== '1' : !ui.openDiv[a.dataset.d];
      ui.justOpen = ui.openDiv[a.dataset.d] ? a.dataset.d : null;
      render();
      ui.justOpen = null;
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
    case 'theme':
      S.theme = a.dataset.v;
      render();
      break;
    case 'pubView':
      ui.pubView = a.dataset.v;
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
    case 'rmTestAll': {
      const ev = OEV();
      ask(
        T('Remove every test team? A schedule that uses them is cleared.'),
        T('Remove'),
        () => {
          const n = ev.divs.reduce((k, d) => k + rmTest(ev, d), 0);
          toast(T('{0} test teams removed', n));
          render();
        },
        true
      );
      break;
    } /* the Schedule page, 18.120 */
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
    case 'orgStart':
      S.orgMode = S.orgMode || {};
      S.orgMode[S.me] = true;
      save();
      ui.nev = null;
      newEvModal();
      break;
    default:
      return false;
  }
  return true;
}
