/* Sideout · js/cloud.js
   The server (Supabase): reading and writing tournaments, live updates, notifications.
   Plain scripts loaded in order by index.html: everything declared at the top level is shared by all the files. */
/* ============ Real data (Supabase) ============
   Two separate modes on a device: the demo (fictional data, the default) and real data (beta), shared through Supabase.
   In real mode each tournament is one document (settings, divisions, teams, schedule, scores, announcements). Everyone
   can read published tournaments; only the organization's admins can write them (row level security on the server).
   Writes carry the version they started from, so a phone never overwrites a newer version saved by another phone. */
/* Two servers: the live site (its own domain) uses the main project; every other address (the test site, local copies) uses the test project. */
const LIVE_HOSTS = window.LIVE_HOSTS || []; /* set at the top of the page */
const SB_ENVS = {
  live: { url: 'https://cbquqoezkiofbvlheudd.supabase.co', key: 'sb_publishable_fQLD_QZa65sAo0d_EdVXxw_M07w8DKY' },
  test: { url: 'https://mzdjfpcjynizpdoozyiu.supabase.co', key: 'sb_publishable_95ZEtYGZV1uNnflAeoUKyw_B1_-qrtM' }
};
const SB_ENV = LIVE_HOSTS.includes(location.hostname) ? 'live' : 'test',
  SB_URL = SB_ENVS[SB_ENV].url,
  SB_KEY = SB_ENVS[SB_ENV].key;
const SB_LIB = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.119.0/dist/umd/supabase.js';
let sbP = null,
  sbc = null,
  cloudReady = false,
  pushT = null,
  pulling = false;
const cloud = () => (S.cloud = S.cloud || { ver: {}, hash: {}, orgHash: {} });
function loadSb() {
  if (sbc) return Promise.resolve(sbc);
  return (
    sbP ||
    (sbP = new Promise((res, rej) => {
      const s = document.createElement('script');
      s.src = SB_LIB;
      s.async = true;
      s.onload = () => {
        try {
          sbc = window.supabase.createClient(SB_URL, SB_KEY, {
            auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: 'sideout-auth' },
            global: { fetch: (u, o) => fetch(u, Object.assign({}, o, { cache: 'no-store' })) }
          });
          res(sbc);
        } catch (e) {
          rej(e);
        }
      };
      s.onerror = () => {
        sbP = null;
        s.remove();
        rej(new Error('lib'));
      };
      document.head.appendChild(s);
    }))
  );
}
function emptyLive() {
  return {
    v: 7,
    live: true,
    templates: [],
    me: 'guest',
    mode: 'player',
    lang: S?.lang || 'fr',
    users: {},
    teams: {},
    events: [],
    matches: [],
    notes: [],
    ann: [],
    favs: {},
    orgs: [],
    authV: 1
  };
}
function setLive(on) {
  try {
    localStorage.setItem('sideout-mode', on ? 'live' : 'demo');
  } catch (e) {}
  location.reload();
}

/* ---- start: session, data, live updates ---- */
async function cloudStart() {
  if (!LIVE) return;
  let c;
  try {
    c = await loadSb();
  } catch (e) {
    toast(T('Could not reach the Sideout server. Check your connection.'));
    return;
  }
  const { data } = await c.auth.getSession();
  if (data?.session) await cloudUser(data.session.user);
  else if (!isGuest()) {
    S.me = GUEST;
  }
  c.auth.onAuthStateChange((ev, ses) => {
    if (ev === 'SIGNED_OUT' && !isGuest()) {
      superOff();
      S.me = GUEST;
      save();
      render();
    }
  });
  await cloudPull();
  cloudReady = true;
  render();
  c.channel('events-live')
    .on('postgres_changes', { event: '*', schema: 'public', table: 'events' }, p => {
      if (p.eventType === 'DELETE') {
        if (p.old?.id) dropEvent(p.old.id);
      } else if (p.new?.data) mergeRow(p.new);
      applyRemote();
    })
    .subscribe();
  listenNotes();
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) cloudPull().then(applyRemote);
  });
  setInterval(() => {
    if (!document.hidden) cloudPull().then(applyRemote);
  }, 60000);
}
document.addEventListener(
  'change',
  e => {
    if (render.busy) e.stopImmediatePropagation();
  },
  true
);
const inField = () => {
  const a = document.activeElement;
  return !!(a && a.matches && a.matches('input:not([type=checkbox]):not([type=radio]),textarea,select') && a.closest('#app'));
};
let ptrHeld = false;
document.addEventListener(
  'pointerdown',
  () => {
    ptrHeld = true;
  },
  true
);
['pointerup', 'pointercancel'].forEach(k =>
  document.addEventListener(
    k,
    () => {
      ptrHeld = false;
    },
    true
  )
);
document.addEventListener('focusout', () => {
  if (!applyRemote.pending) return;
  const go = () => {
    if (!applyRemote.pending) return;
    if (ptrHeld) {
      setTimeout(go, 200);
      return;
    }
    if (inField()) return;
    applyRemote.pending = false;
    applyRemote();
  };
  setTimeout(go, 300);
});
function applyRemote() {
  applyingRemote = true;
  try {
    save0();
    /* 18.34: every save comes back from the server a moment later; redrawing then, in the middle of a word or of a time, is what moved the cursor (never seen in demo mode, which has no server) */
    if (!$('#modal').innerHTML && inField()) {
      applyRemote.pending = true;
      return;
    }
    if (!$('#modal').innerHTML) render();
    else {
      const m = $('#modal').innerHTML,
        keep = modalFields();
      render();
      $('#modal').innerHTML = m;
      keep();
    }
  } finally {
    applyingRemote = false;
  }
}
/* 18.4 (Muse: "25-12" saved as "25-1"): an update from the server while a sheet is open redraws it from its HTML, which holds the values
   it was opened with, not what is being typed. Keep what was typed, and the cursor, in every field. */
