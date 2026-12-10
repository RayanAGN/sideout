/* Sideout · js/tournament.js
   Waiting list, copies and templates of a tournament, and the saved state (load, save).
   Plain scripts loaded in order by index.html: everything declared at the top level is shared by all the files. */
/* ============ Waiting list ============ */
function inviteNext(ev, div){
  if (!ev.regOpen || ev.started) return;
  div.invites = (div.invites || []).filter(v => v.until > Date.now());
  const open = div.max - div.teams.length - div.invites.length, daysLeft = (ev.regEnd - Date.now()) / DAY, win = daysLeft < 7 ? 1 : 3;
  for (let i = 0; i < open; i++){ const t = div.wait.find(w => !div.invites.some(v => v.t === w)); if (!t) break;
    div.invites.push({ t, until: Date.now() + win * DAY });
    note(team(t).captain, win > 1 ? 'A spot opened in {0} · {1}. Take it within {2} days or it goes to the next team.' : 'A spot opened in {0} · {1}. Take it within 24 hours or it goes to the next team.', [ev.name, div.name, win], '#ev-' + ev.id); }
}
/* Expired invites go to the back of the list; the next team is invited automatically. */
function sweepInvites(){
  S.events.forEach(ev => ev.divs.forEach(div => { const now = Date.now(), exp = (div.invites || []).filter(v => v.until <= now); if (!exp.length) return;
    div.invites = div.invites.filter(v => v.until > now);
    exp.forEach(v => { div.wait = div.wait.filter(x => x !== v.t).concat(v.t); note(team(v.t).captain, 'Your invitation for {0} expired. {1} is back on the waiting list.', [ev.name, tName(v.t)], '#ev-' + ev.id); });
    inviteNext(ev, div); }));
}


/* ============ Duplicate & templates: copy a tournament's settings (never its teams or schedule) ============ */
function defaultRfmt(d){ const f = F(d.fmt), pts = (f.to && f.to[0]) || 21, b = 'b3-' + pts + '-15'; d.rfmt = { early: 'f1-25', qf: b, sf: b, f: b, cons: b }; d.perRound = true; d.rfmtAuto = true; }
const DIV_KEYS = ['poV2','prefCourts','net','minMode','minOwn','planAuto','third','rfmtAuto','perRound','name','level','gender','type','fmt','rfmt','max','price','min', 'minReq','poolCount','poolSize','plan','adv','cons','consAdv','tb','split','srules','drawMode','gamesPer','poMode','advAll','consAll','advWant','advPut','consWant'];
function settingsOf(ev){ return JSON.parse(JSON.stringify({ name: ev.name, venue: ev.venue, city: ev.city, days: ev.days, dayCfg: ev.dayCfg, slot: ev.slot, b3Min: ev.b3Min || 0, minGames: ev.minGames || 0, minWay: ev.minWay || '', netMode: ev.netMode || '', online: ev.online, pay: ev.pay, etTo: ev.etTo, poDay: ev.poDay, rules: ev.rules, teamNames: ev.teamNames || 'name', surface: ev.surface,
  divs: ev.divs.map(d => Object.fromEntries(DIV_KEYS.map(k => [k, d[k]]))) })); }
function eventFrom(st, over){ const eid = 't' + uid(), day = over.date;
  const ev = Object.assign({ id: eid, kind:'tournament', org: over.org, season:'2026–27', published:false, listed:true, autoListed:true, started:false, finished:false, regOpen:false, online:true, poDay:0, slot:30, b3Min:60, minGames:4, rules:{ ...DEF_RULES } }, JSON.parse(JSON.stringify(st)), over);
  ev.date = day; ev.regEnd = day - 3 * DAY; ev.dayCfg = ev.dayCfg || [{ start:'09:00', end:'18:00', courts:4 }];
  ev.divs = (st.divs || []).map(dv => normDiv(Object.assign({ id: eid + 'd' + uid(), teams:[], wait:[], invites:[], pools:[] }, JSON.parse(JSON.stringify(dv)), { poV2: true })));   /* 18.4 (Muse): without it, the next load turned the playoff sizes of a copy into 16/16 */
  syncDays(ev); return ev; }

/* Chris: warn when a team has 3 time slots in a row without playing between two of its matches — refereeing counts as a break
   (2 breaks + 1 refereeing, or 2 refereeing + 1 break). Returns one entry per run, with the matches to circle in red. */
