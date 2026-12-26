/* click-sched.js · The buttons of the organizer console that make or change the schedule:
   build, adjust, relay, absent teams, grid, referees.
   Called by onClick (actions.js) with what it found about the click (e, g, a0, a, act, id, m, OEV, ODIV).
   Returns false when the button is not one of this file's, so that onClick asks the next file;
   anything else means the click was handled. */
function clickSched(e, g, a0, a, act, id, m, OEV, ODIV) {
  switch (act) {
    case 'match':
      matchModal(id);
      break;
    case 'team':
      teamModal(a.dataset.t);
      break;
    case 'as':
      S.me = a.dataset.v;
      if (!isOrgUser()) S.mode = 'player';
      toast(T('Now viewing as {0}', me().name));
      go('home');
      break;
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
      modal(
        `${head(T('New schedule of {0}', esc(d.name)))}
        <p style="margin:0">` +
          `${p.anyPlayed ? T('The {0} matches to come are placed again from now on. Played matches stay.', p.n) : T('The {0} matches of the category are made again from its current settings.', p.n)}` +
          ` ${T('The {0} other matches of the tournament do not move.', p.frozen)}</p>
        <div class="banner ` +
          `${late ? 'bad' : worse ? 'warn' : ''}"><span class="grow">` +
          `${p.poolEnd ? T('Pools end at {0} (now: {1}).', hm(p.poolEnd), p.poolEndWas ? hm(p.poolEndWas) : '–') + ' ' : ''}${T('Last match ends at {0} (now: {1}).', hm(p.end), hm(p.endWas))}${late ? ' ' + T('That is after closing time ({0}).', hm(p.closeT)) : ''}` +
          `</span></div>
        <p class="muted small" style="margin:0">` +
          `${T('{0} matches change time or court.', p.moved)}</p>
        <div class="olist">` +
          `${p.placed
            .slice()
            .sort((x, y) => x.start - y.start || String(x.court).localeCompare(String(y.court), undefined, { numeric: true }))
            .map(
              q =>
                `<div class="orow" style="cursor:default"><span class="num" style="min-width:64px">${hm(q.start)}</span>` +
                `<span class="grow"><b>${esc(tName(q.home) || slotLabel(q.hs, q))} – ` +
                `${esc(tName(q.away) || slotLabel(q.as, q))}</b><span class="tm2">` +
                `${cName(q.court)}${q.stage === 'pool' ? ' · ' + T('Pool {0}', q.pool) : q.label ? ' · ' + esc(q.label) : ''}${q.ref ? ' · ' + T('Referee') + ' ' + esc(tName(q.ref)) : ''}` +
                `</span></span></div>`
            )
            .join('')}` +
          `</div>
        <div class="row"><button class="btn primary" data-act="relayGo" data-d="${d.id}">${T('Accept')}` +
          `</button><button class="btn" data-act="close">${T('Cancel')}</button></div>`
      );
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
      modal(
        `${head(T('Adjust the schedule'))}
        <p style="margin:0">` +
          `${T('Played matches and matches under way stay. The {0} matches to come keep their court and time when the new settings allow it; the others are placed again in the free court time.', p.n)}` +
          `</p>
        <div class="banner ${late ? 'bad' : worse ? 'warn' : ''}"><span class="grow">` +
          `${T('Last match ends at {0} (now: {1}).', hm(p.end), hm(p.endWas))}${late ? ' ' + T('That is after closing time ({0}).', hm(p.closeT)) : ''}` +
          `</span></div>
        <p class="muted small" style="margin:0">` +
          `${T('{0} matches change time, court or length.', p.moved)}</p>
        <div class="row">` +
          `<button class="btn primary" data-act="adjustGo">${T('Accept')}</button><button class="btn" data-act="close">` +
          `${T('Cancel')}</button></div>`
      );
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
      const was = chgBefore(ev); /* 18.135: what was there before, for « Undo change » (chgBanner) */
      let says;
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
        says = [T('Closing time is now {0}.', fTime(to))];
      } else {
        const r = fitResults(f)[+v];
        if (!r) break;
        says = r.set.flatMap(k => f.L[k].say().split(' · '));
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
        const moved = generate(ev);
        if (moved.length) says.push(waySay(moved));
        const o = overHours(ev);
        if (o) toast(T('Applied, but {0} matches still end after closing time.', o.n));
      }
      chgKeep(ev, was, says); /* the banner at the top says what changed and the end of the day before and after */
      render();
      window.scrollTo(0, 0); /* the banner in view */
      break;
    }
    case 'chgUndo':
      chgUndo(OEV());
      break;
    /* « Pourquoi cet horaire » (js/justify.js) */
    case 'jToggle':
      jOrCap(jToggle);
      break;
    case 'jTick':
      jOrCap(e => jTick(e, a.dataset.id, a.checked));
      break;
    case 'jTab':
      jOrCap(e => jTab(e, a.dataset.v));
      break;
    case 'jApply':
      jApply(OEV());
      break;
    case 'jBest':
      jOrCap(jBest);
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
    case 'gridZoom':
      S.gridZoom = a.dataset.v;
      render();
      document.querySelectorAll('.gscroll').forEach(g => {
        g.scrollLeft = 0;
      });
      break;
    case 'gscroll': {
      const sc = $('#gs-' + a.dataset.d),
        col = sc?.querySelector('.gh:not(.gsticky)');
      if (sc) sc.scrollBy({ left: +a.dataset.v * ((col?.offsetWidth || 160) + 1), behavior: 'smooth' });
      break;
    }
    case 'testFill' /* 18.120: test teams in every category, then the same build as the button (falls through) */:
      if (capFirst(OEV())) break; /* 18.129: the capacity first */
      testFill(OEV());
    // falls through
    case 'build': {
      const ev = OEV(),
        scored = S.matches.some(x => x.ev === ev.id && played(x));
      if (capFirst(ev)) break;
      if (poOnly(ev)) {
        doBuildPo(ev);
        break;
      }
      takeWay(ev); /* issue #8: the schedule follows the way the status bar announced */
      const has = S.matches.some(x => x.ev === ev.id),
        seen = !!a.dataset.ok,
        before = navSnap();
      const run = () => {
        toast(T('Building the schedule…'), null, true);
        setTimeout(run0, 40);
      }; /* let the message show before the work (a few seconds for a big tournament) */
      const run0 = () => {
        /* 18.137: a rebuild keeps what was there before; the Schedule page then shows what changed, marked match by match, with
           « Undo change » (chgBanner) */
        const was = has && chgBefore(ev);
        const moved = generate(ev);
        if (was) {
          chgKeep(ev, chgDiff(ev, was), chgSays(ev, was).concat(moved.length ? waySay(moved) : []), T('Schedule rebuilt'));
          ui.op = 'schedule';
          navStep(before);
          window.scrollTo(0, 0);
        }
        refMissing(ev, refCap(ev), S.matches.filter(m => m.ev === ev.id && noRefM(m)).length);
        ui.orgTab = 'schedule';
        offerCut(ev);
        const miss = S.matches.filter(x => x.ev === ev.id && noRefM(x)).length;
        if (miss && refCap(ev) === 1)
          setTimeout(
            () =>
              ask(
                T('Are you sure? {0} matches have no referee with 1 court per referee team.', miss),
                T('Switch to 2 courts'),
                () => {
                  ev.rules.refCourts = 2;
                  generate(ev);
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
      if (seen) close();
      /* 18.137: the floating button (data-ok) rebuilds at once, the undo is on the Schedule page; asked first when teams see it */
      scored
        ? ask(T('Rebuilding deletes the scores already entered for this tournament.'), T('Rebuild schedule'), run, true)
        : has && !seen
          ? ask(
              T('Rebuild the schedule? Matches you moved and referees you picked by hand will be replaced.'),
              T('Rebuild schedule'),
              run,
              true
            )
          : seen && isPub(ev)
            ? ask(T('The schedule is published: the teams will see the new times.'), T('Rebuild schedule'), run)
            : run();
      break;
    }
    case 'chgOnly':
      if (ui.chg) ui.chg.only = !ui.chg.only;
      render();
      break;
    case 'findDelays': {
      /* 18.126: the search for a later start, only when the organizer asks for it (choicesCard) */
      const ev = OEV();
      findDelays(ev, delayRefresh);
      delayRefresh(ev)();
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
        const had = startAtOf(d),
          base = r.base;
        d.startAt = act === 'delayDiv' ? p.to : p.had || '';
        buildEvent(ev, base);
        if (act === 'delayDiv') ev.report.undo = { div: d.id, from: p.from, to: p.to, had };
        render();
        toast(T('{0} starts at {1}', d.name, (startAtOf(d) || dayCfg(ev, 0).start).replace(/^0/, '').replace(':', ' h ')));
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
        const was = chgBefore(ev); /* 18.143: the banner « avant / après » with « Annuler le changement » (chgKeep) */
        buildEvent(ev, ev.report.base, al.sig);
        chgKeep(ev, chgDiff(ev, was), chgSays(ev, was), ev.report.picked ? T('Option applied') : T('Recommended schedule restored'));
        if (ev.started)
          notifyTeams(
            ev.divs.flatMap(d => d.teams),
            'Schedule modified: {0}. Check your new times.',
            [ev.name],
            '#ev-' + ev.id
          );
        render();
        window.scrollTo(0, 0);
      };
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
    case 'fixRefs':
      if ($('#modal').innerHTML) close();
      ui.op = 'schedule';
      ui.onlyNoRef = true;
      ui.hlTeam = null;
      render();
      break;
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
      modal(
        `${head(T('{0} removed', esc(name)))}
       <p style="margin:0">${T('Every other team keeps its times.')}` +
          `</p>
       ${
         r.changes.length
           ? `<div class="stack" style="gap:6px">` +
             `${r.changes
               .map(
                 c =>
                   `<div class="banner ${c.cancel ? '' : 'good'}"><span class="grow"><span class="lbl">${fDay(c.m.start)} ` +
                   `${fTime(c.m.start)} · ${esc(cName(c.m.court))}</span><br>` +
                   `${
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
                         : `<b>${tl(c.m.home)} ${T('vs')} ${tl(c.m.away)}</b><span class="hint" style="display:block">` +
                           `${T('{0} replaces {1}', tl(c.P), esc(name))} · ${why[c.how]}</span>`
                   }` +
                   `</span></div>`
               )
               .join('')}` +
             `</div>`
           : `<span class="hint">${T('No match to change.')}</span>`
       }` +
          `
       ${r.bracket === 'redrawn' ? `<span class="hint">${T('The playoff brackets were redrawn, each round at its own length.')}</span>` : ''}` +
          `
       ${r.noRef.length ? `<div class="banner bad" style="flex-direction:column;align-items:flex-start"><b>` + `${r.noRef.length === 1 ? T('1 match has no referee: no team is free at that time.') : T('{0} matches have no referee: no team is free at that time.', r.noRef.length)}` + `</b><span class="small">` + `${r.noRef.map(m => `${fDay(m.start)} ${fTime(m.start)} · ${esc(cName(m.court))}`).join('<br>')}</span>` + `<button class="btn sm" data-act="fixRefs">${T('Pick a referee')}</button></div>` : ''}` +
          `
       ${r.doubled && r.doubled.length ? `<div class="banner warn" style="flex-direction:column;align-items:flex-start"><b>` + `${T('No free team: some teams referee 2 courts at the same time.')}</b><span class="small">` + `${r.doubled.map(m => `${esc(tName(m.ref))} · ${fDay(m.start)} ${fTime(m.start)} · ${esc(cName(m.court))}`).join('<br>')}` + `</span><button class="btn sm" data-act="fixRefs">${T('Pick a referee')}</button></div>` : !r.noRef.length && r.refsMoved ? `<span class="hint">${r.refsMoved === 1 ? T('Its referee duty went to another team.') : T('Its {0} referee duties went to other teams.', r.refsMoved)}` + `</span>` : ''}` +
          `
       <span class="hint">${T('The teams concerned were notified.')}` +
          `</span>
       <button class="btn primary" data-act="close">${T('OK')}</button>`
      );
      render();
      break;
    }
    case 'move':
      moveModal(id);
      break;
    default:
      return false;
  }
  return true;
}