function modalFields() {
  const vals = [...document.querySelectorAll('#modal input[id], #modal textarea[id], #modal select[id]')].map(el => [
      el.id,
      el.value,
      el.checked
    ]),
    a = document.activeElement,
    fid = a && a.closest && a.closest('#modal') ? a.id : null;
  let s0 = null,
    s1 = null;
  try {
    if (fid) {
      s0 = a.selectionStart;
      s1 = a.selectionEnd;
    }
  } catch (e) {}
  return () => {
    vals.forEach(([id, v, c]) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.value = v;
      if (el.type === 'checkbox' || el.type === 'radio') el.checked = c;
    });
    if (fid) {
      const el = document.getElementById(fid);
      if (el) {
        el.focus({ preventScroll: true });
        try {
          if (s0 != null) el.setSelectionRange(s0, s1);
        } catch (e) {}
      }
    }
  };
}
/* save without pushing (used when the data just came from the server) */
function save0() {
  S.appV = APP_VERSION;
  S.savedAt = Date.now();
  store.set(KEY, JSON.stringify(S));
}

async function cloudUser(u) {
  const c = sbc;
  let p = null;
  try {
    const r = await c.from('profiles').select('id,name,first,last').eq('id', u.id).maybeSingle();
    p = r.data;
  } catch (e) {}
  const cur = S.users[u.id] || {};
  S.users[u.id] = Object.assign(
    { id: u.id, first: '', last: '', name: '', level: '', gender: '' },
    cur,
    { email: u.email || cur.email || '', via: 'email' },
    p ? { first: p.first, last: p.last, name: p.name || (p.first + ' ' + p.last).trim() } : {}
  );
  S.me = u.id;
  return !!(p && p.first);
}
async function saveProfile(first, last) {
  const name = (first + ' ' + last).trim(),
    u = S.users[S.me];
  Object.assign(u, { first, last, name });
  const { error } = await sbc.from('profiles').upsert({ id: S.me, first, last, name, updated_at: new Date().toISOString() });
  if (error) throw error;
}