function breakRuns(ev){
  const all = S.matches.filter(m => m.ev === ev.id && m.home && m.away && m.stage === 'pool'), out = [];   /* pool play: playoff rounds have their own lengths */
  [...new Set(all.map(m => dayIndex(ev, m.start)))].forEach(day => {
    const ms = all.filter(m => dayIndex(ev, m.start) === day), times = [...new Set(ms.map(m => m.start))].sort((a, b) => a - b);
    [...new Set(ms.flatMap(m => [m.home, m.away]))].forEach(t => {
      const plays = times.map(x => ms.some(m => m.start === x && (m.home === t || m.away === t)));
      const first = plays.indexOf(true), last = plays.lastIndexOf(true); let run = 0;
      for (let i = first + 1; i <= last; i++){
        if (!plays[i]){ run++; continue; }
        if (run >= 3){ const gap = times.slice(i - run, i), refs = ms.filter(m => m.ref === t && gap.includes(m.start));
          const before = ms.find(m => m.start === times[i - run - 1] && (m.home === t || m.away === t)), after = ms.find(m => m.start === times[i] && (m.home === t || m.away === t));
          out.push({ t, day, from: gap[0], to: gap[gap.length - 1], run, refs: refs.length, mids: [before, ...refs, after].filter(Boolean).map(m => m.id) }); }
        run = 0; }
    }); });
  return out;
}
/* Chris: when the playoffs lack courts (first-round matches cannot all start together), suggest sending one team less to the
   playoffs in the division where that costs the least: the one where the largest share of the teams goes to the playoffs. */
function poShortage(ev){   /* 18.4: per category (each category starts its playoffs when its own pools end) */
  const r1 = S.matches.filter(m => m.ev === ev.id && m.stage === 'main' && m.round === 1); if (!r1.length) return null;
  let matches = 0, late = 0, courts = 0;
  ev.divs.forEach(d => { const l = r1.filter(m => m.div === d.id); if (!l.length) return; const first = Math.min(...l.map(m => m.start)), lt = l.filter(m => m.start > first).length; if (!lt) return;
    matches += l.length; late += lt; courts += new Set(l.filter(m => m.start === first).map(m => m.court)).size; });
  if (!late) return null;
  const cands = ev.divs.filter(d => d.teams.length >= 2 && Math.min(d.advAll, d.teams.length) > 2 && r1.some(m => m.div === d.id))
    .map(d => ({ d, share: Math.min(d.advAll, d.teams.length) / d.teams.length })).sort((a, b) => b.share - a.share);
  if (!cands.length) return null;
  return { matches, late, courts: Math.max(1, courts), cut: cands[0], other: cands[1] || null };
}

/* Stress test P0: when the schedule does not fit, matches go past closing time. Say so clearly instead of hiding it. */
function overHours(ev){ const ms = S.matches.filter(m => m.ev === ev.id); if (!ms.length) return null;
  const last = ev.days - 1, late = ms.filter(m => { const d = dayIndex(ev, m.start); if (d > last) return true; return mEnd(m) > at(dayTs(ev, d), dayCfg(ev, d).end); });
  if (!late.length) return null; const lastEnd = Math.max(...ms.map(mEnd)), d0 = Math.min(dayIndex(ev, Math.min(...late.map(m => m.start))), last);
  return { n: late.length, close: at(dayTs(ev, d0), dayCfg(ev, d0).end), closeDay: d0, lastEnd, nextDay: midnight(lastEnd - 1) > midnight(at(dayTs(ev, d0), '12:00')), ids: new Set(late.map(m => m.id)) }; }
/* 18.25 (Chris, 2 Dec.: "no schedule may end after closing time"; Muse, 18.24: "a warning only, nothing helps").
   When the day does not fit, the app tries the changes an organizer would make and offers the ones that really end before closing. */
function probeWith(ev, mutate, lite){
  const keep = { m: S.matches, f: { report: ev.report, divCourts: ev.divCourts, courtNet: ev.courtNet, schedSig: ev.schedSig, schedStale: ev.schedStale, poStale: ev.poStale, builtAt: ev.builtAt } }; let out = null; const undo = mutate(); TE_MEMO = new Map();
  try { buildEvent0(ev, keep.f.report.base, null, null, lite); const ms = S.matches.filter(m => m.ev === ev.id), o = overHours(ev); out = { end: Math.max(...ms.map(mEnd)), over: o ? o.n : 0 }; } catch (e) { out = null; }
  finally { TE_MEMO = null; undo(); S.matches = keep.m; Object.assign(ev, keep.f); }
  return out; }
