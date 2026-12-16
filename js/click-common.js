/* click-common.js · The buttons every screen shares: windows, language, notifications, the install bar, the account.
   Called by onClick (actions.js) with what it found about the click (e, g, a0, a, act, id, m, OEV, ODIV).
   Returns false when the button is not one of this file's, so that onClick asks the next file;
   anything else means the click was handled. */
function clickCommon(e, g, a0, a, act, id, m, OEV, ODIV) {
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
    case 'player':
      playerModal(a.dataset.u);
      break;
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
    case 'org':
      orgModal(a.dataset.o);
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
    case 'pdCancel':
      pdEnd();
      break;
    default:
      return false;
  }
  return true;
}