/* ---- read ---- */
/* 18.78: a pull asked for while another runs would be skipped; this one waits its turn (a captain's withdrawal, then the server's invitations) */
async function pullNow() {
  while (pulling) await new Promise(r => setTimeout(r, 200));
  await cloudPull();
  applyRemote();
}
async function cloudPull() {
  if (!sbc || pulling) return;
  pulling = true;
  try {
    const [o, a, e, su] = await Promise.all([
      sbc.from('orgs').select('id,name,email,owner'),
      isGuest() ? { data: [] } : sbc.from('org_admins').select('org_id,user_id').eq('user_id', S.me),
      sbc.from('events').select('id,org_id,listed,data,version'),
      isGuest() ? { data: false } : sbc.rpc('am_super')
    ]);
    if (o.error || e.error) throw o.error || e.error;
    if (!su.error) SUPER = su.data === true; /* a failed check keeps the last answer */
    const mine = new Set((a.data || []).map(x => x.org_id));
    (o.data || []).forEach(r => {
      let org = S.orgs.find(x => x.id === r.id);
      if (!org) {
        org = { id: r.id, admins: [] };
        S.orgs.push(org);
      }
      Object.assign(org, { name: r.name, email: r.email || '' });
      org.admins = mine.has(r.id)
        ? [...new Set([...(org.admins || []).filter(x => x === S.me), S.me])]
        : (org.admins || []).filter(x => x !== S.me);
      cloud().orgHash[r.id] = orgSig(org);
    });
    if (!isGuest()) await pullNotes();
    const seen = new Set((e.data || []).map(r => r.id));
    (e.data || []).forEach(mergeRow);
    /* a tournament that vanished from the list was deleted or unpublished elsewhere; our own ones are only removed by a real delete */
    S.events
      .filter(ev => cloud().ver[ev.id] && !seen.has(ev.id) && !isOwn(ev.org))
      .map(ev => ev.id)
      .forEach(dropEvent); /* own organizations only: a platform admin (SUPER) still loses one deleted elsewhere */
  } catch (err) {
    console.warn('pull', err);
  } finally {
    pulling = false;
  }
}
function mergeRow(r) {
  const C = cloud(),
    local = C.ver[r.id];
  if (local && local >= r.version) return;
  if (delPend && delPend.id === r.id) return; /* deleted here, undo still possible: the server copy must not bring it back */
  let d = r.data || {};
  if (!d.ev) return;
  /* changes made here and not sent yet (or on their way) are kept: rebase them on top of the newer server version */
  const mine = S.events.find(x => x.id === r.id),
    pend = mine && runsEv(mine) && C.hash[r.id] ? canon(packEvent(mine)) : null,
    rebase = pend && pend !== C.hash[r.id];
  if (rebase) d = merge3(JSON.parse(C.hash[r.id]), JSON.parse(pend), d);
  const i = S.events.findIndex(x => x.id === r.id);
  if (i >= 0) S.events[i] = d.ev;
  else S.events.push(d.ev);
  S.matches = S.matches.filter(m => m.ev !== r.id).concat(d.matches || []);
  Object.keys(S.teams).forEach(k => {
    if (S.teams[k].ev === r.id && !(d.teams || {})[k]) delete S.teams[k];
  }); /* 18.78: a team gone from the server (a captain withdrew it) leaves every device, so onTeam no longer sees it */
  Object.assign(S.teams, d.teams || {});
  Object.entries(d.users || {}).forEach(([id, u]) => {
    if (!S.users[id] || id !== S.me) S.users[id] = Object.assign({}, S.users[id] || {}, u);
  });
  S.ann = S.ann.filter(x => x.ev !== r.id).concat(d.ann || []);
  if (!S.orgs.find(o => o.id === r.org_id)) S.orgs.push({ id: r.org_id, name: '', admins: [] });
  C.ver[r.id] = r.version;
  C.hash[r.id] = canon(rebase ? r.data : packEvent(d.ev));
  if (rebase) cloudQueue();
}
function dropEvent(id) {
  S.events = S.events.filter(e => e.id !== id);
  S.matches = S.matches.filter(m => m.ev !== id);
  S.ann = S.ann.filter(a => a.ev !== id);
  delete cloud().ver[id];
  delete cloud().hash[id];
}

/* ---- write ---- */
const orgSig = o => JSON.stringify([o.name, o.email || '']);
/* key-order independent JSON (the database stores objects with its own key order) */
const canon = x =>
  JSON.stringify(x, (k, v) =>
    v && typeof v === 'object' && !Array.isArray(v)
      ? Object.keys(v)
          .sort()
          .reduce((o, key) => ((o[key] = v[key]), o), {})
      : v
  );
