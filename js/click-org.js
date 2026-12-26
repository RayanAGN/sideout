/* click-org.js · The buttons of the organizer console that change the tournament’s settings, categories, teams and messages.
   Called by onClick (actions.js) with what it found about the click (e, g, a0, a, act, id, m, OEV, ODIV).
   Returns false when the button is not one of this file's, so that onClick asks the next file;
   anything else means the click was handled. */
function clickOrg(e, g, a0, a, act, id, m, OEV, ODIV) {
  switch (act) {
    case 'score':
      if (!canScore(m)) {
        toast(T('Only the two teams, the referee team or the organizer can enter this score.'));
        break;
      }
      scoreModal(id);
      break;
    case 'bracket':
      (ui.bracketD = ui.bracketD || {})[a.dataset.d] = a.dataset.v;
      render();
      break;

    case 'cal':
      calModal();
      break;
    case 'shareReg':
      copy(location.href.split('#')[0] + '#reg-' + a.dataset.ev, T('Registration link copied'));
      break;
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
              `${head(T('{0} joined {1}', esc(nm), esc(team(tid).name)))}<p style="margin:0">` +
                `${T('Call or text {0} to welcome them to the team.', esc(nm))}</p><a class="btn primary" href="tel:` +
                `${esc(f.phone.replace(/[^0-9+]/g, ''))}">${esc(fmtPhone(f.phone))}</a><span class="hint">` +
                `${T('You will find this number again on the tournament page.')}</span>`
            );
          else toast(T('{0} joined {1}.', nm, team(tid).name));
        })
        .catch(e => {
          a.disabled = false;
          toast(faErr(e));
        });
      break;
    }
    case 'surnames': {
      const ls = ui.reg.players.map(surOf).filter(Boolean);
      ui.reg.name = ls.join(' / ');
      registerModal(ui.reg.ev, ui.reg.edit);
      break;
    }
    case 'paypal':
      team(a.dataset.t).paid = true;
      team(a.dataset.t).method = 'PayPal';
      toast(T('Paid by PayPal. Your team is active.'));
      render();
      break;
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
    /* « ‹ » on an organizer page: the screen before (18.121), else the overview */
    case 'oback':
      if (!navPop()) {
        ui.op = 'home';
        ui.anim = 'page';
        render();
        window.scrollTo(0, 0);
      }
      break;
    /* « Menu » opens the side menu on a phone; its ✕ and the dimmed page close it (Rayan, 26 Dec. 2026) */
    case 'omenu':
      orgMenu(a.dataset.v === 'open');
      break;
    case 'opage': {
      const before = NAV.before || navSnap();
      ui.op = a.dataset.v;
      if (ui.op === 'cap') capSeen(OEV());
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

    case 'osec': {
      /* a section link of the side menu: open the card if it is folded, then bring it to the top */
      const e = orgSecs()[+a.dataset.i];
      if (!e) break;
      if (e.tagName === 'DETAILS' && !e.open) {
        e.open = true;
        delete ui.shut[e.dataset.fold];
      }
      e.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
      break;
    }
    case 'ocat': {
      const before = NAV.before || navSnap();
      openCat(a.dataset.d, !!a.dataset.more);
      navStep(before);
      break;
    }
    case 'stp': {
      const ev = OEV0();
      const k = a.dataset.k;
      const dv = +a.dataset.v;
      /* going down to 1 court per referee team (not possible while each team takes 2 courts): say first what it would cost */
      if (k === 'rules:refCourts' && dv < 0 && refCap(ev) === 2 && !refPair(ev)) {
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
    case 'row3': {
      /* 18.153 (Rayan, 26 Dec. 2026: « Ajoute une option d'autoriser 3 matchs de suite »): the box is rules.maxPlay, 2 or 3 */
      const ev = OEV();
      ev.rules.maxPlay = a.checked ? ALLOWED_IN_ROW : DEF_RULES.maxPlay;
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      render();
      break;
    }
    case 'allStart': {
      /* 18.126 (Chris, 18 Dec. 2026: « une option qui oblige de tous commencer au début du tournoi ») */
      const ev = OEV();
      ev.rules.allStart = a.checked;
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      render();
      break;
    }
    case 'refOther': {
      const ev = OEV();
      ev.rules.refOther = a.checked;
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      render();
      break;
    }
    case 'noRefOk': {
      /* « Matchs sans arbitre permis » (Rayan, 17 Dec. 2026): '' (none when possible), 'few' or 'any' */
      const ev = OEV();
      if (a.dataset.v) ev.rules.noRefOk = a.dataset.v;
      else delete ev.rules.noRefOk;
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      render();
      break;
    }
    case 'refPair': {
      /* 18.87 (JF): « each team takes 2 courts » */
      const ev = OEV();
      ev.rules.refPair = a.dataset.v === '1';
      /* a referee team then covers at least 2 courts (refCap, js/sched/contract.js): the number kept is the one shown and used */
      if (refPair(ev) && ev.rules.refCourts < refCap(ev)) {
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
      if (['gender', 'type', 'level'].includes(f) && !d.nameCustom) d.name = autoName(d);
      render();
      break;
    }
    case 'fmtOpen':
      /* a phase row of a category (formats.js): its format window */
      ui.fsheet = { d: a.dataset.d, k: a.dataset.k };
      fmtSheet();
      break;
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
    case 'nePick': {
      /* a category of the new tournament (neGrid, 18.115): a tap picks it, a second tap removes it */
      const d = ui.nev,
        v = a.dataset.v;
      readNe();
      d.picks = d.picks.includes(v) ? d.picks.filter(x => x !== v) : d.picks.concat(v);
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
    }
    /* 18.149: « Pause before a net change » (netPause, contract.js) */
    case 'netPause': {
      const ev = OEV();
      if (ev.started) break;
      ev.netPause = a.checked;
      if (S.matches.some(m => m.ev === ev.id)) ev.schedStale = true;
      render();
      break;
    }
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
    case 'capFix':
      /* the status bar and the overview row: the Capacity page (18.116: its own page again) */
      close();
      ui.op = 'cap';
      render();
      window.scrollTo(0, 0);
      break;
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
        ui.cap.pick = a.dataset.i === 'p' ? 'p' : +a.dataset.i; /* 'p': more teams in one category (18.118) */
        ui.cap.picked = true;
        capDraw();
      }
      break;
    }
    case 'capPlus': {
      if (ui.cap) {
        ui.cap.pick = 'p';
        ui.cap.plusI = +a.dataset.v; /* the category that gets the extra teams (18.118) */
        ui.cap.picked = true;
        capDraw();
      }
      break;
    }
    case 'capUse': {
      const c = ui.cap,
        o = c && capOpt(c);
      if (!o) break;
      /* 18.135: the change is kept with what was there before, shown at the top of the page with « Undo change » (chgBanner) */
      const was = c.key !== 'ne' && chgBefore(evById(c.key));
      const say = capApply(c, o);
      if (was) chgKeep(evById(c.key), was, [say]);
      else if (say) toast(say);
      if (c.key !== 'ne') {
        if ($('#modal').innerHTML) close();
        render(); /* 18.138 (Rayan): the page stays where it is */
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
      if (!srcOf(d.from) && !d.cats.length) {
        const el = $('#neErr');
        el.textContent = T('Pick at least one category.');
        el.hidden = false;
        break;
      } /* 18.115: nothing is picked by default */
      const cats = d.cats;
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
      /* 18.129 (Rayan, 19 Dec. 2026: « il ne faut pas faire ce calcul de capacité avant d'avoir confirmé tous les réglages »): no
         capacity search at creation any more (issue #6 started one here); the capacity window, after the formats and the rules
         (18.119: « Next: Capacity »), searches and its « Done » sets the maximums. */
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
          ? `<b>${left === 1 ? T('1 match is not played yet.') : T('{0} matches are not played yet.', left)}</b><br>` +
              `${T('End the tournament anyway? These matches stay unplayed and a division only gets a champion if its final was played.')}`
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
        hadCons = consSeats(d) > 0;
      d.poMode = a.dataset.v;
      const hasCons = consSeats(d) > 0;
      if (hadCons && !hasCons) toast(T('Each structure has its own consolation setting: turn it on below if you want one.'));
      poChanged(ev);
      render();
      break;
    }
    /* 18.131: « Copy these settings to the other categories » (copyPop, copyCat in organizer.js) */
    case 'copyCat': {
      const ev = OEV();
      ui.copy = {
        from: a.dataset.d,
        parts: { fee: true, po: true, fmt: true, pools: true, reg: true },
        to: Object.fromEntries(ev.divs.map(d => [d.id, true]))
      };
      copyPop();
      break;
    }
    case 'copyPart':
    case 'copyTo':
      ui.copy[act === 'copyPart' ? 'parts' : 'to'][a.dataset.v] = a.checked;
      copyPop();
      break;
    case 'copyGo': {
      const n = copyCat(OEV());
      close();
      save();
      render();
      toast(T('Settings copied to {0} categories.', n));
      break;
    }
    case 'consTogAll': {
      const ev = OEV(),
        d = ODIV(),
        rest = (d.teams.length || d.max) - mainSeats(d);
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
      modal(
        `${head(T('Start later'))}<p style="margin:0"><b>${esc(T0.name)}</b> · ` +
          `${T('The schedule will not give this team a match before this time.')}</p>
       <div class="field">` +
          `<label for="late-t">${T('Not before')}</label><input type="time" id="late-t" value="` +
          `${T0.notBefore || hm(evById(T0.ev).start + (evById(T0.ev).slot || 45) * MIN)}">` +
          `</div>
       <label class="switch srow2"><span class="grow"><b>${T('No refereeing before either')}</b>` +
          `<span class="hint" style="display:block">${T('Off: the team can still referee before its first match.')}` +
          `</span></span><input type="checkbox" id="late-r" ${T0.lateRefs ? 'checked' : ''}>` +
          `<span class="sw" aria-hidden="true"></span>` +
          `</label>
       <button class="btn primary" data-act="lateSave" data-t="${t}">${T('Save')}</button>` +
          `${T0.notBefore ? `<button class="btn ghost" data-act="lateClear" data-t="${t}">${T('No time limit')}</button>` : ''}`
      );
      break;
    }
    case 'lateSave':
    case 'lateClear': {
      const t = a.dataset.t,
        T0 = team(t),
        ev = evById(T0.ev),
        was = chgBefore(ev),
        had = [T0.notBefore, T0.lateRefs];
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
      const said = T0.notBefore ? T('{0} arrives at {1}', esc(T0.name), T0.notBefore.replace(':', ' h ')) : '';
      /* 18.147: the fewest matches moved (lateRepair), shown before/after with « Undo » (chgKeep); else a new schedule, as before */
      const fix = S.matches.some(m => m.ev === ev.id) && !stale(ev) && T0.notBefore ? lateRepair(ev, t) : null;
      if (fix) {
        const back = was.restore;
        was.restore = () => {
          back();
          [T0.notBefore, T0.lateRefs] = had;
        };
        chgKeep(ev, chgDiff(ev, was), [said, ...chgSays(ev, was)], T('Change applied'));
        ui.op = 'schedule'; /* the schedule, its moved matches marked (chgWas) */
        save();
        render();
        scrollTo(0, 0);
        break;
      }
      if (S.matches.some(m => m.ev === ev.id)) {
        ev.schedStale = true;
        /* 18.137: the reason, said in the banner after the rebuild (chgSays) */
        if (!ui.why || ui.why.key !== ev.id) ui.why = { key: ev.id, says: [] };
        ui.why.says.push(
          T0.notBefore ? T('{0} arrives at {1}', esc(T0.name), T0.notBefore.replace(':', ' h ')) : T('{0}: no time limit', esc(T0.name))
        );
        toast(T('Saved. Regenerate the schedule to apply it.'));
      } else toast(T('Saved.'));
      render();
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
    case 'thirdTog': {
      const ev = OEV(),
        d = ODIV();
      d.third = a.checked;
      poChanged(ev);
      render();
      break;
    }
    case 'schedView':
      ui.schedView = a.dataset.v;
      render();
      break;
    case 'showPastOrg':
      ui.showPastOrg = a.dataset.v === '1';
      render();
      break;
    case 'daysModal':
      daysModal();
      break;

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

    case 'toggleReg': {
      const ev = OEV();
      ev.regOpen = !ev.regOpen;
      delete ev.regShut;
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
    case 'fillRefs': {
      const n = fillMissingRefs(OEV());
      toast(n ? T('{0} referees assigned', n) : T('No free team found. Pick one by hand.'));
      render();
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
    case 'withdraw': {
      const t = a.dataset.t,
        ev = evById(team(t).ev),
        d = ev.divs.find(x => x.id === team(t).div);
      if (S.matches.some(m => m.ev === ev.id && [m.home, m.away, m.ref].includes(t))) {
        modal(
          `${head(T('{0} will not be there', esc(tName(t))))}<p style="margin:0">` +
            `${T('Remove the team and adjust the schedule with as few changes as possible: every other team keeps its times, only some opponents change.')}` +
            `</p>${(() => {
              const pl = S.matches.filter(m => m.ev === ev.id && played(m) && (m.home === t || m.away === t)).length,
                rf = S.matches.filter(m => m.ev === ev.id && !played(m) && m.ref === t).length;
              return pl || rf
                ? `<ul class="small" style="margin:0;padding-left:18px">` +
                    `${pl ? `<li>${T('Its {0} played matches stay in the history but no longer count in the standings.', pl)}</li>` : ''}${rf ? `<li>${rf === 1 ? T('Its referee duty goes to a free team (if none is free, the match is flagged).') : T('Its {0} referee duties go to free teams (a match with no free team is flagged).', rf)}` + `</li>` : ''}` +
                    `</ul>`
                : '';
            })()}` +
            `
         <button class="btn primary" data-act="absentGo" data-d="${d.id}" data-t="${t}">` +
            `${T('Remove and adjust the schedule')}</button>
         ` +
            `${(() => {
              const p3 = absent3Plan(ev, d, t, false);
              return p3
                ? `<div class="banner"><span class="grow">` +
                    `${T('Pool {0} would have {1} teams: {2} matches each instead of {3}. In 3 sets ({4}), every team plays about as much as planned, and no other match of the day moves.', p3.letter, p3.n, p3.n - 1, p3.nWas - 1, esc(shortFmt(p3.key)))}` +
                    `</span></div><button class="btn" data-act="absent3" data-t="${t}">${T('See the pool in 3 sets')}</button>`
                : '';
            })()}` +
            `
         ${ev.started ? '' : `<button class="btn" data-act="withdrawOnly" data-d="${d.id}" data-t="${t}">` + `${T('Remove only (the schedule will have to be generated again)')}</button>`}` +
            `
         <button class="btn ghost" data-act="close">${T('Cancel')}</button>`
        );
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
      modal(
        `${head(T('Pool {0} in 3 sets', p3.letter))}<p style="margin:0">` +
          `${T('{0} is removed. The {1} matches of the pool are played in 3 sets ({2}, {3} min each). No other match of the day moves.', esc(tName(t)), p3.placed.length, esc(shortFmt(p3.key)), p3.L)}` +
          `</p>
        <div class="olist">` +
          `${p3.placed
            .slice()
            .sort((x, y) => x.start - y.start)
            .map(
              q =>
                `<div class="orow" style="cursor:default"><span class="num" style="min-width:64px">${fTime(q.start)}</span>` +
                `<span class="grow"><b>${esc(tName(q.home))} – ${esc(tName(q.away))}</b><span class="tm2">` +
                `${cName(q.court)}${q.ref ? ' · ' + T('Referee') + ' ' + esc(tName(q.ref)) : ''}</span></span></div>`
            )
            .join('')}` +
          `</div>
        <p class="muted small" style="margin:0">` +
          `${T('The pool ends at {0} (it was planned to end at {1}).', fTime(p3.end), fTime(p3.endWas))}` +
          `</p>
        <div class="row"><button class="btn primary" data-act="absent3Go" data-t="${t}">${T('Accept')}` +
          `</button><button class="btn" data-act="withdraw" data-t="${t}">${T('Back')}</button></div>`
      );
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
      if (ui.op !== 'divs' && ui.op !== 'cats') openCat(nd.id);
      else render();
      break;
    }
    /* 18.138 (Rayan: « un crayon pour edit le nom des catégories… un warning… remettre par défaut »):
       the name changed by hand (catNameSet). The level becomes « Custom »: players looking for the preset
       category no longer find the tournament. « Back to default » gives the preset name and level back. */
    case 'catRename': {
      const d = OEV().divs.find(x => x.id === a.dataset.d);
      if (!d) break;
      const preset = esc(autoName(Object.assign({}, d, { level: d.levelWas || d.level })));
      modal(
        `${head(T('Category name'))}<div class="stack"><div class="field">` +
          `<label for="cr-name">${T('Name')}</label>` +
          `<input type="text" id="cr-name" maxlength="60" value="${esc(d.name)}"></div>` +
          `<div class="banner warn">` +
          T('With a name of your own, players looking for « {0} » will no longer find this tournament.', preset) +
          `</div><button class="btn primary" data-act="catRenameGo" data-d="${d.id}">${T('Save')}</button>` +
          (d.nameCustom ? `<button class="btn ghost" data-act="catRenameReset" data-d="${d.id}">${T('Back to default')}</button>` : '') +
          `</div>`
      );
      break;
    }
    case 'catRenameGo':
    case 'catRenameReset': {
      const d = OEV().divs.find(x => x.id === a.dataset.d),
        v = act === 'catRenameGo' ? ($('#cr-name').value || '').trim() : '';
      if (!d) break;
      catNameSet(d, v);
      close();
      save();
      render();
      break;
    }
    case 'rmDiv': {
      const ev = OEV();
      ev.divs = ev.divs.filter(d => d.id !== a.dataset.d);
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
            `${head(T('The day does not fit yet'))}<p style="margin:0">` +
              `${c.far ? T('With your maximums ({0}), there are far too many matches for the day ({1} pool matches for about {2} places).', c.cur.join(' + '), c.pool, c.room) : T('With your maximums ({0}), the final would end at {1}, {2} after closing time.', c.cur.join(' + '), fTime(c.end), capDur(c.over))}` +
              `</p><p class="muted small" style="margin:0">` +
              `${T('Teams sign up for a number of teams and a format. It is much easier to fix it now than once they are registered.')}` +
              `</p><div class="row"><button class="btn primary" data-act="capFix">${T('See what fits')}</button>` +
              `<button class="btn" data-act="openReg" data-force="1">${T('Open anyway')}</button></div>`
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
    default:
      return false;
  }
  return true;
}