function overFixes(ev){ const o = overHours(ev), out = []; if (!o || !ev.report || ev.started) return out;
  /* shorter pool matches: 5, 10 or 15 minutes less */
  const slot = ev.slot || 30; for (const less of [5, 10, 15]){ const v = slot - less; if (v < 20) break; const r = probeWith(ev, () => { ev.slot = v; return () => { ev.slot = slot; }; }, true); if (r && !r.over){ out.push({ k: 'slot', v, end: r.end }); break; } }
  /* fewer teams to the playoffs, in the category that sends the largest share (then the next one) */
  const cats = ev.divs.filter(d => d.teams.length >= 2 && Math.min(d.advAll || 0, d.teams.length) > 2).map(d => ({ d, n: Math.min(d.advAll, d.teams.length) })).sort((a, b) => b.n / b.d.teams.length - a.n / a.d.teams.length).slice(0, 2);
  for (const { d, n } of cats){ let found = false; for (const v of [n - 1, n - 2, n > 4 ? Math.pow(2, Math.floor(Math.log2(n - 1))) : 0].filter((x, i, l) => x >= 2 && l.indexOf(x) === i)){ const old = d.advAll, r = probeWith(ev, () => { d.advAll = v; return () => { d.advAll = old; }; }, true); if (r && !r.over){ out.push({ k: 'adv', d: d.id, v, n, end: r.end }); found = true; break; } } if (found) break; }
  if (!o.nextDay) out.push({ k: 'close', v: hm(Math.ceil((o.lastEnd - midnight(o.lastEnd)) / (5 * MIN)) * 5 * MIN + midnight(o.lastEnd)), day: o.closeDay });
  return out; }
/* "13 h 00" or "dimanche 13 h 00" when the end falls on another day than closing time */
const overEnd = o => o.nextDay ? T('{0} at {1}', fDate(o.lastEnd - 1), fTime(o.lastEnd)) : fTime(o.lastEnd);

/* ============ State ============ */
const LIVE = (() => { try { return localStorage.getItem('sideout-mode') === 'live'; } catch(e){ return false; } })();
const KEY = LIVE ? 'sideout-live-v1' : 'sideout-claude-v7', KEY6 = 'sideout-claude-v6', KEY5 = 'sideout-claude-v5';
function load(){
  const get = k => { try { return JSON.parse(store.get(k) || 'null'); } catch(e){ return null; } };
  const s7 = get(KEY); if (s7 && s7.v === 7){ S = s7; return; }
  if (LIVE){ S = emptyLive(); return; }
  try {
    const s6 = get(KEY6); if (s6 && s6.v === 6 && Array.isArray(s6.events)){ migrate7(s6); return; }
    const s5 = get(KEY5); if (s5 && s5.v === 5 && Array.isArray(s5.events)){ migrate(s5); migrate7(S); S.events.filter(e => e.started).forEach(fillMissingRefs); return; }
  } catch(e){ console.warn('Migration failed, starting fresh', e); }
  seed();
}
/* Several tabs share one save. Each save is stamped with the app version; a tab never overwrites a save made by a newer
   version (it asks to reload instead), and every tab picks up the other tabs' changes right away. */
const verNum = v => String(v || '0').split('.').map(Number).reduce((a, x, i) => a + x / Math.pow(1000, i), 0);
let staleTab = false, simRunning = false, applyingRemote = false;
/* A tab running an older version must not let anyone change anything (its changes could not be saved): it is locked behind a "Reload" screen. */
function checkStale(){ if (staleTab) return true;
  try { const cur = JSON.parse(store.get(KEY) || 'null'); if (cur && cur.appV && verNum(cur.appV) > verNum(APP_VERSION)){ staleTab = true; staleBanner(); } } catch(e){}
  return staleTab; }
function save(){ if (simRunning || applyingRemote || checkStale()) return; /* showing another tab's data must not write it back (two tabs would bounce saves forever) */
  S.appV = APP_VERSION; S.savedAt = Date.now(); store.set(KEY, JSON.stringify(S)); if (LIVE) cloudQueue(); }
function staleBanner(){ if ($('#stalebar')) return; const el = document.createElement('div'); el.id = 'stalebar'; el.setAttribute('role', 'alertdialog');
  el.innerHTML = `<div class="stalecard"><b>${T('Sideout was updated in another tab')}</b><span>${T('Reload this page to continue. Changes made here could not be saved.')}</span><button class="btn primary" onclick="location.reload()">${T('Reload')}</button></div>`; document.body.appendChild(el); }