function packEvent(ev) {
  const tids = [...new Set(ev.divs.flatMap(d => d.teams.concat(d.wait || [])))],
    teams = {},
    users = {};
  tids.forEach(t => {
    if (S.teams[t]) teams[t] = S.teams[t];
  });
  Object.values(teams).forEach(t =>
    (t.players || []).forEach(p => {
      const u = S.users[p];
      if (u)
        users[p] = {
          id: p,
          first: u.first || '',
          last: u.last || '',
          name: u.name || '',
          guest: u.guest || undefined,
          invite: u.invite || undefined
        };
    })
  );
  return { ev, matches: S.matches.filter(m => m.ev === ev.id), teams, users, ann: S.ann.filter(a => a.ev === ev.id) };
}
function cloudQueue() {
  if (!LIVE || !sbc || isGuest() || !cloudReady) return;
  clearTimeout(pushT);
  pushT = setTimeout(cloudPush, 700);
}
async function cloudPush() {
  const C = cloud();
  C.dirty = C.dirty || {};
  for (const o of myOrgs()) {
    if (C.orgHash[o.id] === orgSig(o)) continue;
    const r =
      C.orgHash[o.id] === undefined
        ? await sbc.from('orgs').insert({ id: o.id, name: o.name || me().name || 'Organisation', email: o.email || null, owner: S.me })
        : await sbc
            .from('orgs')
            .update({ name: o.name, email: o.email || null })
            .eq('id', o.id);
    if (r.error) {
      console.warn('org', r.error);
      toast(T('Could not save to the Sideout server. Your changes are kept on this phone.'));
      return;
    }
    C.orgHash[o.id] = orgSig(o);
  }
  for (const ev of S.events.filter(runsEv)) {
    const body = packEvent(ev),
      h = canon(body);
    if (C.hash[ev.id] === h) continue;
    C.dirty[ev.id] = true;
    let r;
    if (!C.ver[ev.id])
      r = await sbc
        .from('events')
        .insert({ id: ev.id, org_id: ev.org, listed: ev.listed !== false, data: body })
        .select('version')
        .maybeSingle();
    else
      r = await sbc
        .from('events')
        .update({ data: body, listed: ev.listed !== false })
        .eq('id', ev.id)
        .eq('version', C.ver[ev.id])
        .select('version')
        .maybeSingle();
    if (r.error && r.error.code === '23505') {
      r = { data: null };
    } /* created meanwhile on another phone */
    if (r.error) {
      console.warn('event', r.error);
      C.dirty[ev.id] = false;
      toast(T('Could not save to the Sideout server. Your changes are kept on this phone.'));
      return;
    }
    if (!r.data) {
      /* someone saved first (another phone, or a player's registration or score): combine both changes, then save again */
      const f = await sbc.from('events').select('id,org_id,listed,data,version').eq('id', ev.id).maybeSingle();
      if (!f.data) {
        C.dirty[ev.id] = false;
        return;
      }
      const base = C.hash[ev.id] ? JSON.parse(C.hash[ev.id]) : f.data.data,
        merged = merge3(base, body, f.data.data),
        mh = canon(merged);
      const r2 = await sbc
        .from('events')
        .update({ data: merged, listed: merged.ev.listed !== false })
        .eq('id', ev.id)
        .eq('version', f.data.version)
        .select('version')
        .maybeSingle();
      C.dirty[ev.id] = false;
      C.ver[ev.id] = 0;
      if (r2.data) {
        mergeRow({ id: ev.id, org_id: ev.org, listed: merged.ev.listed !== false, data: merged, version: r2.data.version });
        C.hash[ev.id] = mh;
        applyRemote();
      } else {
        mergeRow(f.data);
        applyRemote();
        toast(T('This tournament was changed on another device. The latest version is shown; redo your last change if needed.'));
      }
      continue;
    }
    C.ver[ev.id] = r.data.version;
    C.hash[ev.id] = h;
    C.dirty[ev.id] = false;
  }
  save0();
}
async function cloudDelete(id) {
  if (!LIVE || !sbc) return;
  const { error } = await sbc.from('events').delete().eq('id', id);
  if (error) {
    console.warn('delete', error);
    toast(T('The tournament could not be deleted. Check your connection and try again.'));
    await cloudPull();
    applyRemote();
    return;
  }
  dropEvent(id);
}

/* ---- real-data sign-in (email + 6-digit code) ---- */
async function liveSend(email) {
  const c = await loadSb();
  const { error } = await c.auth.signInWithOtp({ email, options: { shouldCreateUser: true } });
  if (error) throw error;
}
async function liveVerify(email, code, type) {
  const c = await loadSb();
  const { data, error } = await c.auth.verifyOtp({ email, token: code, type: type || 'email' });
  if (error) throw error;
  return data.user;
}
/* Password accounts. The code by email is only for confirming a new address and for a forgotten password. */
async function livePwSignIn(email, password) {
  const c = await loadSb();
  const { data, error } = await c.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return liveSignedIn(data.user);
}
async function liveSignUp(email, password) {
  const c = await loadSb();
  const { data, error } = await c.auth.signUp({ email, password });
  if (error) throw error;
  if (data.user && Array.isArray(data.user.identities) && !data.user.identities.length)
    return { state: 'exists' }; /* the address already has an account */
  return data.session ? { state: 'in', user: data.user } : { state: 'code' };
}
async function liveResendSignup(email) {
  const c = await loadSb();
  const { error } = await c.auth.resend({ type: 'signup', email });
  if (error) throw error;
}
async function liveSendReset(email) {
  const c = await loadSb();
  const { error } = await c.auth.signInWithOtp({ email, options: { shouldCreateUser: false } });
  if (error) throw error;
}
async function liveSetPassword(password) {
  const { error } = await sbc.auth.updateUser({ password });
  if (error) throw error;
}
async function liveSignedIn(user) {
  const named = await cloudUser(user);
  try {
    await sbc.rpc('claim_invites');
  } catch (e) {}
  await cloudPull();
  listenNotes();
  save0();
  return named;
}
const superOff = () => {
  SUPER = false;
  SUPER_EV.clear();
};
async function liveSignOut() {
  superOff();
  try {
    if (notesCh) {
      sbc.removeChannel(notesCh);
      notesCh = null;
    }
    S.notes = [];
    await sbc?.auth.signOut();
  } catch (e) {}
}

function dataCard() {
  return `<section class="card stack"><h2>${T('Data')}${LIVE && SB_ENV === 'test' ? ` <span class="envtag">${T('Test server')}</span>` : ''}</h2>
   <div class="seg"><button data-act="dataMode" data-v="demo" aria-pressed="${!LIVE}">${T('Demo')}</button><button data-act="dataMode" data-v="live" aria-pressed="${LIVE}">${T('Real data (beta)')}</button></div>
   <span class="hint">${LIVE ? T('Real tournaments, shared between every phone. Sign in with your email to organize.') : T('Fictional tournaments to try the app. Nothing is shared.')}</span></section>`;
}

/* ---- players write through server functions (they never write the whole tournament) ---- */
const isUuid = x => /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(x || '');
const MATCH_ACTS = ['submitScore', 'confirm', 'doDispute', 'forfeit'],
  MATCH_KEYS = ['sets', 'status', 'postedAt', 'postedBy', 'postedTeam', 'live', 'disputed', 'log', 'forfeit'];
const clone = x => JSON.parse(JSON.stringify(x));
/* 18.85, review: a platform admin who changes a tournament he did not open as organizer (a forfeit or a withdrawal on its public
   page) gets it saved like one he opened, instead of seeing his change undone at the next pull. Only a click that changes it counts. */
function superHook(act) {
  if (!SUPER || MATCH_ACTS.includes(act) || act === 'submitReg') return; /* those two go through the player functions (liveHook) */
  const ev = ui.route === 'ev' && evById(ui.id);
  if (!ev || runsEv(ev)) return;
  const before = canon(packEvent(ev));
  setTimeout(() => {
    if (evById(ev.id) && canon(packEvent(ev)) !== before) {
      SUPER_EV.add(ev.id);
      cloudQueue();
    }
  }, 0);
}
/* Called before a click is handled: remember the state, let the app apply the change locally, then send it. */
function liveHook(act, a) {
  if (!LIVE || !sbc || isGuest()) return;
  if (MATCH_ACTS.includes(act)) {
    const mid = a.dataset.id || ui.draft?.id,
      m = S.matches.find(x => x.id === mid);
    const mev = m && evById(m.ev);
    if (!m || (mev && runsEv(mev))) return; /* what cloudPush saves is not sent twice (runsEv, 18.85) */
    const snap = clone(m);
    setTimeout(() => liveMatchSend(mid, snap), 0);
  }
  if (act === 'submitReg' && ui.reg) {
    const R = ui.reg,
      ev = evById(R.ev);
    if (!ev || runsEv(ev)) return;
    const before = new Set(Object.keys(S.teams)),
      editSnap = R.edit ? clone(S.teams[R.edit]) : null;
    setTimeout(() => liveRegSend(R, ev, before, editSnap), 0);
  }
}
function rpcErr(err) {
  const m = String(err?.message || '');
  return /taken/.test(m)
    ? T('This team name is already taken in this tournament.')
    : /already/.test(m)
      ? T('You are already on a team in this tournament.')
      : /closed/.test(m)
        ? T('Registration is closed for this tournament.')
        : /not your|confirm|status|forfeit|posted/.test(m)
          ? T('Only the two teams, the referee team or the organizer can enter this score.')
          : liveErr(err);
}
async function liveMatchSend(mid, snap) {
  const m = S.matches.find(x => x.id === mid);
  if (!m) return;
  const patch = {};
  MATCH_KEYS.forEach(k => {
    if (JSON.stringify(m[k] ?? null) !== JSON.stringify(snap[k] ?? null)) patch[k] = m[k] ?? null;
  });
  if (!Object.keys(patch).length) return;
  const { error } = await sbc.rpc('match_update', { p_event: m.ev, p_match: mid, p_patch: patch });
  if (error) {
    Object.keys(snap).forEach(k => {
      m[k] = snap[k];
    });
    MATCH_KEYS.forEach(k => {
      if (!(k in snap)) delete m[k];
    });
    save0();
    render();
    toast(rpcErr(error));
  }
}
let liveT = null;
function liveScorePush(m) {
  clearTimeout(liveT);
  if (!sbc) return;
  liveT = setTimeout(
    () =>
      sbc.rpc('match_update', { p_event: m.ev, p_match: m.id, p_patch: { live: m.live } }).then(r => {
        if (r.error) console.warn('live', r.error);
      }),
    400
  );
}
function regPayload(players) {
  const users = {},
    invites = [];
  players
    .filter(p => p !== S.me)
    .forEach(p => {
      const u = S.users[p] || {};
      users[p] = {
        first: u.first || '',
        last: u.last || '',
        name: u.name || '',
        guest: !isUuid(p) && !u.email ? true : undefined,
        invite: !isUuid(p) ? true : undefined
      };
      if (!isUuid(p) && u.email) invites.push({ id: p, email: u.email });
    });
  return { users, invites };
}
async function liveRegSend(R, ev, before, editSnap) {
  if (editSnap) {
    const t = S.teams[editSnap.id],
      { users, invites } = regPayload(t.players);
    const { error } = await sbc.rpc('edit_roster', {
      p_event: ev.id,
      p_team: t.id,
      p_name: t.name,
      p_players: t.players,
      p_users: users,
      p_invites: invites
    });
    if (error) {
      S.teams[editSnap.id] = editSnap;
      save0();
      render();
      toast(rpcErr(error));
    }
    return;
  }
  const tid = Object.keys(S.teams).find(k => !before.has(k));
  if (!tid) return;
  const t = S.teams[tid],
    { users, invites } = regPayload(t.players);
  const { error } = await sbc.rpc('register_team', {
    p_event: ev.id,
    p_div: t.div,
    p_team: { id: t.id, name: t.name, players: t.players },
    p_users: users,
    p_invites: invites
  });
  if (error) {
    ev.divs.forEach(d => {
      d.teams = d.teams.filter(x => x !== tid);
      d.wait = d.wait.filter(x => x !== tid);
    });
    delete S.teams[tid];
    save0();
    if ($('#paysheet')) close();
    render();
    toast(rpcErr(error));
    return;
  }
  setTimeout(offerPush, 1200);
}
/* Player search: other people with a Sideout account (names only). */
let profT = null;
function searchProfiles(q) {
  if (!LIVE || !sbc || isGuest()) return;
  clearTimeout(profT);
  const n = q.trim().replace(/[%,()]/g, '');
  if (n.length < 2) return;
  profT = setTimeout(async () => {
    const { data } = await sbc
      .from('profiles')
      .select('id,first,last,name')
      .ilike('name', '%' + n + '%')
      .limit(12);
    (data || []).forEach(p => {
      if (!S.users[p.id]) S.users[p.id] = { id: p.id, first: p.first, last: p.last, name: p.name, email: '', level: '', gender: '' };
    });
    const box = $('#rg-res'),
      inp = $('#rg-q');
    if (box && inp && inp.value.trim().replace(/[%,()]/g, '') === n) box.innerHTML = playerResults(inp.value);
  }, 250);
}