['focus', 'visibilitychange'].forEach(t => window.addEventListener(t, () => { if (!document.hidden) checkStale(); }));
window.addEventListener('storage', e => {
  if (e.key !== KEY || !e.newValue) return;
  try { const n = JSON.parse(e.newValue); if (!n || n.v !== 7) return;
    if (n.appV && verNum(n.appV) > verNum(APP_VERSION)){ staleTab = true; staleBanner(); return; }
    // a tab still running an older version wrote its old data: ignore it and put ours back
    if (!n.appV || verNum(n.appV) < verNum(APP_VERSION)){ if (!staleTab){ S.appV = APP_VERSION; store.set(KEY, JSON.stringify(S)); } return; }
    S = n; LANG = okLang(S.lang); applyingRemote = true; try { const box = $('#modal'); if (!box.innerHTML) render(); else { const kids = [...box.childNodes]; render(); box.replaceChildren(...kids); } }   /* keep the open form itself (typed values, focus), not a copy of its HTML */ finally { applyingRemote = false; } } catch(err){ applyingRemote = false; }
});
const ui = { route:'home', id:null, tab:{}, disc:{ org:'', q:'', city:'', days:'any', level:'', type:'', gender:'', from:'Montréal', radius:'any', spots:false }, orgEv:null, orgTab:'setup', bracket:'main', schedDiv:'', onlyNoRef:false, custom:{} };
const isOrgUser = () => myOrgs().length > 0;

/* ---- solo players ----
   18.51 (Rayan: "a player can register alone as a 'solo player' and get recruited by teams to complete them"; "he has to enter his
   phone number... the team captain will use it to contact him"). The list lives on the server in its own table (free_agents), never
   in the tournament data that every visitor can read: a player sees his own line, the organizers and the captains of the category
   see the others. Demo mode keeps the same rules on this phone (S.free). */
const FA = { at: {} };   /* event id -> the lines the server lets this account see; at: when they were last loaded */
const faCaptainOf = (ev, divId) => (ev.divs.find(d => d.id === divId)?.teams || []).find(t => S.teams[t]?.captain === S.me) || null;
function faList(ev){ if (LIVE) return FA[ev.id] || [];
  return (S.free || []).filter(f => f.event_id === ev.id && (f.user_id === S.me || isAdmin(ev.org) || faCaptainOf(ev, f.div_id))); }
const faMine = ev => faList(ev).find(f => f.user_id === S.me) || null;
const phoneOk = p => /^[0-9 +().-]+$/.test(p || '') && p.replace(/\D/g, '').length >= 10;
const faOpen = ev => ev.regOpen && !ev.started;
function faKick(ev){ if (!LIVE || isGuest() || Date.now() - (FA.at[ev.id] || 0) < 30000) return; FA.at[ev.id] = Date.now(); faLoad(ev); }
async function faLoad(ev){ const { data, error } = await sbc.from('free_agents').select('*').eq('event_id', ev.id).order('created_at');
  if (error) return; const was = JSON.stringify(FA[ev.id] || []); FA[ev.id] = data || []; if (JSON.stringify(FA[ev.id]) !== was) render(); }
const FA_ERR = { closed: 'Registration is closed for this tournament.', already: 'You are already on a team in this tournament.', phone: 'Enter a phone number with at least 10 digits.', gone: 'This player is no longer on the list.' };
const faErr = e => T(FA_ERR[Object.keys(FA_ERR).find(k => String(e && e.message || '').includes(k))] || 'Could not save. Check your connection and try again.');
async function faJoin(ev, divId, phone, note){
  if (LIVE){ const { error } = await sbc.rpc('free_agent_join', { p_event: ev.id, p_div: divId, p_phone: phone, p_note: note }); if (error) throw error; FA.at[ev.id] = Date.now(); await faLoad(ev); return; }
  if (ev.divs.some(d => d.teams.concat(d.wait || []).some(onTeam))) throw new Error('already');
  S.free = (S.free || []).filter(f => !(f.event_id === ev.id && f.user_id === S.me));
  S.free.push({ event_id: ev.id, div_id: divId, user_id: S.me, name: me().name || '', phone, note, created_at: new Date().toISOString() }); save(); }
async function faLeave(ev){
  if (LIVE){ const { error } = await sbc.rpc('free_agent_leave', { p_event: ev.id }); if (error) throw error; await faLoad(ev); return; }
  S.free = (S.free || []).filter(f => !(f.event_id === ev.id && f.user_id === S.me)); save(); }
async function faRecruit(ev, userId, teamId){ const f = faList(ev).find(x => x.user_id === userId), t = S.teams[teamId];
  if (LIVE){ const { error } = await sbc.rpc('free_agent_recruit', { p_event: ev.id, p_user: userId, p_team: teamId }); if (error) throw error; await cloudPull(); applyRemote(); await faLoad(ev); }
  else { if (!f) throw new Error('gone'); if (t.players.includes(userId) || ev.divs.some(d => d.teams.some(x => S.teams[x]?.players.includes(userId)))) throw new Error('already');
    t.players.push(userId); S.users[userId] = S.users[userId] || { id: userId, name: f.name, first: f.name, last: '' }; S.free = S.free.filter(x => x !== f); save(); }
  note(userId, '{0} recruited you for {1}. Your captain will contact you.', [t.name, ev.name], '#ev-' + ev.id);
  return f; }