/* Three-way merge of a tournament: keep every change made since the common base on either side.
   Objects merge key by key, lists of things with an id (divisions, matches) merge item by item, lists of names (team ids)
   merge as sets. When both sides changed the same value, the server's version wins. */
function merge3(b, l, r) {
  const same = (x, y) => canon(x) === canon(y);
  if (same(l, b)) return r;
  if (same(r, b)) return l;
  if (same(l, r)) return r;
  const isObj = x => x && typeof x === 'object' && !Array.isArray(x);
  if (isObj(l) && isObj(r)) {
    const bo = isObj(b) ? b : {},
      out = {};
    new Set([...Object.keys(l), ...Object.keys(r), ...Object.keys(bo)]).forEach(k => {
      const v = merge3(bo[k], l[k], r[k]);
      if (v !== undefined) out[k] = v;
    });
    return out;
  }
  if (Array.isArray(l) && Array.isArray(r)) {
    const ba = Array.isArray(b) ? b : [];
    if ([...l, ...r].every(x => x && typeof x === 'object' && x.id != null)) {
      const byId = a => new Map(a.map(x => [x.id, x])),
        B = byId(ba),
        L = byId(l),
        R = byId(r),
        out = [];
      r.forEach(x => {
        if (B.has(x.id) && !L.has(x.id)) return;
        out.push(L.has(x.id) ? merge3(B.get(x.id), L.get(x.id), x) : x);
      });
      l.forEach(x => {
        if (!R.has(x.id) && !B.has(x.id)) out.push(x);
      });
      return out;
    }
    if ([...l, ...r].every(x => typeof x === 'string' || typeof x === 'number')) {
      const gone = new Set(ba.filter(x => !l.includes(x))),
        out = r.filter(x => !gone.has(x));
      l.forEach(x => {
        if (!ba.includes(x) && !out.includes(x)) out.push(x);
      });
      return out;
    }
  }
  return r;
}

/* ---- notifications: in the app (bell) and on the phone (push) ---- */
const noteRow = r => ({
  id: 'n' + r.id,
  sid: r.id,
  to: S.me,
  k: r.k,
  a: r.a || [],
  go: r.go || '',
  at: Date.parse(r.created_at),
  read: r.read,
  mid: r.mid || null
});
async function pullNotes() {
  const { data } = await sbc
    .from('notifications')
    .select('id,k,a,go,mid,read,created_at')
    .order('created_at', { ascending: false })
    .limit(60);
  if (data) S.notes = data.map(noteRow);
}
let notesCh = null;
function listenNotes() {
  if (notesCh || isGuest()) return;
  notesCh = sbc
    .channel('notes-' + S.me)
    .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'notifications', filter: 'user_id=eq.' + S.me }, p => {
      if (!S.notes.some(n => n.sid === p.new.id)) {
        S.notes.unshift(noteRow(p.new));
        applyRemote();
      }
    })
    .subscribe();
}
function cloudReadAll() {
  if (sbc && !isGuest())
    sbc
      .from('notifications')
      .update({ read: true })
      .eq('user_id', S.me)
      .eq('read', false)
      .then(() => {});
}
function cloudReadMatch(mid) {
  if (sbc && !isGuest())
    sbc
      .from('notifications')
      .update({ read: true })
      .eq('user_id', S.me)
      .eq('mid', mid)
      .then(() => {});
}
/* Notes for other people are grouped (same message to many people = one call) and sent through the server. */
let noteQ = [],
  noteT = null;
function cloudNote(to, k, a, go, mid) {
  if (!sbc || isGuest() || !isUuid(to)) return;
  const m = mid && S.matches.find(x => x.id === mid),
    ev = (go || '').startsWith('#ev-') ? go.slice(4) : m ? m.ev : ui.orgEv || ui.id;
  if (!ev) return;
  noteQ.push({ to, k, a: a || [], go: go || '', mid: mid || null, ev });
  clearTimeout(noteT);
  noteT = setTimeout(flushNotes, 300);
}
function flushNotes() {
  const groups = {};
  noteQ.forEach(n => {
    const key = JSON.stringify([n.ev, n.k, n.a, n.go, n.mid]);
    (groups[key] = groups[key] || { ...n, to: [] }).to.push(n.to);
  });
  noteQ = [];
  Object.values(groups).forEach(g =>
    sbc.functions
      .invoke('notify', {
        body: { op: 'send', event: g.ev, to: [...new Set(g.to)], k: g.k, a: g.a, go: g.go, mid: g.mid, text: T(g.k, ...g.a) }
      })
      .then(r => {
        if (r.error) console.warn('notify', r.error);
      })
  );
}

const pushOk = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const pushState = () =>
  !pushOk()
    ? isIOS() && !isStandalone()
      ? 'install'
      : 'unsupported'
    : Notification.permission === 'denied'
      ? 'denied'
      : (S.pushOn || {})[S.me] && Notification.permission === 'granted'
        ? 'on'
        : 'off';
const b64 = s => {
  const p = '='.repeat((4 - (s.length % 4)) % 4),
    r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(r, c => c.charCodeAt(0));
};
async function enablePush() {
  const st = pushState();
  if (st === 'install') {
    installHelp();
    toast(T('On iPhone, install Sideout on your home screen first, then turn notifications on.'));
    return;
  }
  if (st === 'unsupported') {
    toast(T('This browser cannot receive notifications.'));
    return;
  }
  /* Rayan, 11 Dec.: after « Turn on », the bar came back once: a redraw while the phone was still subscribing found notifications not
     on yet. Asking to turn them on answers the bar for good, from the bar or the profile (S.pushNo: « do not ask again »); if it
     fails, the profile keeps its button. */
  (S.pushNo = S.pushNo || {})[S.me] = true;
  save0();
  try {
    if ((await Notification.requestPermission()) !== 'granted') {
      toast(T('Notifications are blocked. Allow them in your phone settings for this site.'));
      render();
      return;
    }
    const { data, error } = await sbc.functions.invoke('notify', { body: { op: 'vapid' } });
    if (error || !data?.key) throw error || new Error('key');
    const reg = await navigator.serviceWorker.ready;
    const sub =
      (await reg.pushManager.getSubscription()) ||
      (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(data.key) }));
    const { error: e2 } = await sbc.from('push_subs').upsert({ endpoint: sub.endpoint, user_id: S.me, sub: sub.toJSON() });
    if (e2) throw e2;
    (S.pushOn = S.pushOn || {})[S.me] = true;
    save0();
    toast(T('Notifications are on for this phone.'));
    render();
  } catch (err) {
    console.warn('push', err);
    toast(T('Could not turn notifications on. Try again.'));
  }
}
async function disablePush() {
  try {
    const reg = await navigator.serviceWorker.ready,
      sub = await reg.pushManager.getSubscription();
    if (sub) {
      await sbc.from('push_subs').delete().eq('endpoint', sub.endpoint);
      await sub.unsubscribe();
    }
  } catch (e) {}
  if (S.pushOn) delete S.pushOn[S.me];
  save0();
  toast(T('Notifications are off for this phone.'));
  render();
}
/* 18.51 (Rayan: "a nudge to turn on notifications if they are off; if the user clicks X or No, never ask again, just say they can
   always turn them on in the settings"). Asked once per phone and account, after sign-in, only where turning them on can work now. */
function showPushBar() {
  if (
    !LIVE ||
    isGuest() ||
    !cloudReady ||
    pushState() !== 'off' ||
    (S.pushNo || {})[S.me] ||
    $('#pushbar') ||
    $('#instbar') ||
    $('#modal').innerHTML
  )
    return;
  const el = document.createElement('div');
  el.id = 'pushbar';
  el.setAttribute('role', 'region');
  el.setAttribute('aria-label', T('Turn on notifications?'));
  el.innerHTML = `<span class="grow"><b>${T('Turn on notifications?')}</b><span class="hint">${T('Your matches, scores to confirm and schedule changes, even when the app is closed.')}</span></span>
   <button class="btn primary sm" data-act="pushYes">${T('Turn on')}</button><button class="btn ghost sm" data-act="pushNo">${T('No thanks')}</button><button class="btn ghost sm ix" data-act="pushNo" aria-label="${T('Close')}">✕</button>`;
  document.body.appendChild(el);
}
function pushNever() {
  (S.pushNo = S.pushNo || {})[S.me] = true;
  save0();
  $('#pushbar')?.remove();
  toast(T('You can turn them on any time in your profile.'));
}
function pushCard() {
  if (!LIVE || isGuest()) return '';
  const st = pushState();
  return `<section class="card stack"><h2>${T('Notifications on this phone')}</h2>
   <span class="hint">${T('When the pools are out, 15 minutes before your matches and when you referee.')}</span>
   ${
     st === 'on'
       ? `<span class="muted">✓ ${T('On')}</span><button class="btn ghost sm" data-act="pushOff">${T('Turn off')}</button>`
       : st === 'denied'
         ? `<span class="hint">${T('Notifications are blocked. Allow them in your phone settings for this site.')}</span>`
         : st === 'unsupported'
           ? `<span class="hint">${T('This browser cannot receive notifications.')}</span>`
           : `<button class="btn primary" data-act="pushOn">${T('Turn on notifications')}</button>${st === 'install' ? `<span class="hint">${T('On iPhone, install Sideout on your home screen first.')}</span>` : ''}`
   }</section>`;
}
/* After registering a team, offer notifications once. */
function offerPush() {
  if (!LIVE || isGuest() || pushState() !== 'off' || (S.pushAsked || {})[S.me]) return;
  (S.pushAsked = S.pushAsked || {})[S.me] = true;
  save0();
  ask(
    T('Get a notification when the schedule is out, 15 minutes before your matches and when you referee?'),
    T('Turn on notifications'),
    () => enablePush()
  );
}

/* ---- Google sign-in for real data: Google's own button gives an ID token, Supabase checks it (no secret in the app) ---- */
let gNonce = null;
async function sha256hex(t) {
  const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t));
  return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
}
async function liveGoogleButton() {
  const box = $('#g-btn');
  if (!box) return;
  try {
    await loadGsi();
    await loadSb();
  } catch (e) {
    box.innerHTML = `<span class="hint">${T('Could not reach Google. Check your connection.')}</span>`;
    return;
  }
  gNonce = Array.from(crypto.getRandomValues(new Uint8Array(16)), x => x.toString(16).padStart(2, '0')).join('');
  google.accounts.id.initialize({
    client_id: GOOGLE_CLIENT_ID,
    nonce: await sha256hex(gNonce),
    use_fedcm_for_button: true,
    callback: liveGoogleDone
  });
  if (!$('#g-btn')) return;
  box.innerHTML = '';
  const dark = matchMedia('(prefers-color-scheme: dark)').matches ? S.theme !== 'light' : S.theme === 'dark';
  google.accounts.id.renderButton(box, {
    type: 'standard',
    theme: dark ? 'filled_black' : 'outline',
    size: 'large',
    text: 'continue_with',
    shape: 'pill',
    logo_alignment: 'center',
    width: Math.min(340, box.clientWidth || 300),
    locale: LANG === 'fr' ? 'fr_CA' : LANG === 'es' ? 'es' : 'en'
  });
}
async function liveGoogleDone(resp) {
  try {
    const { data, error } = await sbc.auth.signInWithIdToken({ provider: 'google', token: resp.credential, nonce: gNonce });
    if (error) throw error;
    let named = await liveSignedIn(data.user);
    if (!named) {
      const md = data.user.user_metadata || {},
        full = (md.full_name || md.name || '').trim(),
        first = md.given_name || full.split(' ')[0] || '',
        last = md.family_name || full.split(' ').slice(1).join(' ');
      if (first) {
        await saveProfile(first, last);
        named = true;
      }
    }
    if (md0(data.user)) S.users[S.me].pic = md0(data.user);
    if (named) authFinish(S.me);
    else {
      ui.auth = { step: 'name', kind: 'google' };
      authModal();
    }
  } catch (err) {
    console.warn('google', err);
    toast(
      /provider|not enabled|unsupported/i.test(String(err?.message))
        ? T('Google sign-in is not turned on yet. Use your email for now.')
        : T('Google sign-in did not finish. Try again.')
    );
  }
}
const md0 = u => (u.user_metadata || {}).avatar_url || (u.user_metadata || {}).picture || '';
